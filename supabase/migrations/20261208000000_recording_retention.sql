-- Inactive shared recording cleanup (#289). A recording expires after 30 days
-- without a qualifying replay (#290), measured from its upload or, for rows
-- that predate this migration, from when the migration ran.

alter table public.recordings
  add column retention_started_at timestamptz not null default now();

comment on column public.recordings.retention_started_at is
  'Start of the inactivity window: upload time, or policy start for older rows.';

create index recordings_last_active_idx
  on public.recordings ((greatest(retention_started_at, last_replayed_at)));

create table public.recording_cleanup_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  inactive_for interval not null,
  deleted_count integer not null check (deleted_count >= 0)
);

comment on table public.recording_cleanup_runs is
  'One row per inactive-recording cleanup; server access only.';

alter table public.recording_cleanup_runs enable row level security;
revoke all on table public.recording_cleanup_runs from anon, authenticated;

-- Row locks make this safe beside record_recording_replay: a replay committed
-- before the lock is seen by the recheck, a replay still in flight keeps its
-- row locked and is skipped, and a replay after the delete finds no row.
create function public.delete_inactive_recordings(
  p_inactive_for interval default interval '30 days'
) returns integer
language plpgsql
set search_path = ''
as $$
declare
  cutoff timestamptz;
  deleted integer;
begin
  if p_inactive_for is null or p_inactive_for < interval '1 day' then
    raise exception 'inactive_for must be at least 1 day';
  end if;
  cutoff := now() - p_inactive_for;

  with expired as (
    select id from public.recordings
    where greatest(retention_started_at, last_replayed_at) < cutoff
    for update skip locked
  ), removed as (
    delete from public.recordings r
    using expired
    where r.id = expired.id
      and greatest(r.retention_started_at, r.last_replayed_at) < cutoff
    returning r.id
  )
  select count(*) into deleted from removed;

  insert into public.recording_cleanup_runs (inactive_for, deleted_count)
  values (p_inactive_for, deleted);
  return deleted;
end;
$$;

revoke all on function public.delete_inactive_recordings(interval)
  from public, anon, authenticated;

-- Hourly on hosted Supabase. Plain PostgreSQL without pg_cron (local tests)
-- keeps the function and skips the schedule.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule(
      'delete-inactive-recordings',
      '17 * * * *',
      'select public.delete_inactive_recordings()'
    );
  else
    raise notice 'pg_cron unavailable; inactive recording cleanup is not scheduled';
  end if;
end;
$$;
