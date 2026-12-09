# MakeShift Repository Organization

## Repository Tree

```text
MakeShift/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   └── defect_report.yml        # defect (bug) report form
│   ├── pull_request_template.md    # PR sections and RCA instructions
│   ├── scripts/
│   │   └── rca.cjs                 # trusted RCA validator/publisher
│   └── workflows/
│       ├── bypass-checks.yml        # no-op test/lint jobs for non-Python PRs
│       ├── bypass-frontend.yml      # no-op frontend job for non-frontend PRs
│       ├── dependency-review.yml    # introduced high/critical dependency vulnerabilities
│       ├── frontend-ci.yml          # lint, types, Vitest, contrast, build, browser smoke
│       ├── linting.yml              # ruff, mypy, clang-format
│       ├── preview.yml              # Vercel preview link for PRs labeled preview-link
│       ├── rca.yml                  # validate RCA evidence; publish after merge
│       ├── rca-tests.yml            # regression tests for RCA automation
│       ├── release.yml              # versioned web package and GitHub Release
│       ├── sbom.yml                 # Syft CycloneDX generation, validation and artifact upload
│       └── testing.yml              # pytest, CMake build, CTest
├── backend/
│   ├── cv_wasm_interface.md         # proposed JavaScript input/output and lifecycle contract
│   ├── CMakeLists.txt               # audio library, nanobind module, GoogleTest
│   ├── run_shadow_camera.sh         # build/run native side-by-side CV viewer
│   ├── build_vision_wasm.sh         # pinned SDK/OpenCV cross-build and module artifacts
│   └── src/
│       ├── API/
│       ├── audio/                   # AudioEngine (PortAudio) and SpscQueue
│       ├── CV/                     # Vision.cpp reference policy; Pipeline.cpp detector; Constants.hpp settings
│       │   └── wasm/              # JS bindings/loader/types and compiler/source pins
│       │       └── dist/          # tracked compiled WASM handoff bundle and hashes
│       ├── MIDI/
│       ├── Bindings.cpp             # nanobind Python bindings
│       └── __init__.py
├── docs/
│   ├── tutorial.md                  # user getting-started walkthrough
│   ├── how-to.md                    # developer setup, code map, mock recordings and contribution guide
│   ├── architecture.md              # browser target, tooling, delivery boundaries
│   ├── explanation.md               # current architecture, decisions and limitations
│   ├── reference.md                 # developer lookup: APIs, config, schemas, storage
│   ├── cv_pipeline.md              # native algorithm, live viewer, build and verification
│   ├── cv_wasm.md                  # WASM build, module usage and parity handoff
│   ├── cv_automated_testing.md       # working plan for labeled CV recordings and metrics
│   ├── cv_video_tests.md             # quick guide for preparing and running CV video tests
│   ├── cv_verification.md            # sheet, compact accuracy and paced software-latency contracts
│   ├── cv_measurements.md            # latest measured latency, accuracy, octave counts and outputs
│   ├── cv_knuckle_boundary.md        # current knuckle eligibility heuristic and review questions
│   ├── cv_video_test_template.json   # per-video CV labels and calibration template
│   ├── rvtm_browser_addendum.md      # browser requirement/test reconciliation
│   ├── performance.md              # bounded pipeline metrics, clocks and profiling
│   ├── latency_estimation.md       # software estimate, assumptions and sensitivity
│   ├── meter.md                     # validated meter, timing, persistence and export contract
│   ├── browser_audio.md             # browser DSP, transport and verification
│   ├── audio.md                     # polyphony and voice stealing
│   ├── audio_events.md              # native audio event queue contract
│   ├── piano_integration.md         # shared-event consumers, octave layouts and limits
│   ├── live_session.md              # readiness states, tracking timeout and recovery
│   ├── note_events.md               # shared browser event/session/clock contract
│   ├── dev_process.md
│   ├── SBOM.json                    # generated CycloneDX source inventory
│   ├── SBOM.commit.txt              # source revision scanned for the inventory
│   ├── piano_sheet.md               # printable sheet and ArUco marker IDs
│   ├── generate_piano_sheets.py     # deterministic vector PDF generator
│   ├── piano_sheet_requirements.txt # pinned generator dependency
│   ├── piano-sheet-starter.pdf     # actual-size four-marker starter
│   ├── piano-sheet-extension.pdf   # actual-size right-marker extension
│   ├── Piano Sheet.png
│   ├── sdp.md
│   ├── deployment.md                # Vercel hosting, browser support, permissions
│   ├── supabase.md                  # recordings database, secrets, migrations
│   ├── Design Document.pdf
│   └── Final Verification and Validation Plan.pdf
├── frontend/
│   ├── scripts/prepare-vision.mjs  # verify/copy tracked WASM assets before dev/build
│   ├── public/
│   │   ├── models/                 # MediaPipe hand landmark model
│   │   ├── vision/                 # contact and hand motion workers; build-copied WASM runtimes
│   │   └── audio/                   # worklet, sampled-piano.js, procedural synth.js and piano-samples/
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/health/          # recordings database health route
│   │   │   ├── api/recordings/      # shared recordings list/read/upload/delete routes
│   │   │   ├── audio/               # browser owner, countIn.ts scheduler, pianoSamples.ts loader and Audio check page
│   │   │   ├── about/
│   │   │   ├── cv/                  # Vision key highlights and falling-note drawing
│   │   │   ├── cv-verification/     # local file entry for sheet and paced latency runners
│   │   │   ├── documentation/
│   │   │   ├── midi/                # MIDI recorder, export and playback timeline
│   │   │   ├── play/[id]/           # share link; opens the song, or "Song not found", in the shared songs dialog
│   │   │   ├── share/               # share API client and store, mock fixtures, save and songs dialogs, piano roll
│   │   │   ├── tutorial/            # tutorial walkthrough over Home: flows, speech, card placement; /tutorial redirect
│   │   │   ├── PipelineDiagnostics.tsx # opt-in metrics and report export
│   │   │   ├── CameraContext.tsx
│   │   │   ├── CameraStatusOverlay.tsx
│   │   │   ├── CVOverlayCoordinator.tsx # Vision snapshot/session coordinator
│   │   │   ├── globals.css          # --color-* theme tokens
│   │   │   ├── KeyboardSettings.tsx # Home Keyboard popover: octaves, paper count, saved profiles
│   │   │   ├── layout.tsx
│   │   │   ├── lighting.ts          # mean-luminance brightness guidance
│   │   │   ├── page.tsx
│   │   │   ├── SideNav.tsx          # shared responsive nav tabs
│   │   │   ├── useKeyboardLayout.ts # shared layout subscription
│   │   │   └── useLighting.ts       # Home too bright / too dark alert
│   │   ├── cv/                      # Vision workers and shared geometry
│   │   │   ├── calibration.ts       # camera signature and marker-corner geometry checks
│   │   │   ├── keyboardLayout.ts    # octave/start/paper dimensions and validation
│   │   │   ├── visionCameraPipeline.ts # bounded fresh-camera scheduler
│   │   │   ├── visionFingerSpeed.ts # projected approach from camera frames
│   │   │   ├── strikeApproach.ts    # timestamped downstroke average
│   │   │   ├── landmarkMotionPipeline.ts # optional worker with bounded frame transport
│   │   │   ├── landmarkStrikeVelocity.ts # palm-relative motion matched to confirmed targets
│   │   │   ├── visionReplay.ts      # ordered offline production-worker client
│   │   │   └── videoEvaluation.ts   # version 2 sidecar validation and scoring
│   │   ├── events/                  # shared schema, clocks, session, chromatic snapshot producer and audio adapter
│   │   ├── lib/                     # shared utilities (versioned storage, recordings API schema)
│   │   │   ├── calibrationProfiles.ts # named keyboard profiles
│   │   │   └── keyboardSettings.ts  # persisted layout and synchronous invalidation
│   │   │   ├── blockedNameWords.json # CMU blocked words for shared names (#280)
│   │   │   ├── keyboardSettings.ts  # persisted layout and synchronous invalidation
│   │   │   └── nameFilter.ts        # whole-word blocked-name matching
│   │   ├── server/                  # server-only Supabase access and recordings handlers
│   │   └── shims/                   # type-only MIDI declaration bridge
│   ├── package.json
│   ├── package-lock.json
│   ├── vitest.config.mts            # discovers tests/frontend/
│   ├── tsconfig.json
│   ├── next.config.ts
│   └── README.md
├── supabase/
│   ├── config.toml                  # Supabase CLI project config
│   └── migrations/                  # SQL migrations (recordings table)
├── tests/
│   ├── README.md                    # commands, known defects, RCA log
│   ├── verification_test_inventory.md
│   ├── cv/                        # standalone native pipeline and camera CLI tests
│   ├── audio/
│   │   ├── test_audio.cpp
│   │   └── test_audio_events.cpp
│   ├── automation/
│   │   ├── rca.test.cjs             # RCA parser, validation, publication tests
│   │   ├── sbom.test.cjs            # SBOM validation regressions
│   │   └── validate-sbom.cjs        # CycloneDX structural smoke check
│   ├── database/                   # disposable PostgreSQL migration regressions
│   ├── frontend/
│   │   ├── fixtures/cv-verification/ # sheet images, accuracy/latency videos and compact label examples
│   │   ├── cvVerification.ts        # compact importer, sheet assertions and reporting math
│   │   ├── cvVerificationHarness.ts # browser-safe production-worker/audio verification helper
│   │   ├── cvVerification.test.ts   # input, scoring, geometry, clocks and actual processor regressions
│   │   ├── runCvVerification.mjs    # automatic three-suite production browser runner
│   │   ├── cvVerification.smoke.mjs # synthetic browser fixture/measurement integration check
│   │   ├── performanceMetrics.test.ts # bounded aggregation, clocks and resource counts
│   │   ├── performanceResources.test.tsx # camera provider lifecycle accounting
│   │   ├── performanceMetrics.browser.mjs # profiles and paired overhead
│   │   ├── browserAudio.test.ts      # production DSP offline rendering
│   │   ├── browserAudioLifecycle.test.ts # browser owner mocks
│   │   ├── browserAudio.browser.mjs  # production browser graph check
│   │   ├── coldReadiness.browser.mjs # cold production page, Vision and first audio signal
│   │   ├── sampledPiano.test.ts      # sample preparation, PCM, renderer, hashes and loader
│   │   ├── pianoTimbre.test.ts       # piano modal envelopes/filter/spectra/lifecycle
│   │   ├── pianoProfile.browser.mjs  # paired synchronous browser DSP benchmark
│   │   ├── deployment.browser.mjs    # production assets, camera recovery, offline playing
│   │   ├── runCvVideo.mjs             # builds app and runs a labeled CV replay
│   │   ├── homePage.test.ts
│   │   ├── walkthrough.test.tsx      # tutorial flows, navigation and card placement
│   │   ├── supabaseHealth.test.ts    # /api/health database check
│   │   ├── recordingsApi.test.ts     # recordings routes and client, mocked database
│   │   ├── nameFilter.test.ts        # blocked-name matching, schema and upload route
│   │   ├── shareNameFeedback.test.tsx # blocked-name messages in the share forms
│   │   ├── sharedSongLink.test.tsx   # /play/<id> redirect, playback, MIDI and missing song
│   │   ├── pianoIntegration.test.ts # deterministic note-to-audio/MIDI/feedback
│   │   ├── fingerVelocity.test.ts   # motion estimator, lifecycle and DSP response
│   │   ├── recovery.browser.mjs       # production recovery keyboard/status/responsive checks
│   │   ├── liveSession.test.ts       # readiness transitions and stale-input safety
│   │   ├── noteEvents.test.ts        # shared events, lifecycle, clocks and MessagePort
│   │   ├── playbackTimeline.test.ts # recording playback clock and lifecycle
│   │   ├── playbackTiming.browser.mjs # worklet delivery under stalls and interruptions
│   │   ├── playbackTimingProbe.mjs # test-only worklet frame and silence probe
│   │   ├── midiExport.browser.mjs  # production Export UI and downloaded MIDI bytes
│   │   ├── cameraLayout.browser.mjs # home camera feed 16:9 across viewports
│   │   ├── keyboardLayout.test.ts   # physical layout proportions and MIDI bounds
│   │   ├── visionFingerSpeed.test.ts # projected-motion comparison and fallback
│   │   ├── landmarkStrikeVelocity.test.ts # landmark matching, timing and brief taps
│   │   ├── keyBoundary.test.ts      # projected key interior and gray-band geometry
│   │   ├── keyboardLayout.browser.mjs # production layout/override/persistence controls
│   │   ├── uiNavigation.selenium.mjs # Selenium control visibility, tab position, keyboard clearance, tutorial highlights, docs nav and /calibration redirect
│   │   ├── accessibility.selenium.mjs # Selenium axe-core contrast, viewport and 200% zoom checks
│   │   ├── midiUtils.test.ts
│   │   ├── storage.test.ts           # versioned localStorage module
│   │   ├── calibrationProfiles.test.ts # profile storage and legacy flag absence
│   │   └── check-contrast.mjs
│   ├── python/
│   │   ├── test_piano_sheets.py    # rendered PDF/ArUco/assembly checks
│   │   ├── piano_sheet_requirements.txt # optional PDF verification tools
│   │   ├── latency_estimate.py      # software latency estimator
│   │   ├── latency_estimate.example.json # metadata and explicit allowances
│   │   ├── test_latency_estimate.py # synthetic estimator regression cases
│   │   ├── latency_profile.fixture.json # synthetic diagnostics export
│   │   ├── latency_simulation.fixture.json # modeled software durations
│   │   ├── latency_simulation.report.json # versioned scenario result
│   │   └── test_dummy.py
│   └── manual/                     # manual test template and completed reports
├── .clang-format
├── .gitignore
├── .syft.yaml                       # excludes previous SBOM output from scans
├── .infisical.json                  # Infisical project ID (no secrets)
├── AGENTS.md                        # contributor and coding agent instructions
├── CLAUDE.md                        # points to AGENTS.md
├── LICENSE
├── README.md
├── requirements.txt
└── ruff.toml
```
### Project Structure

References discussing horizontal / layered file structure: 
1. https://www.esveo.com/en/blog/wv/
2. https://labs.madisoft.it/folder-structure-for-big-projects-package-by-type-layer-or-feature/

MakeShift follows an approach similar to a horizontal/layered file structure with a subsystem-based organization. The main folders correspond to the project's major subsystems, including frontend, CV, MIDI, audio, and testing. This allows the different technical subsystems to be easily separated, with each subsystem containing the code relevant to its specific functionality.

Each subsystem should remain as independent as reasonably possible and expose a clearly defined interface for interacting with other subsystems. This separation allows team members to work on individual subsystems without unnecessarily affecting other parts of the project, while providing clear boundaries for communication between components.

## Branching Model

We use a fork-and-pull-request workflow:

- Each developer creates and works from their own fork of the repository.
- Feature or fix branches are created in the developer fork (for example: `feature/audio-sync`).
- Pull requests are opened from fork branches into the upstream repository `main` branch.
- All feature updates are merged through pull requests (no direct pushes to `main`).
- Feature branches are automatically deleted after their pull request is merged.

## Code Development and Review Policy

### Pull Request Requirements

- Every code change must be submitted through a pull request.
- Every feature update must be merged through the PR process.
- PRs must target the upstream `main` branch from a branch in a personal fork.
- PR descriptions should clearly explain:
  - what changed
  - why it changed
  - how it was tested

### CI and Quality Gates

- CI must pass before a PR can be merged.
- CI checks include:
  - tests passing
  - code quality/lint/cleanliness checks passing
- PRs with failing CI checks are not eligible for merge.

### PR dependency review (#197)

`Dependency Review` (`.github/workflows/dependency-review.yml`) runs on PRs
targeting `main` when `frontend/package.json`, `frontend/package-lock.json`,
or the workflow itself changes. GitHub's action compares the base/head
dependency graphs and fails for introduced known **high or critical**
vulnerabilities in runtime, development and unknown scopes, explicitly configured
with `fail-on-scopes: runtime, development, unknown`. Both direct and transitive
changes can be reported. The path
filter chooses which PRs run; it does not filter individual graph entries, so
other manifests changed in the same PR may also contribute findings.

The official action is pinned to v5.0.0's commit. It has only `contents: read`,
does not check out the repository or install project packages, and posts no PR
comments. Findings appear in the check logs/summary. License policy is disabled
for this vulnerability-only check. No advisory exceptions are configured. A
future exception must be reviewed in a PR identifying the advisory, affected
package/version, exposure rationale and follow-up/review date.

This is a changed-dependency check, not an audit of every existing dependency.
It does not reliably detect previously unknown malicious releases. The committed lockfile records the remaining dependencies; #297 removes the
MediaPipe and OpenCV.js frontend packages. Alerts and human review
complement this check as described below.

A failed check means do not merge under the team's CI policy. Branch
protection is not changed here. Because this workflow is path-filtered, do not
make it an unconditional required status check without first arranging a
status for PRs outside those paths. Dependency graph/review access must work
in the repository; an API permission/configuration error is not evidence of
a vulnerable package. Dependency-review API access succeeded in
[PR #269's clean run](https://github.com/Kakrl/MakeShift/actions/runs/42398149038/job/128479890167).

#### Reviewing dependency updates

For hand-tracking and other camera-access dependency updates:

1. Review package versions and transitive changes in the lockfile.
2. Read release notes and inspect source changes, particularly changes involving
   camera data or network requests.
3. Check for new or modified installation scripts.
4. Test the updated application and inspect browser network requests for
   unexpected destinations.
5. Review CI findings and document any approved exceptions.
6. Record review findings in the PR before approving it.

Camera-access dependency updates must receive human review and must not be
automatically merged.

#### Vulnerability alert ownership

On 2026-11-07, Harry reported administrator confirmation that Dependabot alerts
are enabled and malware alerts were also enabled. This records the reported
configuration; it is not an independent settings/API verification. Workflow
execution evidence is recorded separately below.

Harry Deng is responsible for reviewing dependency security alerts, assessing
their relevance to MakeShift, and tracking necessary updates or mitigations.
Francis Ozua reviews CV-specific changes when needed. Track actionable findings
in an issue identifying the affected package/version, exposure, mitigation and
owner. These alerts do not guarantee detection of unknown malicious releases.

#### Workflow verification

On 2026-11-07, PR #269's clean comparison passed at revision
`b103a9f2329e43292631597e711a21778a7746f3`
([job log](https://github.com/Kakrl/MakeShift/actions/runs/42398149038/job/128479890167)).
The initially skipped rejection test was completed on 2026-12-05. Disposable
[PR #332](https://github.com/Kakrl/MakeShift/pull/332) added development dependency
lodash@4.17.20; the [Dependency Review job](https://github.com/Kakrl/MakeShift/actions/runs/47610279112/job/145958129882)
failed specifically on its High-severity advisories. The draft was closed
without merging and its remote fixture branch deleted. See the
[DEP-01 execution report](../tests/manual/2026-12-05_DEP-01.md) for revisions,
advisories, the clean comparison and limits. The procedure below is retained
for future reruns.

Verification before claiming the gate works:

1. Run `actionlint .github/workflows/dependency-review.yml`.
2. Run the workflow on a controlled PR with no newly introduced vulnerable
   dependencies; retain the successful Actions job URL and compared revisions.
3. On a disposable verification branch, introduce an advisory-confirmed
   high/critical dependency version in a manifest/lockfile change. Do not run
   its code or merge that branch. Retain the failing job URL, dependency/version,
   advisory ID and evidence that vulnerability findings caused the failure.
4. Close the disposable PR and remove its test change. Record both job URLs
   in DEP-01 in the inventory. A permissions error, static lint pass or scanner
   documentation alone does not satisfy this rejection test.

### Version Traceability

The MakeShift product version is the `version` field in
[`frontend/package.json`](../frontend/package.json). Keep the root package
entries in `frontend/package-lock.json` in sync. About reads the manifest
at build time and displays the running app's version.

Use `MAJOR.MINOR.PATCH` for stable releases. Increment major for breaking
changes, minor for compatible features, and patch for compatible fixes.
Each published release uses a `v` prefix, so product version `0.7.2` uses
tag `v0.7.2`. Change the version through a reviewed PR before publishing.
Leave existing release tags at their original commits.

[`release.yml`](../.github/workflows/release.yml) packages the application
on relevant PRs. After the version PR merges and Frontend CI passes on
`main`, select **Actions → Package and publish MakeShift → Run workflow**
with branch `main`. The workflow checks the manifest and lockfile, starts the
extracted package and checks its About page and Vision asset. It retains a
version-and-commit-named Actions artifact and publishes the same archive on a
GitHub Release. The tag points to the verified build commit. Take the
version, tag and commit from the archive's `build-info.json` when checking
release evidence. See [setup and access instructions](deployment.md#run-a-published-build).

The repository-wide Turbopack root emits the standalone app under `frontend/`.
Packaging retains that layout and its traced dependencies, copies public and
static assets beside the generated frontend server, and adds a root `server.js`
launcher. The extracted-archive smoke check uses that root launcher.

### Software Bill of Materials (SBOM)

`Generate SBOM` (`.github/workflows/sbom.yml`, issue #229) runs on PRs targeting
`main`, pushes to `main`, and manual dispatch. It uses Syft **v1.55.0** through
Anchore's SBOM action **v0.24.3**; checkout, generation and upload actions are
pinned to commit SHAs. The token has only `contents: read`, and checkout does
not persist credentials. No dependency installation or application build is
needed for this source inventory.

Download `sbom-<full-commit-sha>` from the run's **Artifacts** section within
30 days. It contains `SBOM.cdx.json` (CycloneDX JSON) and `commit.txt` (the
scanned revision). PR runs scan GitHub's test merge commit, so their SHA differs
from the PR head; main pushes scan the pushed commit. Output lives in the runner
temporary directory and is uploaded only after a structural check confirms the
format, specification version and nonempty named components. This check does
not perform full CycloneDX schema validation. Generation, validation and upload
errors fail the job. The workflow never commits generated files to `main`.

The checked-in snapshot is [`docs/SBOM.json`](SBOM.json), with its scanned
revision in [`docs/SBOM.commit.txt`](SBOM.commit.txt). `.syft.yaml` excludes both
generated files from subsequent scans. CI continues publishing fresh artifacts;
to refresh the repository copy, download a successful run's artifact, copy
`SBOM.cdx.json` to `docs/SBOM.json` and `commit.txt` to `docs/SBOM.commit.txt`,
then submit those files through a reviewed PR. Automatic repository writes are
not configured.

Syft scans the checked-out repository, including `frontend/package-lock.json`
and Python requirements files (including development/test tools). This is a
source dependency inventory, not a complete inventory of a deployed Vercel
runtime or compiled native binary. CMake `FetchContent` declarations for
PortAudio and GoogleTest, system libraries and downloaded runtime/model/audio
assets are not guaranteed to appear; inspect those separately. Dependencies
with no discoverable manifest or package metadata can be absent. No vulnerability
scan or license-policy gate is included.

To regenerate, use **Actions > Generate SBOM > Run workflow**, selecting the
desired branch. For local inspection with Syft v1.55.0 and Node 22 or newer,
scan a clean checkout and write outside it so local `node_modules`, build outputs
and old SBOMs do not affect the inventory:

```sh
syft scan dir:. --config .syft.yaml -o cyclonedx-json=/tmp/MakeShift-SBOM.cdx.json
node tests/automation/validate-sbom.cjs /tmp/MakeShift-SBOM.cdx.json
node --test tests/automation/sbom.test.cjs
actionlint .github/workflows/sbom.yml
```

Use an equivalent temporary path on Windows. When upgrading, update the Syft
version and action SHA/version comments together, then inspect a new CI artifact.
The implementation PR must link the actual successful run and artifact inspection;
local success alone does not establish Actions publication.

### Preview Deployments

Add the `preview-link` label to a PR to deploy it to Vercel. The
`Vercel preview` workflow comments the link on the PR (updating the same
comment on later runs), then removes the label. Previews are public.

- **Review first.** The workflow runs with the base branch's copy of the
  workflow and a Vercel token, and the preview builds with the Preview
  environment, whose server-side secrets include the Supabase secret key.
  Label a fork PR only after reading its diff, especially changes to
  `vercel.json`, `next.config.ts`, `package.json` or server routes.
- **Redeploy** by re-adding the label after reviewing new commits; pushes
  alone do not redeploy.
- The runner never installs or runs PR code. It uploads the PR source and
  Vercel builds it remotely.
- **Setup:** the repository owner adds a `VERCEL_TOKEN` Actions secret
  (Settings > Secrets and variables > Actions) holding a Vercel access token
  for the `make-shift` project owner. Without it, the workflow fails and
  comments a link to the run. The org and project IDs are not secret and
  live in `preview.yml`.

### Running Python Checks Locally

From the repository root, install the dependencies and run the same Python
checks as CI:

```sh
python -m pip install -r requirements.txt
python -m ruff check backend/src tests
python -m mypy backend/src --check-untyped-defs
python -m pytest --cov=backend --cov-report=term-missing
```

Ruff checks Python style, common errors, and import sorting in one command.
The rules and 79-character line limit are configured in `ruff.toml`. To apply
available fixes locally, run `python -m ruff check --fix backend/src tests`
and review the changes before committing. CI checks files without changing them.

### Testing and Defect Documentation

- A PR that adds or changes a test updates its row in
  `tests/verification_test_inventory.md`. Put test implementations, fixtures,
  and helpers in the matching `tests/audio/`, `tests/frontend/`,
  `tests/python/`, or `tests/automation/` directory. Keep runner configuration
  with its owning package/build system. Commands are in [the testing guide](../tests/README.md#running-the-tests).
- Defects are filed with the defect report issue template. Severity decides
  how much documentation is needed (see `tests/README.md`).
- High severity fixes and the assignment example (regardless of severity)
  require an RCA. Mark the assignment example in the defect issue form;
  use the `rca-required` issue label for older issues or team-requested RCAs.
- The author writes a separate RCA block for each target bug issue in the
  fix PR description and includes `Closes #N` for each target. Complete the
  corresponding RCA log row in `tests/README.md` in that PR. Open the PR as
  a draft to obtain its URL before filling the Fix PR cell if necessary.
- The `RCA requirements` check validates eligibility, seven required fields,
  an evidence link, and a complete log row. Reviewers still verify the actual
  root cause, test results, regression coverage, and any PR description edits
  before merge. Automation checks structure, not the truth of the analysis.
- After merge, `Publish RCA` posts the description captured by the merge
  event to the selected issue. Authors do not need to copy comments manually.
  See `tests/README.md` for the exact template and failed-run recovery.
- Run `node --test tests/automation/rca.test.cjs` on Node 22 when changing RCA automation.
  The `RCA automation tests` workflow runs on every PR and main push.

### Review and Approval Rules

- At least one reviewer approval is required before merge.
- The required approval must be completed on the PR before it is merged into `main`.
- The merge to `main` happens only after:
  - CI passes
  - minimum reviewer approval threshold is met

## Naming Conventions

### Branch Names

Branches live in a personal fork and follow `type/short-description`:

- `type` is one of `feature`, `fix`, `docs`, `test`, `refactor`, or `chore`.
- `short-description` is lowercase and hyphen-separated, a few words at most.

Examples:

- `feature/midi-note-on`
- `fix/calibration-restart-button`
- `docs/sprint-cadence`
- `test/midi-unit-tests`

If a branch maps to a single issue, including the issue number is encouraged:
`feature/41-midi-note-on`.

### Pull Request Titles

PR titles use the same shape, `type: short summary`:

- a lowercase `type` prefix matching the branch type
- a short, imperative summary of what the PR does

Examples:

- `feature: generate MIDI note-on events`
- `fix: calibration restart button not resetting state`
- `docs: sprint close-out and project view refresh process`

## Linking Issues to Pull Requests

Every PR should trace back to an issue on the project board.

- Put a GitHub closing keyword and the issue number in the **PR description**
  (not just the title), so the issue is linked and closed automatically when the
  PR merges into `main`: `Closes #41`.
- Use one keyword per issue if a PR finishes more than one:
  `Closes #41`, `Closes #42`.
- If a PR relates to an issue but does not finish it, reference it without a
  closing keyword so the issue stays open: `Part of #46`.
- Auto-closing still respects our review rules: the issue closes when the PR
  merges, which only happens after CI passes and a reviewer approves.
- Anything that cannot be linked to an existing issue needs an issue opened for
  it first, so the sprint views stay accurate.

Example PR description:

```text
**What changed**

added note-on event generation for the MIDI subsystem.

**Why**

first half of the note event pipeline. Closes #41, part of #46.

**How it was tested**

added unit tests under tests/, passing locally and in CI.
```

## Sprint Cadence and Project Board Upkeep

We work in 2-week sprints. Sprints start and end on **Wednesday**, since that is
when the whole team is scheduled to meet.

### Closing Out a 2-Week Chunk of Work

At the end of every sprint (each sprint-boundary Wednesday) we hold a combined
review and planning meeting:

- **Review.** As a team we walk through everything that was done over the past
  two weeks: merged PRs, work still in flight, and anything that got blocked.
- **Closing issues.** Issues are closed during this meeting by explicit team
  agreement. An issue is only closed once the team agrees its acceptance
  criteria are met and the corresponding PR has been merged into `main`
  (which already requires passing CI and at least one reviewer approval).
  Anything that is not agreed to be done stays open and is carried into the
  next sprint.
- **Planning.** In the same meeting we scope the next two weeks: we write or
  refine the issues for the upcoming sprint and assign owners, so that each
  team member leaves the meeting knowing what they are responsible for.

### Refreshing Our Views

Both project views are refreshed at the sprint boundary, in the same Wednesday
meeting, so they always reflect current state:

- **Roadmap.** Updated at the end of each 2-week cycle. We adjust dates and
  status for items completed during the sprint, and re-time any items that
  slipped, so the roadmap matches actual progress rather than the original plan.
- **Next 2 Weeks.** Refreshed at the start of each 2-week cycle. Completed
  issues drop off as they are closed during review, carried-over issues stay,
  and the newly scoped issues from planning are added in. The view should only
  ever contain work that is in scope for the current sprint.

Metronome implementation: `frontend/src/app/audio/metronome.ts` owns the click graph and lifecycle.
`frontend/public/audio/metronome-worklet.js` renders the shared audio-thread
count-in/accompaniment clock and clicks. Its controller tests are in
`tests/frontend/metronome.test.ts`; the manually invoked real-Web-Audio
harness is `tests/frontend/metronome.browser.mjs`.
`tests/frontend/metronomeHarness.ts` loads the actual processor in a VM;
`tests/frontend/simulatedMetronome.ts` supplies its simulated audio transport
to the real controller. Home integration stays in
`tests/frontend/recordingControls.test.tsx`.

### Pedal implementation files (#176)

Playing UI: frontend/src/app/PedalControls.tsx. Synchronous source owner and
binding validation: frontend/src/events/pedals.ts. Existing BrowserAudio/worklet
and synth carry controls. Tests: tests/frontend/pedals.test.ts,
pedalControls.test.tsx and the expanded browserAudioLifecycle.test.ts. No new
subsystem directory is introduced.

Issue #205 adds `tests/frontend/countInGate.browser.mjs`, a manually invoked
real-worklet silence and metronome verification runner. Its scope and execution
evidence are recorded under CI-03 in the verification inventory.

Issue #222 adds `frontend/src/app/midi/recordedPedals.ts` (versioned control
validation, copies and ordered boundaries), `tests/frontend/recordedPedals.test.ts`,
`supabase/migrations/20261113000000_recording_pedals.sql` and the prepared
`tests/manual/2026-11-02_PR-05.md` procedure. No subsystem boundary changes.

`tests/frontend/recordedPedals.browser.mjs` is the manually invoked real-worklet
pedal playback regression (PR-06); run instructions and evidence are in tests/README.md.
