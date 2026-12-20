-- sync_push: scalanie LWW per pole (jak mergeRecords), rev, konflikty notatek, purge_tombstones.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');
-- B ma wiersz o tym samym id — push A nie może go ruszyć.
insert into public.tasks (owner_id, id, data, field_clock, created_at, updated_at)
values ('00000000-0000-0000-0000-00000000000b', 't1', '{"title":"B"}', '{"title":9}', 1, 1);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

create temp table revs (step text, rev bigint) on commit drop;

-- 1. Insert nowego wiersza.
select is(
  public.sync_push('tasks', '[{"id":"t1","data":{"title":"A","estimateMin":25},"field_clock":{"title":1,"estimateMin":1},"created_at":100,"updated_at":100,"deleted_at":null}]'),
  '{"conflicts":[]}'::jsonb, 'insert returns no conflicts');
select is((select data from public.tasks where id = 't1' and owner_id = auth.uid()), '{"title":"A","estimateMin":25}'::jsonb, 'row inserted');
insert into revs select 'insert', rev from public.tasks where id = 't1' and owner_id = auth.uid();

-- 2. Nowsze pole wygrywa, brakujące pole zostaje.
select public.sync_push('tasks', '[{"id":"t1","data":{"title":"B"},"field_clock":{"title":2},"created_at":50,"updated_at":200}]');
select is((select data from public.tasks where id = 't1' and owner_id = auth.uid()), '{"title":"B","estimateMin":25}'::jsonb, 'newer field wins, other field kept');
select is((select field_clock from public.tasks where id = 't1' and owner_id = auth.uid()), '{"title":2,"estimateMin":1}'::jsonb, 'field_clock = per-key max');
select is((select array[created_at, updated_at] from public.tasks where id = 't1' and owner_id = auth.uid()), array[50, 200]::bigint[], 'created_at = least, updated_at = greatest');
insert into revs select 'newer', rev from public.tasks where id = 't1' and owner_id = auth.uid();
select ok((select rev from revs where step = 'newer') > (select rev from revs where step = 'insert'), 'rev grows after change');

-- 3. Starsze pole nie nadpisuje; brak zmiany nie podbija rev.
select public.sync_push('tasks', '[{"id":"t1","data":{"title":"Z"},"field_clock":{"title":1},"created_at":100,"updated_at":100}]');
select is((select data->>'title' from public.tasks where id = 't1' and owner_id = auth.uid()), 'B', 'older field does not overwrite');
select is((select rev from public.tasks where id = 't1' and owner_id = auth.uid()), (select rev from revs where step = 'newer'), 'no-op push keeps rev');

-- 4. Remis zegarów: większe value::text wygrywa (w obie strony).
select public.sync_push('tasks', '[{"id":"t1","data":{"title":"C"},"field_clock":{"title":2},"created_at":100,"updated_at":100}]');
select is((select data->>'title' from public.tasks where id = 't1' and owner_id = auth.uid()), 'C', 'tie: greater text wins (incoming)');
select public.sync_push('tasks', '[{"id":"t1","data":{"title":"A"},"field_clock":{"title":2},"created_at":100,"updated_at":100}]');
select is((select data->>'title' from public.tasks where id = 't1' and owner_id = auth.uid()), 'C', 'tie: greater text wins (existing)');
select public.sync_push('tasks', '[{"id":"t1","data":{"estimateMin":30},"field_clock":{"estimateMin":1},"created_at":100,"updated_at":100}]');
select is((select data->'estimateMin' from public.tasks where id = 't1' and owner_id = auth.uid()), '30'::jsonb, 'tie on numbers: 30 > 25 by text');

-- 5. deleted_at jest polem LWW pod kluczem deletedAt.
select public.sync_push('tasks', '[{"id":"t1","data":{},"field_clock":{"deletedAt":3},"created_at":100,"updated_at":300,"deleted_at":300}]');
select is((select deleted_at from public.tasks where id = 't1' and owner_id = auth.uid()), 300::bigint, 'tombstone applied');
select public.sync_push('tasks', '[{"id":"t1","data":{},"field_clock":{"deletedAt":2},"created_at":100,"updated_at":400,"deleted_at":null}]');
select is((select deleted_at from public.tasks where id = 't1' and owner_id = auth.uid()), 300::bigint, 'older undelete loses');
select public.sync_push('tasks', '[{"id":"t1","data":{},"field_clock":{"deletedAt":4},"created_at":100,"updated_at":400,"deleted_at":null}]');
select is((select deleted_at from public.tasks where id = 't1' and owner_id = auth.uid()), null::bigint, 'newer undelete wins');

-- 6. Wiersz B nietknięty; nieznana tabela → błąd.
reset role;
select is((select data->>'title' from public.tasks where owner_id = '00000000-0000-0000-0000-00000000000b'), 'B', 'other owner row untouched');
set local role authenticated;
select throws_ok($$select public.sync_push('research', '[]')$$, '22023', null, 'unknown table rejected');

-- 7. Konflikt notatki: obie strony zmieniły doc po base_doc_clock → zwracany przegrany doc.
select public.sync_push('notes', '[{"id":"n1","data":{"title":"N","doc":"X"},"field_clock":{"title":1,"doc":5},"created_at":1,"updated_at":5}]');
select is(
  public.sync_push('notes', '[{"id":"n1","data":{"doc":"Y"},"field_clock":{"doc":4},"created_at":1,"updated_at":4,"base_doc_clock":3}]'),
  '{"conflicts":[{"id":"n1","doc":"Y","field_clock_doc":4}]}'::jsonb, 'incoming doc lost: returned as conflict');
select is(
  public.sync_push('notes', '[{"id":"n1","data":{"doc":"W"},"field_clock":{"doc":6},"created_at":1,"updated_at":6,"base_doc_clock":3}]'),
  '{"conflicts":[{"id":"n1","doc":"X","field_clock_doc":5}]}'::jsonb, 'incoming doc won: existing doc returned as conflict');
select is((select data->>'doc' from public.notes where id = 'n1' and owner_id = auth.uid()), 'W', 'winning doc stored');
select is(
  public.sync_push('notes', '[{"id":"n1","data":{"doc":"V"},"field_clock":{"doc":7},"created_at":1,"updated_at":7,"base_doc_clock":6}]'),
  '{"conflicts":[]}'::jsonb, 'no conflict when base is current');

-- 7b. Brak base_doc_clock = 0: konflikt nadal wykrywany.
select public.sync_push('notes', '[{"id":"n2","data":{"doc":"P"},"field_clock":{"doc":2},"created_at":1,"updated_at":2}]');
select is(
  public.sync_push('notes', '[{"id":"n2","data":{"doc":"Q"},"field_clock":{"doc":3},"created_at":1,"updated_at":3}]'),
  '{"conflicts":[{"id":"n2","doc":"P","field_clock_doc":2}]}'::jsonb, 'missing base_doc_clock treated as 0');
select is(
  public.sync_push('notes', '[{"id":"n2","data":{"doc":"R"},"field_clock":{"doc":4},"created_at":1,"updated_at":4,"base_doc_clock":null}]'),
  '{"conflicts":[{"id":"n2","doc":"Q","field_clock_doc":3}]}'::jsonb, 'null base_doc_clock treated as 0');
select throws_ok($$select public.sync_push('notes', '[{"id":"n2","data":{"doc":"S"},"field_clock":{"doc":5},"created_at":1,"updated_at":5,"base_doc_clock":"3"}]')$$, '22023', null, 'non-number base_doc_clock rejected');
select throws_ok($$select public.sync_push('tasks', '[{"id":"t9","data":{"updatedAt":5},"field_clock":{},"created_at":1,"updated_at":1}]')$$, '22023', null, 'reserved key in data rejected');

-- 8. purge_tombstones: tylko starsze niż 90 dni.
reset role;
insert into public.sessions (owner_id, id, data, field_clock, created_at, updated_at, deleted_at)
select '00000000-0000-0000-0000-00000000000a', v.id, '{}', '{}', 1, 1, v.d
from (values
  ('old', (extract(epoch from now()) * 1000)::bigint - 91::bigint * 86400000),
  ('recent', (extract(epoch from now()) * 1000)::bigint - 89::bigint * 86400000),
  ('alive', null::bigint)) as v(id, d);
select is(public.purge_tombstones(), 1, 'purge removes one old tombstone');
select is((select array_agg(id order by id) from public.sessions), array['alive', 'recent'], 'recent tombstone and live row kept');

select * from finish();
rollback;
