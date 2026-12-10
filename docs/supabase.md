# Supabase Recordings Database

The hosted database for shared recordings (#116). Live playing never uses
it: camera, CV, audio and MIDI stay in the browser (see
[architecture](architecture.md)). Only server routes on Vercel talk to
Supabase, using a secret key that bypasses row level security.

| Piece | Where |
| :--- | :--- |
| Supabase project | `MakeShift`, ref `xaghnmxcdgdmpfzflnsj`, region `us-east-1` |
| Schema | [`supabase/migrations/`](../supabase/migrations/) |
| Secrets | Infisical project `makeshift`, environments `dev` and `prod` |
| Hosting | Vercel project `make-shift`, env vars synced from Infisical |
| Server access | [`frontend/src/server/supabase.ts`](../frontend/src/server/supabase.ts), route handlers in [`frontend/src/server/recordings.ts`](../frontend/src/server/recordings.ts) |
| API contract | [`frontend/src/lib/recordings.ts`](../frontend/src/lib/recordings.ts): request/response types and upload validation shared by routes and client |
| Health check | `GET /api/health`: `200 {"database":{"status":"ok"}}` when connected |

## Recordings routes

The share UI calls these through
[`shareApi.ts`](../frontend/src/app/share/shareApi.ts). Append `?mock=1`
(or `?mock=empty`, `?mock=error`) to a page URL to use the mock fixtures
instead, for example without Infisical access.

| Route | Result |
| :--- | :--- |
| `GET /api/recordings` | `200` visible summaries including `replayCount`, 6 per page. Optional `q` (title contains, case-insensitive, max 100 characters), `sort` (`newest` API default, `oldest`, `longest`, `most-replays`), `maxOctaves` (songs spanning that many octaves or fewer), `ids` (comma-separated UUIDs, max 100, for favorites) and `cursor`. Pass the opaque `nextCursor` back with the same filters and sort; `400` bad query/cursor. Recommendation paging uses offsets; other sorts retain keyset paging. |
| `GET /api/recordings/:id` | `200` with notes; `404` when missing, hidden or not a UUID |
| `POST /api/recordings/:id/replays` | Body `{listenedMs: integer}` in 0-1,800,000; `200 {counted: boolean}`. False for insufficient listening, zero duration, hidden or missing recordings; `400` invalid body, `413` oversized body, `404` invalid UUID. |
| `POST /api/recordings` | `201 {id, deleteToken}`; `400` with `issues`; `413` over 1 MB; `429` with `Retry-After` after 5 uploads from one client in 10 minutes; `503` on any Vercel deployment unless `RECORDING_UPLOADS=1` |
| `DELETE /api/recordings/:id` | `200 {deleted: true}` when the token's SHA-256 matches; `403` wrong or missing token; `404` already gone |

### Name filter

Titles and author names are refused with `400` when they contain a blocked
word (#280). The check lives in the shared `validateUpload`, so the route,
the mock store and the share forms apply the same rule; the forms show the
message under each blocked field before anything is sent, and ask for the
author name again when the saved sharing name is blocked. The sharing-name
editor in My recordings refuses blocked names too. Saving a take privately is
not filtered.

- **List:** [`frontend/src/lib/blockedNameWords.json`](../frontend/src/lib/blockedNameWords.json)
  is Luis von Ahn's whole
  [Offensive/Profane Word List](https://www.cs.cmu.edu/~biglou/resources/bad-words.txt)
  (CMU, fetched 2026-11-11, 1,383 entries, SHA-256
  `76425270af0ea70e22b6f0145ba670d64bdf4304dac017324c2b3d14ea9b95fe`), with no
  words removed. Entries are only normalized like input text (lowercase,
  look-alikes mapped, hyphens and apostrophes dropped, so `brea5t` becomes
  `breast` and `beat-off` becomes `beatoff`) and deduplicated, leaving 1,367.
  The source page states no license; it offers the list for anyone who wants
  to block offensive terms. Nothing is fetched at runtime.
- **What it blocks:** the list includes ordinary words, nationalities,
  religions, identities and first names (`god`, `jesus`, `christian`, `church`,
  `bible`, `muslim`, `african`, `asian`, `chinese`, `mexican`, `black`, `gay`,
  `girls`, `kid`, `fire`, `killer`, `drunk`, `dead`, `ho`, `uk`, `dick`), so
  titles such as "Africa", "Killer Queen" or "Jesus Loves Me" and an author
  named Christian are refused too.
- **Matching** ([`nameFilter.ts`](../frontend/src/lib/nameFilter.ts)): accents
  are dropped, case folded and look-alikes mapped (`0`→o, `1`→i, `3`→e, `4`→a,
  `5`/`$`→s, `7`→t, `8`→b, `@`→a, `!`/`|` between letters→i). Text is split
  into words and each word is compared whole, also with runs of three or more
  repeated letters squeezed and a plural `s` removed. Words joined by a hyphen
  or apostrophe are also checked as one word, and single letters in a row
  (`f u c k`, `s.h.i.t`) are joined. Only `fuck` is matched inside other
  words. Whole-word matching is what lets `Scunthorpe`, `class`, `Dickens`,
  `cumin` and `spices` through.
- **Limits:** English only; no non-Latin look-alikes (Cyrillic `о`), words
  split by spaces into pieces longer than one letter, or compounds not on the
  list. Existing rows are not rechecked; hide them with the `hidden` flag. To
  refresh the list, normalize the new file the same way and update the entry
  count in `tests/frontend/nameFilter.test.ts`.

Every route returns `503` when Supabase is unconfigured and `502` when the
database fails, without echoing database messages. Uploads are refused on
Vercel (production and preview) unless `RECORDING_UPLOADS=1`; local
`npm run dev` accepts them.

### Upload rate limit

Each client gets 5 accepted uploads per sliding 10 minutes (#129). Serverless
memory does not persist between requests, so the upload route stores every
recording through the `upload_recording` database function. In one
transaction it takes a per-key advisory lock, drops expired rows, then either
claims a slot and inserts the recording, returning its `id`, or returns
`retry_after`, the seconds until a slot frees up, which the route sends as
`429` with `Retry-After`. A failed insert rolls back its claim, so it spends
no slot. Invalid or oversized uploads are rejected before the call and spend
nothing. If the call fails, the upload fails with `502` rather than skipping
the limit.

The key is the first `x-forwarded-for` address, which Vercel overwrites with
the client address. IPv6 clients share one key per /64. Only its SHA-256 is
stored. Clients behind one NAT share a limit, and the limit is per network,
not per person. Apply the migration before setting `RECORDING_UPLOADS=1`.

A shared take keeps its delete token in the browser. Deleting the take stops
its share first and keeps the take if that fails, so the token is never lost
while the share is up. Shares made under `?mock=` are marked and only stopped
in the mock store, and their links keep `?mock=1`.

## `recordings` table

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` | Primary key, `gen_random_uuid()` |
| `title` | `text` | 1-100 characters |
| `author_name` | `text` | Display name, 1-50 characters |
| `device_id` | `text` | Anonymous per-browser ID, 1-128 characters |
| `bpm` | `integer` | 20-400, quarter-note BPM |
| `meter` | `jsonb` | Numerator integer 1-32; denominator 1/2/4/8/16/32; legacy default 4/4 (#207) |
| `duration_ms` | `integer` | Non-negative |
| `note_count` | `integer` | Non-negative |
| `notes` | `jsonb` | Note-list JSON; must be an array |
| `delete_token_hash` | `text` | SHA-256 hex of the delete token, never the token |
| `hidden` | `boolean` | Moderation flag, default `false` |
| `created_at` | `timestamptz` | Default `now()` |
| `replay_count` | `integer` | Non-negative qualifying replay count, default 0 |
| `last_replayed_at` | `timestamptz` | Latest qualifying increment, initially null |
| `retention_started_at` | `timestamptz` | Start of the inactivity window: upload time, or when the #289 migration ran for older rows |

`recording_cleanup_runs` logs each inactive-recording cleanup: `ran_at`,
`inactive_for` and `deleted_count`.

`upload_rate_limits` holds one row per accepted upload still inside the
window: `key_hash` (SHA-256 hex of the client key) and `created_at`.

Row level security is enabled with no policies on all three tables, and
`anon`/`authenticated` have no grants; only `service_role` can execute
`upload_recording`. Browsers therefore cannot read or write the table with the
publishable key; every access goes through a server route.

## Secrets

| Name | Used by | Notes |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Server routes | `https://<ref>.supabase.co` |
| `SUPABASE_SECRET_KEY` | Server routes | `sb_secret_...`. Server only; never prefix with `NEXT_PUBLIC_` |
| `RECORDING_UPLOADS` | Upload route | `1` opens uploads on Vercel (production and preview); set only after the `upload_rate_limits` migration is applied |
| `SUPABASE_DB_PASSWORD` | Migrations | Postgres password for `supabase db push` when not using `supabase login` |

Nothing is committed. `frontend/.env.example` lists the names only, and
`.env*` files are git-ignored.

## Local setup

1. Install the CLIs: `brew install infisical/get-cli/infisical` and use
   `npx supabase` (no install needed).
2. Ask Jadden for access (Harry's invite is still pending) to the Infisical project `makeshift`
   (Infisical > project > Access Control > Invite members, role Developer).
3. Log in: `infisical login`.
4. Run the app with secrets injected (from `frontend/`; the repo's
   `.infisical.json` selects the project):

   ```sh
   infisical run --env=dev -- npm run dev
   ```

5. Open <http://localhost:3000/api/health>. `"status":"ok"` means the app
   reached the `recordings` table.

Without Infisical access the app still runs; `/api/health` returns
`503 {"database":{"status":"unconfigured"}}` and playing is unaffected.

## Running migrations

```sh
npx supabase login                                 # once per machine, real terminal
npx supabase link --project-ref xaghnmxcdgdmpfzflnsj
npx supabase migration new <name>                  # adds supabase/migrations/<ts>_<name>.sql
npx supabase db push --linked                      # applies pending migrations
npx supabase migration list --linked               # local and remote should match
npx supabase db advisors --linked                  # security/performance lints
```

`supabase login` needs an interactive terminal; the `!` prefix in agent
sessions is not one. Test a migration first against a throwaway database
(`npx supabase start` with Docker, then `npx supabase db reset`).
Never edit a migration that has already been pushed; add a new one.

## Vercel sync

Infisical pushes secrets to Vercel with a Secret Sync, so Vercel never holds
values that are missing from Infisical:

| Infisical environment | Vercel environment |
| :--- | :--- |
| `prod` | Production |
| `dev` | Preview |

Set up (done 2026-09-30): Infisical > Integrations > App Connections > Add >
Vercel, using a Vercel access token (a Full Account token if a team-scoped
token fails validation). Then
Secret Syncs > Add > Vercel, pick project `make-shift`, map the
environments above and enable auto-sync. Redeploy after the first sync
(`vercel deploy` or push a commit), because env changes apply to new builds.

## Rotating secrets

1. **Secret key:** Supabase > Project Settings > API Keys > create a new
   secret key. Update `SUPABASE_SECRET_KEY` in Infisical (`dev` and `prod`),
   let the sync run, redeploy, confirm `/api/health` is `ok`, then delete
   the old key in Supabase.
2. **Database password:** Supabase > Project Settings > Database > Reset
   password. Update `SUPABASE_DB_PASSWORD` in Infisical.
3. **Vercel token used by Infisical:** create a new token in Vercel, update
   the Infisical App Connection, then revoke the old token.
4. Remove a person's access by removing them from the Infisical project, then
   rotate any secret they could read.

## Meter migration (#207)

Apply `20261027000000_recording_meter.sql` with `npx supabase db push --linked`
before deploying the updated API. The new routes select/insert `meter`; an
unmigrated database will return route errors. Upload omission uses 4/4, explicit
invalid meter returns 400, and list/read return validated meter. Existing rows
receive 4/4. [Meter semantics](meter.md) apply to previews and MIDI downloads.
Local migration execution is pending: Supabase CLI/project credentials are not
available in this checkout. Mocked API tests are not evidence of live migration.

Preview uses Infisical `dev` and Production uses `prod`; those environment
names do not prove database isolation. Compare their configured `SUPABASE_URL`
project refs before rollout. If both point to the documented hosted project,
apply the additive meter migration there before deploying either environment.
Verify `supabase migration list --linked` and a live recordings list/read
request before merging/deploying. Hosted migration status remains unverified.

## Octaves migration (#281)

`20261109000000_recording_octaves.sql` adds `public.recording_octaves(notes)`
and `recordings.octaves`: the octaves of the smallest sheet that holds the
song. Sheets start on a C and run 1-3 octaves to a shared final C, so the
count is measured from the C at or below the lowest note (B4 to D5 needs two)
and matches `recordingOctaves` in `frontend/src/lib/recordings.ts`. The
migration backfills every row with that function, adds visible-row indexes for
the oldest and longest sorts, and makes `upload_recording` store the `octaves`
the API sends, or derive it from `notes` when the field is absent. That
fallback keeps uploads from the API deployed before this migration working
during the rollout window. Only `service_role` may call the function. Title search is a `ilike` scan, which is fine
at the current table size; add a trigram index if the list grows large.

On 2026-11-12 the migrations ran in PGlite 0.3.14 (an ad hoc script, not a
repository test): the backfill gave B4-D5 2, C4-C5 1, C3-D5 3, A3-E5 3 and
empty or unparseable notes 1, and `upload_recording` derived 2 for a B4-D5
upload without `octaves` and kept a sent value. Hosted Postgres execution is
still pending. Apply it to a throwaway
database first, then `npx supabase db push --linked`, and check
`supabase migration list --linked` plus a live list request with `sort=longest`
and `maxOctaves=1` before deploying. Apply it before the deploy that sends
those parameters.

## Pedal migration (#222)

Apply `20261113000000_recording_pedals.sql` before the new API. It adds nullable
`pedals` JSONB; old rows remain note-only. The migration also updates the rate-limited
`upload_recording` function to store pedals alongside notes and octaves.
Read/upload routes preserve controls
and compute duration through the last control boundary. The shared validator
rejects malformed/unsupported control data before any database request.
Migration execution and live round trips remain pending until the linked
Supabase CLI/environment is available.

## Qualifying replays and recommendations (#290)

Apply `20261119000000_recording_replays.sql` before deploying this API or UI.
It adds counters to existing recordings without changing notes: old rows start
at zero with no last-replay timestamp; historical playback is not backfilled.
The migration supplies the service-role-only `record_recording_replay` SQL
function and the summary-only `recording_recommendations` view, with an index
matching its ordering. The view uses invoker security; browsers have no direct
grants. Only the server calls the database, and the increment and timestamp
update occur together in one UPDATE.

For songs at least 30 seconds long, qualification requires 30 seconds of active
wall-clock playback. Shorter songs require half their duration, rounded up to
whole milliseconds. Qualification uses duration rounded to whole milliseconds,
matching upload storage; the player also rounds elapsed listening to whole
milliseconds before comparison and submission. Zero-duration songs never qualify. Pause, initialization,
audio failure and skipped positions do not add listening time. Backward seeks
allow further actual listening; speed changes do not multiply elapsed time.
Pause/resume stays in one attempt; Play again starts another. Private players
and Play along do not submit replay counts.

The Shared tab initially requests `sort=most-replays`; My recordings retains
newest first. Songs at least 10 seconds long rank first by replay count, then
creation time and ID, all descending. Shorter songs fill later positions by
creation time and ID only, regardless of their replay count. Search, favorites
and octave filters apply before paging. Each request returns at most six
summaries, using a seventh database row only to determine whether another page
exists; it does not download every recording or any notes for sorting.

Recommendation cursors are opaque offset markers (`replays:6`, etc.). Moving
ranks can cause repeats or skipped songs between page requests. The dialog
removes repeated IDs when appending pages; refreshing starts a new ranking.
Other sorts keep their existing keyset cursors. This is deliberately a simple,
best-effort recommendation list rather than a snapshot of the database.

A player marks an attempt submitted before making its one HTTP request. There
are no automatic retries or per-attempt database rows. A failed/lost request can
miss a replay; independently duplicated requests can increment again. The
server validates the body and duration threshold but trusts client-reported
listening time: this is a popularity hint, not an abuse-resistant measurement.
Metric failure does not stop audio or show a playback error. Mock mode uses
the same thresholds and ordering but keeps increments only in its store
instance until reload.

Regression SQL: [recording_replays.sql](../tests/database/recording_replays.sql).
Run only against a disposable empty PostgreSQL database with Supabase roles:

```sh
psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f tests/database/recording_replays.sql
```

The script includes all migrations in order and rolls its schema/data changes
back. Local embedded PostgreSQL verification is recorded in
[the testing guide](../tests/README.md#qualifying-replays-verification-issue-290).
Hosted Supabase migration, PostgREST access and deployment round trips remain
unverified. After approval, apply pending migrations using the commands above,
confirm the migration list, and verify list/read and a qualifying replay against
a disposable shared recording before rollout.

## Inactive recording cleanup (#289)

Shared recordings are deleted after 30 days without a qualifying replay (#290).
Browser-local takes in My recordings are never touched.

| Piece | Value |
| :--- | :--- |
| Migration | `20261208000000_recording_retention.sql` |
| Function | `public.delete_inactive_recordings(p_inactive_for interval default '30 days')`, returns the deleted count; refuses windows under 1 day |
| Schedule | pg_cron job `delete-inactive-recordings`, hourly at minute 17 (UTC) |
| Results | One `recording_cleanup_runs` row per run; pg_cron status in `cron.job_run_details` |
| User notice | `SHARED_RETENTION_DAYS` in [`recordings.ts`](../frontend/src/lib/recordings.ts); keep it equal to the SQL default |

**Rule.** A recording's last activity is the later of `retention_started_at`
and `last_replayed_at`. It is deleted once that time is strictly more than 30
days before the run. New uploads start their window at upload time. Rows that
exist when the migration runs get `retention_started_at` set to that moment, so
every existing recording gets a full 30 days. Hidden recordings follow the same
rule. With an hourly schedule, an expired recording can stay listed for up to
one hour.

**Concurrency.** Cleanup locks expired rows with `for update skip locked`, then
rechecks the rule as it deletes. A replay committed before the lock moves
`last_replayed_at` and the row is kept. A replay still in progress holds the
row lock, so cleanup skips it for that run. A replay after the delete finds no
row and returns `counted: false`. Reruns delete nothing new.

**Users.** Both share forms say "Shared songs are removed after 30 days without
a play." before the Share button. A deleted song's link returns `404` and the
existing "Song not found" view, which now names the 30-day rule. The list
simply stops returning the row.

### Deploying

1. Apply the migration: `npx supabase db push --linked`. On hosted Supabase it
   enables pg_cron (`create extension if not exists pg_cron with schema
   pg_catalog`) and schedules the job. Databases without pg_cron get the
   function and a notice, but no schedule.
2. Confirm the job: `select jobname, schedule, command from cron.job where
   jobname = 'delete-inactive-recordings';`
3. After the next minute 17, confirm a run: `select * from
   public.recording_cleanup_runs order by id desc limit 5;` and `select status,
   return_message from cron.job_run_details order by start_time desc limit 5;`
4. The first deletions are possible 30 days after the migration ran.

To change the window, reschedule with `select cron.schedule(
'delete-inactive-recordings', '17 * * * *', $$select
public.delete_inactive_recordings(interval 'N days')$$);` and update
`SHARED_RETENTION_DAYS`. Pause cleanup with `select
cron.unschedule('delete-inactive-recordings');`.

Regression SQL:
[recording_retention.sql](../tests/database/recording_retention.sql). Run it
like the replay script, against a disposable empty database:

```sh
psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f tests/database/recording_retention.sql
```

Local results are in
[the testing guide](../tests/README.md#inactive-recording-cleanup-verification-issue-289).
Hosted migration, pg_cron scheduling and a real cleanup run are unverified.

## Explicit hosted round-trip verification (#319)

[recordingsHosted.mjs](../tests/frontend/recordingsHosted.mjs) requires
MAKE_SHIFT_URL to explicitly select an approved HTTPS deployment. From the
repository root run `node tests/frontend/recordingsHosted.mjs` after selecting
that target. It uploads one synthetic 7/8 recording, verifies read data and
replay rejection/qualification, then deletes its fixture and verifies 404.
This is a mutating test, consumes one upload-rate slot and must not run against
an arbitrary deployment by default. The delete token stays in memory; only
that run's returned recording ID is targeted for cleanup. A lost creation
response or failed cleanup can require manual fixture cleanup before retry.

No Supabase dashboard credentials are needed when the selected public API is
configured, sharing is enabled and the schema is compatible. This public API
check does not inspect migration history or prove backfill/role configuration.
Actual target selection and hosted execution are pending; see
[implementation checks and limits](../tests/README.md#hosted-recording-round-trip-runner-319-2026-12-03).

### Selected-host execution update, 2026-12-03

The approved API-08 runner was executed once on the selected chi hostname.
Health and fixture creation succeeded, but its first read returned 502. Finally
cleanup completed; subsequent read-only checks still failed, so removal's 404
confirmation and metadata/meter/replay verification remain blocked. See the
[actual execution report](../tests/manual/2026-12-03_API-08.md). Do not interpret
passing health (select id only) as confirmation that list/read schema is valid.
Server/database logs and migration/schema verification are needed before retest;
no migration or hosting change was made during this run.

### Search/filter runner extension, 2026-12-04

The hosted runner now uses one two-note/two-octave fixture and checks title
search, octave boundaries, literal search characters and an empty ID selection.
It uses the same single upload slot and limits list queries to its own ID.
[Implementation verification](../tests/README.md#hosted-searchfilter-runner-extension-319-2026-12-04)
used intercepted responses only; live verification remains blocked by the
previous chi read failure. No new hosted run is claimed. This does not verify
pagination, replay ranking or migration backfill.

### Read-only pagination verification (#319)

The separate `tests/frontend/recordingsPagination.mjs` runner accepts an
explicit HTTPS `MAKE_SHIFT_URL` and seven comma-separated visible UUIDs in
`RECORDING_IDS`. It checks six-plus-one pagination for all four sorts without
creating or modifying database rows. Most-replays checks eligibility grouping
and descending eligible replay counts across pages. It does not verify
tie-breakers or migration backfill. Primary newest, oldest and longest
ordering is also checked across pages. Hosted execution
remains pending; see the
[runner verification](../tests/README.md#hosted-pagination-runner-319-2026-12-05).

### Hosted rate-limit verification (#319)

`tests/frontend/recordingsRateLimit.mjs` uploads five synthetic takes, expects
429 plus Retry-After on the sixth, and deletes the fixtures using their tokens.
It requires an explicit HTTPS `MAKE_SHIFT_URL` and a quiet ten-minute upload
window on the test network. It must be invoked separately from other upload
tests; deletion does not restore quota. The runner has only been verified with
intercepted responses. No hosted execution is claimed. See the
[procedure and limits](../tests/README.md#hosted-upload-rate-limit-runner-319-2026-12-05).
