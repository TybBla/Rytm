-- RLS: użytkownik widzi i zmienia tylko swoje wiersze we wszystkich 7 tabelach; anon nic.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

create function public.test_rls_checks() returns setof text
language plpgsql as $$
declare
  t text;
  n bigint;
  b uuid := '00000000-0000-0000-0000-00000000000b';
begin
  foreach t in array array['categories', 'tasks', 'deadlines', 'sessions', 'notes', 'plant', 'settings'] loop
    execute format('select count(*) from public.%I', t) into n;
    return next is(n, 1::bigint, t || ': A sees only own row');
    execute format('update public.%I set data = ''{"x":1}'' where owner_id = %L', t, b);
    get diagnostics n = row_count;
    return next is(n, 0::bigint, t || ': A cannot update B');
    execute format('delete from public.%I where owner_id = %L', t, b);
    get diagnostics n = row_count;
    return next is(n, 0::bigint, t || ': A cannot delete B');
    return next throws_ok(
      format('insert into public.%I (owner_id, id, data, field_clock, created_at, updated_at) values (%L, ''y'', ''{}'', ''{}'', 1, 1)', t, b),
      '42501', null, t || ': A cannot insert as B');
  end loop;
end;
$$;
grant execute on function public.test_rls_checks() to authenticated;

create function public.test_anon_checks() returns setof text
language plpgsql as $$
declare
  t text;
begin
  foreach t in array array['categories', 'tasks', 'deadlines', 'sessions', 'notes', 'plant', 'settings'] loop
    return next throws_ok(format('select * from public.%I', t), '42501', null, t || ': anon has no access');
  end loop;
end;
$$;
grant execute on function public.test_anon_checks() to anon;

do $$
declare
  t text;
begin
  foreach t in array array['categories', 'tasks', 'deadlines', 'sessions', 'notes', 'plant', 'settings'] loop
    execute format($q$insert into public.%I (owner_id, id, data, field_clock, created_at, updated_at) values
      ('00000000-0000-0000-0000-00000000000a', 'x', '{}', '{}', 1, 1),
      ('00000000-0000-0000-0000-00000000000b', 'x', '{}', '{}', 1, 1)$q$, t);
  end loop;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select * from public.test_rls_checks();

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select * from public.test_anon_checks();
select throws_ok('select public.sync_push(''notes'', ''[]'')', '42501', null, 'anon cannot call sync_push');

-- delete_account: A kasuje siebie, dane B zostają.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok('select public.delete_account()', 'A deletes own account');
reset role;
select is(
  (select count(*) from public.categories) + (select count(*) from public.tasks) + (select count(*) from public.deadlines)
    + (select count(*) from public.sessions) + (select count(*) from public.notes) + (select count(*) from public.plant)
    + (select count(*) from public.settings),
  7::bigint, 'only B rows remain (cascade)');
select is((select array_agg(email order by email) from auth.users where id in
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')),
  array['b@example.test']::varchar[], 'only A user deleted');

select * from finish();
rollback;
