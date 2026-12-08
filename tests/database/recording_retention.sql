-- Run only against a disposable empty PostgreSQL database with Supabase roles.
-- psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f tests/database/recording_retention.sql
-- All schema/data changes roll back. Migration files are resolved relative to this file.
-- now() is fixed for the transaction, so boundary fixtures are exact.
begin;
\ir ../../supabase/migrations/20260930000000_create_recordings.sql
\ir ../../supabase/migrations/20261027000000_recording_meter.sql
\ir ../../supabase/migrations/20261031000000_upload_rate_limits.sql
\ir ../../supabase/migrations/20261109000000_recording_octaves.sql
\ir ../../supabase/migrations/20261113000000_recording_pedals.sql
\ir ../../supabase/migrations/20261119000000_recording_replays.sql

insert into public.recordings (id, title, author_name, device_id, bpm,
  duration_ms, note_count, notes, delete_token_hash, created_at, last_replayed_at)
values
 ('00000000-0000-4000-8000-000000000001', 'Legacy never replayed', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', now() - interval '400 days', null),
 ('00000000-0000-4000-8000-000000000002', 'Legacy old replay', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', now() - interval '400 days', now() - interval '200 days');

\ir ../../supabase/migrations/20261208000000_recording_retention.sql

grant select, insert, update, delete on public.recordings to service_role;

do $$
begin
  assert (select count(*) from public.recordings
    where retention_started_at = now()) = 2,
    'Existing recordings must get a full window from policy start';
  assert not has_function_privilege('anon', 'public.delete_inactive_recordings(interval)', 'execute');
  assert not has_function_privilege('authenticated', 'public.delete_inactive_recordings(interval)', 'execute');
  assert not has_table_privilege('anon', 'public.recording_cleanup_runs', 'select');
  assert not has_table_privilege('authenticated', 'public.recording_cleanup_runs', 'select');
end;
$$;

insert into public.recordings (id, title, author_name, device_id, bpm,
  duration_ms, note_count, notes, delete_token_hash, hidden,
  retention_started_at, last_replayed_at)
values
 ('00000000-0000-4000-8000-000000000003', 'Never replayed, past', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', false,
  now() - interval '30 days 1 millisecond', null),
 ('00000000-0000-4000-8000-000000000004', 'Never replayed, at boundary', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', false,
  now() - interval '30 days', null),
 ('00000000-0000-4000-8000-000000000005', 'Never replayed, recent', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', false,
  now() - interval '1 day', null),
 ('00000000-0000-4000-8000-000000000006', 'Replayed, past', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', false,
  now() - interval '90 days', now() - interval '30 days 1 millisecond'),
 ('00000000-0000-4000-8000-000000000007', 'Replayed, at boundary', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', false,
  now() - interval '90 days', now() - interval '30 days'),
 ('00000000-0000-4000-8000-000000000008', 'Replayed, recent', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', false,
  now() - interval '90 days', now() - interval '1 day'),
 ('00000000-0000-4000-8000-000000000009', 'Hidden, past', 'Fixture', 'fixture',
  120, 10000, 0, '[]', 'fixture', true,
  now() - interval '31 days', null),
 ('00000000-0000-4000-8000-000000000010', 'Revived by replay', 'Fixture', 'fixture',
  120, 30000, 0, '[]', 'fixture', false,
  now() - interval '31 days', null);

-- A qualifying replay committed before cleanup keeps an otherwise expired song.
set local role service_role;
do $$
begin
  assert public.record_recording_replay('00000000-0000-4000-8000-000000000010', 30000);
end;
$$;
reset role;

do $$
declare
  deleted integer;
  remaining uuid[];
begin
  deleted := public.delete_inactive_recordings();
  assert deleted = 3, format('Expected 3 deletions, got %s', deleted);
  select array_agg(id order by id) into remaining from public.recordings;
  assert remaining = array[
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000004',
    '00000000-0000-4000-8000-000000000005',
    '00000000-0000-4000-8000-000000000007',
    '00000000-0000-4000-8000-000000000008',
    '00000000-0000-4000-8000-000000000010'
  ]::uuid[], format('Unexpected survivors %s', remaining);

  assert public.delete_inactive_recordings() = 0, 'Rerun must delete nothing';
  assert (select array_agg(deleted_count order by id) from public.recording_cleanup_runs)
    = array[3, 0], 'Each run must be logged with its count';
  assert (select bool_and(inactive_for = interval '30 days') from public.recording_cleanup_runs);

  assert not public.record_recording_replay('00000000-0000-4000-8000-000000000003', 30000),
    'A replay after deletion must not count';

  begin
    perform public.delete_inactive_recordings(interval '23 hours');
    assert false, 'Windows under one day must be refused';
  exception when raise_exception then
    null;
  end;
  begin
    perform public.delete_inactive_recordings(null);
    assert false, 'A null window must be refused';
  exception when raise_exception then
    null;
  end;
end;
$$;
rollback;
