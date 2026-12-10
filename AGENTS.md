# Repository Instructions

These instructions apply to every contributor and coding agent (Codex, Claude,
or anything else). `CLAUDE.md` points here, so keep this file as the single
source of truth.

## Project Scope and Architecture

MakeShift is a browser-based virtual piano played on a printed keyboard using
a webcam. Prioritize accurate intentional press/release detection and low-latency
sound, with calibration, visual feedback, velocity and MIDI recording/export.
Read [the architecture](docs/architecture.md) before changing subsystem boundaries;
it separates existing behavior from planned work and links implementation issues.

- Target pipeline: camera → CV worker → calibrated detection → musical events →
  browser audio, MIDI and feedback. Vercel serves the application/assets; live
  playing has no per-note network or WebRTC dependency.
- Start browser synthesis with JavaScript in an AudioWorklet. C++/PortAudio
  outputs on its host machine and remains a native reference, not browser
  playback. A WebAssembly port needs a documented reason.
- Process fresh frames with bounded pending work. Keep expensive CV off the UI
  thread and audio dispatch independent of React renders and MIDI processing.
  Avoid blocking work and avoidable allocations in audio rendering.
- Use validated versioned calibration and explicit session/press identities.
  Stop/invalidation releases notes and rejects stale events. Polygon overlap
  alone does not establish finger contact.
- Evaluate accuracy and latency together: under 3% combined detection errors and
  under 50 ms physical-press-to-sound are verification targets, not current claims.
  Follow the [RVTM addendum](docs/rvtm_browser_addendum.md) and inventory; report
  conditions, hardware, distributions and measurement limits.
- Keep versions in manifests/lockfiles and model/runtime assets compatible.
  The architecture lists existing versus planned tools and verification.
## Read First

- `docs/dev_process.md`: PR workflow, issue linking, branch and PR naming,
  review requirements, and documentation style. Follow it for every change.
- `tests/README.md`: how to run each test suite, the known defect list, the
  root cause analysis (RCA) log, and severity rules for defects.
- `tests/verification_test_inventory.md`: every verification test, the
  requirement it covers, its owner, and whether CI runs it.

## Repository Map

| Path | Contents |
| :--- | :--- |
| `frontend/` | Next.js web client: camera, Home keyboard scan and settings, CV overlays, MIDI utils and local library operations |
| `frontend/public/vision/`, `frontend/public/models/`, `frontend/scripts/prepare-vision.mjs` | Vision contact worker, MediaPipe hand motion worker/model and build-time WASM asset copy |
| `frontend/public/audio/` | Static AudioWorklet and shared fixed-voice DSP |
| `frontend/src/app/audio/` | Browser audio owner and user-triggered sound check |
| `frontend/src/app/tutorial/` | Tutorial walkthrough over Home (menu; setup, record and pedals flows; look-down voice, keyboard controls). It highlights controls marked `data-tour`; `/tutorial` redirects to it |
| `frontend/src/app/share/` | Shared recordings UI: API client, store (mock fixtures with `?mock=`), post-recording save dialog, songs dialog (Shared and My recordings tabs), piano roll; `play/[id]/` share links open the song (or a not-found message) in the shared-songs dialog |
| `frontend/src/diagnostics/` | Shared bounded metrics and explicit camera-video registry |
| `frontend/src/events/` | Shared browser note schema, clocks, session dispatch and audio adapter |
| `frontend/src/cv/` | ArUco marker detection, homography, keyboard geometry, falling-notes geometry, bounded home Vision camera worker owner, legacy shadow worker and per-finger contact state |
| `frontend/src/lib/` | Shared utilities: versioned `localStorage` access, the recordings API types/validation used by client and server, and the shared-name word filter |
| `frontend/src/app/api/` | Server routes; `/api/health` checks the recordings database, `/api/recordings` lists, reads, uploads and deletes shared recordings |
| `frontend/src/server/` | Server-only Supabase access and recordings route handlers (never import from client code) |
| `supabase/` | Supabase CLI config and SQL migrations for shared recordings |
| `backend/` | C++ audio engine (PortAudio), nanobind module and native CV viewer |
| `backend/src/CV/` | Native and WASM finger/shadow pipeline. `Vision.cpp` owns the reference, `Pipeline.cpp` coordinates detection, and `PinchContact.cpp` determines fresh contact. See `docs/cv_pipeline.md`. |
| `backend/src/CV/wasm/` | Vision WASM bindings, public loader/types, pinned toolchain and tracked `dist/` handoff bundle; see `docs/cv_wasm.md` |
| `tests/cv/` | Native CV suites and native/WASM Node/browser-worker parity checks |
| `images_test_cases/` | PNG snapshots saved from the interactive CV replay page |
| `tests/` | Test inventory, testing guide, and suite subdirectories |
| `tests/audio/` | C++ GoogleTest audio and queue suites |
| `tests/database/` | Disposable PostgreSQL migration and replay-ranking regressions |
| `tests/frontend/` | Vitest MIDI tests and contrast audit |
| `tests/python/` | Python tests (currently a placeholder) |
| `tests/automation/` | Repository-process RCA tests |
| `tests/manual/` | Manual test template and completed manual test reports |
| `docs/` | Architecture, browser RVTM addendum, process, SDP, V&V plan, design, subsystem notes |
| `docs/SBOM.json`, `docs/SBOM.commit.txt`, `.syft.yaml` | Generated source dependency inventory, scanned revision and Syft exclusions |
| `docs/piano-sheet-*.pdf` | Actual-size printable starter and right-marker extension piano sheets; generator in `docs/generate_piano_sheets.py` |
| `.github/workflows/` | CI: tests, linting, frontend checks, RCA validation/publication, Syft SBOM artifacts |
| `.github/scripts/` | Trusted RCA validation and comment automation |
| `.github/pull_request_template.md` | PR description and RCA authoring instructions |
| `.github/ISSUE_TEMPLATE/` | Defect report template |

## Workflow

1. Start from an issue. If none exists, open one first (see
   `docs/dev_process.md`).
2. Branch as `type/<issue>-short-description` in your fork.
3. Make the smallest change that closes the issue. Do not fix unrelated code
   in the same PR; open or reference a separate issue instead.
4. Run the checks for every area you touched (below) before opening a PR.
5. Update documentation in the same PR (see "Keep Docs in Sync").
6. Open the PR against upstream `main` with `Closes #N` in the description and
   the "What changed / Why / How it was tested" sections.

## Checks to Run

| Area touched | Commands (from repo root unless noted) |
| :--- | :--- |
| Frontend | `cd frontend && npm run lint && npx tsc --noEmit && npx vitest run && npm run test:contrast && npm run build` |
| Frontend browser | With `npm start` running: `npm run test:deployment`, `npm run test:keyboard-layout-browser`, `MIDI_BROWSER_CHANNEL=chromium npm run test:midi-browser`, `npm run test:ui-selenium`, `npm run test:a11y-selenium`, `npm run test:keyboard-a11y-selenium`, `npm run test:meter-browser`, `npm run test:recovery-browser`, `npm run test:my-recordings-browser` and `AUDIO_BROWSER_CHANNEL=chromium npm run test:audio-browser` (`npx playwright install chromium` once) |
| Hosted recordings | After explicit target selection, set `MAKE_SHIFT_URL` and run `node tests/frontend/recordingsHosted.mjs`; creates/deletes one fixture and consumes an upload slot; never run against an unspecified site |
| Hosted pagination | Set HTTPS `MAKE_SHIFT_URL` and seven visible UUIDs in `RECORDING_IDS`; run `node tests/frontend/recordingsPagination.mjs`; read-only, manual invocation |
| Hosted rate limit | Coordinate a quiet ten-minute upload window, set HTTPS `MAKE_SHIFT_URL`, then run `node tests/frontend/recordingsRateLimit.mjs`; creates/deletes fixtures and consumes five upload slots; manual invocation only |
| Hosted redirects | `node tests/frontend/httpsRedirect.mjs` (public official hostname by default; `MAKE_SHIFT_URL` may select an HTTPS test deployment); read-only HEAD requests |
| Database | `npx supabase db push --linked` for new migrations; see `docs/supabase.md` |
| Python | `python -m ruff check backend/src tests`, `python -m mypy backend/src --check-untyped-defs`, `python -m pytest` |
| C++ | `cmake -B build -S backend && cmake --build build --config Release && ctest --test-dir build -C Release --output-on-failure` |
| Native CV | `sh backend/run_shadow_camera.sh --help`, then `ctest --test-dir build/vision --output-on-failure`; live review per `docs/cv_pipeline.md` |
| Vision WASM | `bash backend/build_vision_wasm.sh`, `ctest --test-dir build/vision-wasm --output-on-failure`, `node tests/cv/wasm_parity.mjs`, `node tests/cv/wasm_browser.mjs`; see `docs/cv_wasm.md` |
| C++ formatting | `clang-format --dry-run --Werror` on changed files (`.clang-format`, clang-format 17) |
| RCA automation | `node --test tests/automation/rca.test.cjs` (Node 22); CI: `rca-tests.yml` |
| SBOM workflow | `actionlint .github/workflows/sbom.yml`; `node --test tests/automation/sbom.test.cjs`; generate with Syft v1.55.0 and run `node tests/automation/validate-sbom.cjs <SBOM.cdx.json>`; CI: `sbom.yml` |
| Release workflow | `actionlint .github/workflows/release.yml`; verify the package smoke check in the PR Actions run and release attachment after dispatch on `main`; CI: `release.yml` |
| Dependency review workflow | `actionlint .github/workflows/dependency-review.yml`; verify clean and known-vulnerable dependency changes through GitHub Actions; record run/job evidence in the inventory |

Frontend CI also runs when the tracked Vision WASM bundle changes. For the
synthetic Home-to-worker-to-audio integration check, build the native fixture
exporter with `sh backend/run_shadow_camera.sh --help`, then run
`cd frontend && npm run test:vision-browser` against the production server.

The C++ build requires Python 3.12 and nanobind (`pip install -r requirements.txt`).
If a check cannot run locally (for example, no audio device or no CMake),
say so in the PR description instead of claiming it passed.

## Keep Docs in Sync

A change is not done until the matching documentation is updated:

- **New, changed, or moved test file:** add or update every affected test row in
  `tests/verification_test_inventory.md` (ID, level, requirement, owner, tool,
  automation, implementation status, CI status, source link, execution evidence).
  When implementing a planned test, update its existing ID in that same PR;
  do not leave it marked Planned or create a duplicate row. Audit the actual
  test cases, not just filenames. Mark partial coverage and hardware skips
  explicitly. Set CI integration only when the workflow invokes the test,
  and link a specific GitHub Actions run/job log once execution is verified.
  A source link, workflow landing page, or successful build alone is not
  evidence that a test passed. Keep unverified results and dates pending.
  Assign owners by the behavior tested: Carl Xu for audio/latency,
  Jadden Picardal for UI, Francis Ozua for computer vision, and Harry Deng
  for MIDI and other areas.
- **New CI job or workflow change:** update the "CI Integrated?" column for
  affected tests and the check table above.
- **Defect found:** High or Medium severity defects get a GitHub issue using the
  defect report template, and a row in the known defects table in
  `tests/README.md`. Severity rules live in `tests/README.md`.
- **RCA-required defect fixed:** High severity defects and the assignment
  example (any severity) require an RCA. Keep the issue's severity and RCA
  requirement fields accurate; use the `rca-required` issue label for older
  reports or additional requested RCAs. Keep the `bug` label on defect issues.
  Add one explicit RCA block per defect to the fix PR using the template in
  `tests/README.md`, and close each target with `Closes #N`. Complete the RCA
  log row in that same PR, including the issue URL, fix PR URL, and regression
  test. Open a draft first if the PR number is needed for the row. Reviewers
  check the analysis and actual evidence before approval. Automation posts
  the merge-time RCA after merge; do not also post it manually. Recover a
  failed publication through the Actions rerun procedure in `tests/README.md`.
- **Manual test of a critical workflow, or one that exposes a critical defect:**
  copy `tests/manual/manual_test_template.md` into a new dated report in
  `tests/manual/`.
- **New folder, subsystem, or moved files:** update the repository tree in
  `docs/dev_process.md` and the map above.
- **New requirement or changed scope:** update the RVTM and SDP, then map at
  least one test to the requirement in the inventory.

## Conventions

- Frontend colors come from `--color-*` tokens in `frontend/src/app/globals.css`.
  Do not hardcode hex values; add new token pairs to `tests/frontend/check-contrast.mjs`.
- Python follows `ruff.toml` (79-character lines). C++ follows `.clang-format`.
- Keep test implementations, helpers, and fixtures in the matching suite
  subdirectory under `tests/`. Frontend Vitest specs belong in `tests/frontend/`;
  configure discovery in `frontend/vitest.config.mts`. Keep package and build
  configuration with its owning tool, and document any necessary exception.
- Remove debug `console.log` calls before opening a PR, especially inside
  per-frame loops.
- Tests that need hardware (camera, audio device) must skip explicitly
  (`GTEST_SKIP()`, `pytest.skip`) rather than return early and report a pass.
