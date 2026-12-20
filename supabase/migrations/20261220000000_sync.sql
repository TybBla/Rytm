-- Etap 2: synchronizacja. Jedna tabela na tabelę klienta, wszystkie o tym samym kształcie.
-- Scalanie LWW per pole w `sync_push` — ta sama reguła co `mergeRecords` w src/domain/sync.ts.

create sequence public.sync_rev;
grant usage on sequence public.sync_rev to authenticated;

-- Wymusza nowy `rev` przy każdym zapisie (klient nie ustawia go sam).
create function public.sync_bump_rev() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rev := nextval('public.sync_rev');
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['categories', 'tasks', 'deadlines', 'sessions', 'notes', 'plant', 'settings'] loop
    execute format($f$
      create table public.%1$I (
        owner_id uuid not null default auth.uid() references auth.users on delete cascade,
        id text not null,
        data jsonb not null check (jsonb_typeof(data) = 'object'),
        field_clock jsonb not null check (jsonb_typeof(field_clock) = 'object'),
        created_at bigint not null,
        updated_at bigint not null,
        deleted_at bigint,
        rev bigint not null default nextval('public.sync_rev'),
        primary key (owner_id, id)
      )$f$, t);
    execute format('create index %I on public.%I (owner_id, rev)', t || '_owner_rev', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_select on public.%I for select to authenticated using (owner_id = (select auth.uid()))', t);
    execute format('create policy own_insert on public.%I for insert to authenticated with check (owner_id = (select auth.uid()))', t);
    execute format('create policy own_update on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('create policy own_delete on public.%I for delete to authenticated using (owner_id = (select auth.uid()))', t);
    execute format('create trigger bump_rev before insert or update on public.%I for each row execute function public.sync_bump_rev()', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Scala dwie wersje wiersza w kształcie {data, field_clock, created_at, updated_at, deleted_at}.
-- Pole: wyższy zegar (brak = 0) wygrywa; remis → większe coalesce(value::text, '') collate "C".
-- `deleted_at` to pole LWW pod kluczem zegara `deletedAt`; created_at = min, updated_at = max.
create function public.sync_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  fa jsonb := coalesce(a->'data', '{}') || jsonb_strip_nulls(jsonb_build_object('deletedAt', a->'deleted_at'));
  fb jsonb := coalesce(b->'data', '{}') || jsonb_strip_nulls(jsonb_build_object('deletedAt', b->'deleted_at'));
  ca jsonb := coalesce(a->'field_clock', '{}');
  cb jsonb := coalesce(b->'field_clock', '{}');
  clock jsonb := '{}';
  fields jsonb := '{}';
  k text;
  na numeric;
  nb numeric;
  v jsonb;
begin
  for k in
    select jsonb_object_keys(fa) union select jsonb_object_keys(fb)
    union select jsonb_object_keys(ca) union select jsonb_object_keys(cb)
  loop
    na := coalesce((ca->>k)::numeric, 0);
    nb := coalesce((cb->>k)::numeric, 0);
    if na > nb or (na = nb and coalesce((fa->k)::text, '') collate "C" >= coalesce((fb->k)::text, '') collate "C") then
      v := fa->k;
    else
      v := fb->k;
    end if;
    if v is not null then
      fields := fields || jsonb_build_object(k, v);
    end if;
    if ca ? k or cb ? k then
      clock := clock || jsonb_build_object(k, greatest(na, nb));
    end if;
  end loop;
  return jsonb_build_object(
    'data', fields - 'deletedAt',
    'field_clock', clock,
    'created_at', least((a->>'created_at')::bigint, (b->>'created_at')::bigint),
    'updated_at', greatest((a->>'updated_at')::bigint, (b->>'updated_at')::bigint),
    'deleted_at', fields->'deletedAt'
  );
end;
$$;

-- Push partii wierszy jednej tabeli. Zwraca {"conflicts": [{id, doc, field_clock_doc}]} —
-- dla notatek, gdy obie strony zmieniły `doc` po `base_doc_clock`; zwracany jest przegrany `doc`.
create function public.sync_push(p_table text, p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r jsonb;
  inc jsonb;
  ex jsonb;
  m jsonb;
  n int;
  base numeric;
  ex_doc numeric;
  in_doc numeric;
  conflicts jsonb := '[]';
begin
  if p_table is null or p_table not in ('categories', 'tasks', 'deadlines', 'sessions', 'notes', 'plant', 'settings') then
    raise exception 'sync_push: unknown table %', p_table using errcode = '22023';
  end if;
  if uid is null then
    raise exception 'sync_push: not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'sync_push: p_rows must be an array' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(r->'id') is distinct from 'string'
      or jsonb_typeof(r->'data') is distinct from 'object'
      or jsonb_typeof(r->'field_clock') is distinct from 'object'
      or jsonb_typeof(r->'created_at') is distinct from 'number'
      or jsonb_typeof(r->'updated_at') is distinct from 'number'
      or jsonb_typeof(r->'deleted_at') not in ('number', 'null') then
      raise exception 'sync_push: invalid row %', left(r::text, 200) using errcode = '22023';
    end if;
    if r->'data' ?| array['id', 'createdAt', 'updatedAt', 'deletedAt', 'fieldClock', 'ownerId'] then
      raise exception 'sync_push: reserved key in data %', left(r::text, 200) using errcode = '22023';
    end if;
    if jsonb_typeof(r->'base_doc_clock') not in ('number', 'null') and (r ? 'base_doc_clock') then
      raise exception 'sync_push: invalid base_doc_clock' using errcode = '22023';
    end if;
    inc := jsonb_build_object(
      'data', r->'data', 'field_clock', r->'field_clock',
      'created_at', r->'created_at', 'updated_at', r->'updated_at',
      'deleted_at', nullif(r->'deleted_at', 'null'::jsonb));

    execute format($q$
      insert into public.%I (owner_id, id, data, field_clock, created_at, updated_at, deleted_at)
      values ($1, $2, $3, $4, $5, $6, $7) on conflict (owner_id, id) do nothing$q$, p_table)
      using uid, r->>'id', inc->'data', inc->'field_clock', (inc->>'created_at')::bigint,
        (inc->>'updated_at')::bigint, (inc->>'deleted_at')::bigint;
    get diagnostics n = row_count;
    continue when n = 1;

    execute format($q$
      select jsonb_build_object('data', data, 'field_clock', field_clock, 'created_at', created_at,
        'updated_at', updated_at, 'deleted_at', deleted_at)
      from public.%I where owner_id = $1 and id = $2 for update$q$, p_table)
      into ex using uid, r->>'id';
    if ex is null then
      -- wiersz zniknął między insertem a blokadą (purge) — wstaw scalony (przychodzący) wiersz
      execute format($q$
        insert into public.%I (owner_id, id, data, field_clock, created_at, updated_at, deleted_at)
        values ($1, $2, $3, $4, $5, $6, $7) on conflict (owner_id, id) do nothing$q$, p_table)
        using uid, r->>'id', inc->'data', inc->'field_clock', (inc->>'created_at')::bigint,
          (inc->>'updated_at')::bigint, (inc->>'deleted_at')::bigint;
      continue;
    end if;
    m := public.sync_merge(ex, inc);

    if p_table = 'notes' then
      base := coalesce((r->>'base_doc_clock')::numeric, 0);
      ex_doc := coalesce((ex->'field_clock'->>'doc')::numeric, 0);
      in_doc := coalesce((inc->'field_clock'->>'doc')::numeric, 0);
      if ex_doc > base and in_doc > base and (ex->'data'->'doc') is distinct from (inc->'data'->'doc') then
        if (m->'data'->'doc') is not distinct from (inc->'data'->'doc') then
          conflicts := conflicts || jsonb_build_object('id', r->>'id', 'doc', ex->'data'->'doc', 'field_clock_doc', ex_doc);
        else
          conflicts := conflicts || jsonb_build_object('id', r->>'id', 'doc', inc->'data'->'doc', 'field_clock_doc', in_doc);
        end if;
      end if;
    end if;

    if m is distinct from ex then
      execute format($q$
        update public.%I set data = $3, field_clock = $4, created_at = $5, updated_at = $6, deleted_at = $7
        where owner_id = $1 and id = $2$q$, p_table)
        using uid, r->>'id', m->'data', m->'field_clock', (m->>'created_at')::bigint,
          (m->>'updated_at')::bigint, (m->>'deleted_at')::bigint;
    end if;
  end loop;

  return jsonb_build_object('conflicts', conflicts);
end;
$$;

-- Usunięcie konta: kasuje użytkownika, dane znikają kaskadowo.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'delete_account: not authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- Tombstony starsze niż 90 dni (TOMBSTONE_TTL_MS) usuwane na stałe. Zwraca liczbę usuniętych wierszy.
create function public.purge_tombstones() returns int
language plpgsql security definer set search_path = '' as $$
declare
  t text;
  n int;
  total int := 0;
  cutoff bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint - 90::bigint * 24 * 3600 * 1000;
begin
  foreach t in array array['categories', 'tasks', 'deadlines', 'sessions', 'notes', 'plant', 'settings'] loop
    execute format('delete from public.%I where deleted_at is not null and deleted_at < $1', t) using cutoff;
    get diagnostics n = row_count;
    total := total + n;
  end loop;
  return total;
end;
$$;

revoke all on function public.sync_bump_rev() from public, anon, authenticated;
revoke all on function public.sync_merge(jsonb, jsonb) from public, anon;
revoke all on function public.sync_push(text, jsonb) from public, anon;
revoke all on function public.delete_account() from public, anon;
revoke all on function public.purge_tombstones() from public, anon, authenticated;
-- sync_merge zostaje dostępne dla authenticated: sync_push jest security invoker i wywołuje je jako użytkownik.
grant execute on function public.sync_merge(jsonb, jsonb) to authenticated;
grant execute on function public.sync_push(text, jsonb) to authenticated;
grant execute on function public.delete_account() to authenticated;

-- Codzienne czyszczenie tombstonów; bez pg_cron (np. inny lokalny obraz) migracja i tak przechodzi.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('purge-tombstones', '17 3 * * *', 'select public.purge_tombstones()');
  else
    raise notice 'pg_cron unavailable: purge_tombstones() not scheduled';
  end if;
exception when others then
  raise notice 'pg_cron setup skipped: %', sqlerrm;
end;
$$;
