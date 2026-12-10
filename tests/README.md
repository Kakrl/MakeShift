# MakeShift Testing

## Velocity switch and single Octaves control

The Home integration test switches Velocity off during a held note, then
checks new measured and unmeasured strikes at 100% in audio and the recorder.
Turning Velocity back on restores the measured value and the 42% fallback on
new strikes. All 1,058 Vitest tests passed, along with lint, TypeScript, 42
contrast checks and the production build.

Chrome 158.0.8127.108 passed `test:keyboard-layout-browser` on the production
build with a fake camera. It loaded legacy preferences and a profile with
mismatched paper counts, then verified one to three octaves, persistence and
Lowest C bounds. All ten frontend browser suites listed in `AGENTS.md` passed
using local Chrome, including Selenium navigation and accessibility checks.

The merge against upstream `a1d14c3` keeps the Keyboard Velocity switch and
its default-off preference. All 1,063 Vitest tests passed after the merge with
`npx vitest run --maxWorkers=2`. Lint, TypeScript, 42 token contrast checks and
the production build also passed. The Chrome keyboard-layout check passed
including Velocity persistence across a reload, and Selenium UI navigation
passed with the upstream lighting tutorial step.

## Strike diagnostics removal (PR #349)

The camera panel no longer offers the Strike diagnostics control or readout.
The page test verifies their absence after scan and confirms that accepted
onset velocity still reaches audio and MIDI. Estimator and producer tests
continue to cover prediction, the velocity floor, and rapid-repeat reuse.
A production Chrome replay confirmed the control and readout were absent
after scan and during play, with all 32 onsets reaching the AudioWorklet.

## Additional piano gain (PR #349)

The sampler doubles digital amplitude relative to the preceding #346 build
at the same master setting below output protection, while keeping the
quadratic velocity curve. Loud A4 is four times its pre-#346 reference.
The volume browser test compares full-strength A4 before and after the
production compressor and checks maximum-volume pedal chord peaks.
Chromium measured 2× RMS before and after the production compressor at the
default slider setting. All 129 maximum-volume sustained chord cases stayed
below full scale, with a maximum peak of 0.89012. These are digital results.

## Downward-only camera velocity (PR #349)

Synthetic landmarks verify that sideways movement, depth changes, whole-hand
translation and lifts do not contribute to velocity. A fast descent followed
by a lift and a slow descent produces the same velocity as that slow descent
alone. Tests include cumulative subpixel lifts, jitter without net progress,
uneven frame timing, shadow contact delays and prediction across a missing
frame. Worker integration uses signed camera-pixel motion.

A production Chrome replay produced 32 notes. Six used MediaPipe, with
measured velocities spanning 15% to 71%, and 26 used the 42% default.
The clip provides no independent physical strike-speed reference.

## MediaPipe gap prediction and 15% floor (PR #349)

Landmark tests verify projection across a missing frame, unchanged speed
for the projected contact, and rejection after an older gap, a direction
change, an ambiguous match, or a lost hand. Camera dispatch tests verify
the 15% minimum and that the predicted source remains linked to the
original velocity during a repeat run. The sampled piano checks Soft A4 at
2.25% of peak digital amplitude.

A standalone production Chrome replay of `one_octave_1.mov` emitted 32
notes, with a minimum of 15%, eight observed MediaPipe estimates and 24
defaults. This clip did not produce a predicted strike. Synthetic
landmarks exercise prediction and the page integration checks its label.

## Rapid same-key strikes (PR #349)

The camera's softest measured velocity is 12%, and the firm calibration
still maps to 90%. Producer integration checks that quick repeats reuse
the first hit's velocity in audio, MIDI and diagnostics. The cases cover
measured and default first hits, interleaved keys, the 250 ms boundary,
fresh velocity after a pause, and reset on a new session or scan.
A production Chrome replay injected three follow-up B3 contacts roughly
35–42 ms apart. The AudioWorklet received 42% for all four onsets, and the
diagnostics labeled the follow-ups as repeats.

## MediaPipe-only velocity (PR #349)

Synthetic hand landmarks that previously yielded 20% and 47% now yield
5% and 90%. The sampler sweep verifies distinct intermediate levels and
preserves maximum velocity. Mocked workers verify that a shadow-confirmed
note without a usable MediaPipe estimate dispatches without waiting,
even when the Vision worker observed fingertip motion. The note producer
uses the fixed 42% default for those onsets.

A production Chrome replay of `one_octave_1.mov` showed eight MediaPipe
strikes and 24 defaults, with every default reporting 42%. The last
visible velocity matched the AudioWorklet onset. The clip has no labeled
physical strike speeds.

## Live strike diagnostics (PR #349)

Vitest covers source attribution, completed worker jobs, and reporting
the velocity dispatched for accepted strikes. A production Chrome replay
of `one_octave_1.mov` verified the opt-in readout, the displayed
percentage against the latest AudioWorklet note-on, and the camera and
worker rates. The 32 strikes used MediaPipe 10 times, Vision 10 times,
and the default 12 times. A second replay at a 390px viewport verified
the final display fit and measured eight MediaPipe strikes, eleven Vision
strikes and thirteen defaults. After startup both runs presented about
30 camera FPS, with 43–58 Vision jobs and 16–21 MediaPipe jobs per
second. Vision can process a camera image more than once. These rates
describe the recorded-video test, not a hardware speed or latency result.

## Gradual strike dynamics (PR #349)

A simulated camera-speed sweep renders 61 distinct intermediate levels
between the soft floor and full strength. The browser worklet check covers
Soft A4 at 4% of full-strength digital amplitude, four increasing
intermediate levels, and Loud A4 at twice its pre-#346 amplitude.

A production Chrome replay of `one_octave_1.mov` emitted 32 note-ons.
One reached the soft floor, none reached the maximum, and eleven rounded
to the fallback velocity of 0.42. The clip has no labeled strike speeds.
Live playing consistency and physical loudness remain pending.

## MediaPipe-first pixel velocity (PR #349)

A usable MediaPipe estimate now takes precedence over projected Vision
motion. Both paths use a 250 ms history and map 1, 10.5 and 20 camera
pixels per 25 ms to velocities 0.30, 0.50 and 1.00. Tests cover these
anchors, conflicts between the sources, late or unusable data, camera
movement compensation, and the 250 ms cutoff.

All 1,065 Vitest cases, lint, TypeScript, contrast and the production
build passed. An instrumented Chrome replay of `one_octave_1.mov`
observed MediaPipe supplying velocity for 8 of 32 note-ons. The other
24 used Vision or the default value. This checks source selection on
recorded input. Speed calibration and live-camera consistency remain
pending.

## Palm-relative distal joint velocity (PR #349)

The same synthetic downstroke produces the same velocity with a tilted or
translated palm. An isolated jump at the adjacent joint or fingertip leaves
the estimate soft, and missing 3D points or edge-on palms use Vision motion.
All 1,060 Vitest cases passed along with lint, TypeScript, contrast, the
production build, Chromium deployment, keyboard layout and worklet audio.

The production Home camera path replayed `one_octave_1.mov` in Chrome
159.0.8154.58. The worker returned complete, finite 3D landmarks for all 257
detected hand observations, and the live audio path emitted 32 note-ons.
The clip has no labeled physical strike speeds. Webcam repeatability and
physical speed calibration remain pending.

## One-second strike history (PR #349)

The shared downstroke history increased from 240 ms to one second. A
projected-motion regression includes the slower first half of an 800 ms
descent. A landmark regression excludes the first 200 ms of a 1.2 second
descent at the one-second boundary. All 1,055 Vitest tests, lint, TypeScript,
contrast and the production build passed. Live-camera repeatability remains
pending.

## Contact timing and strike response (PR #349)

On the same synthetic downstroke, counting one extra stationary camera frame
after motion ended previously changed the landmark estimate from 1.00 to
0.658 (about 43% of the former digital amplitude). The new tests give equal
velocity at the end of the descent and after one or two settled frames.
Both estimators map their medium reference speed to velocity 0.50 and reach
full strength at lower proxy speeds. The mocked camera test covers bounded
landmark corrections in both directions with measured motion.

Lint, TypeScript, 1,053 Vitest tests, contrast and the production build
passed. These are software checks of matched trajectories and provisional
speed anchors. Live-camera repeatability and physical speed calibration
remain pending.

## Raised-finger downstroke average (PR #349)

The estimator uses a 240 ms history and averages net displacement from the
most recent raised position to the last sample available at contact. Tests
cover lifting, holding high, slow and fast descents, a missing start frame,
and equivalent motion sampled at uneven intervals. The live path still
dispatches the note on the shadow-confirmed frame. All 1,048 Vitest cases
passed along with lint, TypeScript, contrast, production build, Chromium
deployment, worklet audio, layout, MIDI, local library, meter and recovery.

A normal-speed Chrome replay of `one_octave_1.mov` produced 30 note-ons.
The recording has no strike-speed labels. This verifies browser playback
through the averaging path. Live repeatability, physical velocity ordering
and acoustic latency remain pending.

## Camera strike consistency (PR #349 follow-up)

The revised estimator uses Vision motion toward the confirmed contact as the
onset baseline. A fresh landmark match can add a bounded amount based on
approach motion. A late result cannot raise the following note. Regressions
cover fast strikes with ready, late, failed and invalidated landmark results,
bounded changes on the same projected moderate strike, depth retreat and
reversing projected motion. Lint, TypeScript, 1,044 Vitest cases, contrast and
the production build passed. Chromium deployment, real worklet audio,
keyboard layout, MIDI, local library, meter and recovery checks passed.

Chrome 159.0.8154.58 replayed `one_octave_1.mov` at normal speed into the
production Home camera input. The previous build sent 29 of 31 note-ons at
velocity 0.30 and two at 1.00. The revised build sent 3 of 31 at 0.30, 12 at
approximately 0.42, 5 at 1.00 and 11 at other velocities. The video has
contact labels but no strike-speed labels. The replay shows less
concentration at minimum velocity and does not establish physical speed
ordering, live repeatability or acoustic latency.

## MediaPipe strike velocity (issue #346)

A clean npm install, lint, TypeScript, all 1,037 Vitest cases, contrast and
the production build passed. Chromium deployment, audio, keyboard layout,
MIDI, local library, meter and recovery checks passed. Chrome Selenium
navigation and accessibility checks passed.

Windows, Node 22, Chromium 151.0.7922.34: the production deployment runner
loaded the local model and WASM and successfully processed a blank frame.
Chrome 159.0.8154.58 returned finite 21-point landmarks on eight sampled
frames of the tracked `one_octave_1.mov` replay. One frame returned duplicate
handedness labels, which the wrist-matching regression now covers.

Synthetic estimator cases cover a short fast tap vs. sustained slower
motion, delayed contact, slow fallback, stale or future results, two-hand
reordering, duplicate and ambiguous matches, and held-note behavior. Mocked
worker cases confirm that shadow-confirmed notes dispatch on the same frame
whether landmark results are available, late, failed or invalidated. Local/preview
`/?dev=1&velocity=vision` selects the comparison estimator. Physical speed
labels, live-webcam repeatability, and physical press-to-sound latency remain
pending.

## Softer strikes and camera velocity (issue #346 follow-up)

All 1,026 Vitest cases passed on Windows and Node 22. Synthetic fingertip
motion checks produced the same velocity under steady motion, a single fast
jump and a slow contact frame, with uneven frame timing and raw contact
flicker represented. The camera pipeline uses the current matched tip when
the confirmed press anchor differs. Audio and MIDI use a 0.30 fallback when
motion is unavailable. Lint, TypeScript, contrast and the production build
passed.

Chromium 151.0.7922.34 rendered Soft A4 at 0.0625× the RMS of Loud A4 at
48 kHz. Loud A4 retained 2.00× its pre-#346 amplitude and matched full
velocity. The 129 maximum-volume pedal chord renders peaked at 0.8855 or
lower after compression. Real-camera repeatability and physical listening
remain pending.

## Linear strike volume (issue #346)

On Windows with Node 22 and Chromium 151.0.7922.34, the browser audio check
rendered the production A4 sample bank at 48 kHz. At the same master level,
Loud A4 measured 2.00× the former RMS amplitude, matched full velocity, and
Soft A4 measured 0.25× the new Loud A4. The volume runner's 129 maximum-volume
pedal chord cases peaked at 0.8855 or lower after compression.

All 1,023 Vitest cases passed, including linear single-note amplitude across
velocity levels and camera saturation at velocity 1. Lint, TypeScript,
contrast and the production build passed. Physical listening and Actions
verification are pending.

## Automatic sheet setup on Home (issue #312)

The Calibration page and saved calibration are gone. Home's Scan keyboard
button is the only setup step: a complete live marker scan of the selected
layout readies the sheet through `LiveSession.observeSheet`. `/calibration`
permanently redirects to `/`. Octaves, paper count and saved keyboard profiles
moved to Home's Keyboard popover, and the too bright / too dark alert now shows
on Home. The Calibration tab, the "Calibrate first!" prompts and locks, and the
calibration intro are removed. The tutorial's Set up flow is print, position,
Scan the keyboard, then Turn on sound.

`calibrationWorkflow.test.tsx`, `sheetAlignment.test.tsx` and the homePage,
recordingControls, liveSession and walkthrough cases for saved calibration were
removed or rewritten. The inventory retires 1.1.2, 4.1.9, 6.2.3, 6.2.4,
CPROF-02, CPROF-03, CHELP-01 and REC-02, marks 3.2.3 and 3.4.4 as partly
retired, and rewrites 1.1.5 for the camera and marker-corner checks. No Vitest
case covers profile save, load, rename or delete in the Keyboard popover yet.

Local macOS run on 2026-12-08:

- Lint and TypeScript passed.
- Vitest: 1019 tests passed with `NODE_OPTIONS=--no-experimental-webstorage`.
- Not run locally: the production build and the Selenium and Playwright browser
  suites (`uiNavigation`, `accessibility`, `keyboardA11y`, `keyboardLayout`,
  `deployment`, `recovery`, `cameraLayout`, `visionLive`). CI runs most of them;
  Actions evidence is pending.

## Tutorial walkthrough and welcome screen (issues #310 and #311)

The tutorial page is now a walkthrough over Home (TOUR-01 to TOUR-03). Only the
print, scan and sound steps run their control; other steps preview theirs. Set up
waits at Scan the keyboard and Turn on sound until each is done. The #325 review
removed the separate Calibrate step. Since #312 there is no calibration page:
the scan step runs Home's Scan keyboard control directly. Dev mode (`?dev=1`)
skips the scan and sound waits. The full-page welcome screen has a
greeting, subhead, camera access note and two buttons (3.1.3). `/tutorial` redirects to `/?tutorial=1`.
A first visit starts in Set up; Back reaches the menu. Touch screens are told to
tap Next instead of pressing Enter. The highlight now moves on layout, resize and
scroll changes instead of on every animation frame.

Local macOS run on 2026-12-02, Node 25.9.0, with fake media:

- Lint, TypeScript, all contrast pairs and the production build passed.
- Vitest: 53 files / 1009 tests passed with
  `NODE_OPTIONS=--no-experimental-webstorage`. Without it, 14 tests in
  `pedalControls` and `volume` fail because Node 25 supplies its own
  `localStorage`.
- Selenium: 3.1.1, 3.1.2, 6.2.1 and TOUR-03 passed at every size.
- Chromium deployment, keyboard layout and audio checks passed; the database
  was unconfigured.
The About page (#313) now matches Home and Calibration: a centered title in the
dark stage, a release pill in its corner, and the open source note and GitHub
link under the side keys, which now include Print piano sheets. The Requirements
and Output cards are gone. Checked by eye in headless Chrome at 1440x900 and
500px wide.

- Re-run on 2026-12-04 after review changes: lint, TypeScript, contrast and
  build passed; Vitest 53 files / 1011 tests passed; Selenium 3.1.1, 3.1.2,
  6.2.1 and TOUR-03 passed at every size.

The first Actions run failed TOUR-03 at 1024x768
([run](https://github.com/Kakrl/MakeShift/actions/runs/47036380409)): the card
glided in from the top-left corner, so the click missed it. The glide now starts
after the first placement, and the test waits for the card to stop.

The voice reads only the two look-down steps. It is on by default and uses the browser's own speech. Tests mock it, so
real speech was not heard. On Home, A turns on piano audio when it is ready.

Screen readers, other browsers and real players were not
tested. 6.3.1 to 6.3.3 still need a manual review of the new record copy.

See [CV measurements](../docs/cv_measurements.md) for the latest latency,
accuracy, octave counts, pooled averages and links to raw results.

## CV verification (issue #320)

Inputs and copyable examples are in
[`frontend/fixtures/cv-verification/`](frontend/fixtures/cv-verification/README.md).
Put sheet PNG/JPG files in `sheet-discovery/images/` and expected outcomes in
`sheet-discovery/cases.json`. Put video files in `accuracy/videos/` and compact
key-interval JSON in `accuracy/labels/`. Optional separate latency inputs use
`latency/videos/` and `latency/labels/`; otherwise latency reuses accuracy clips.
See [the measurement contract](../docs/cv_verification.md).

From `frontend/`:

```sh
npm run test:cv-verification
npm run test:cv-verification -- --suite accuracy
npm run test:cv-verification -- --suite latency
```

The runner builds/starts/stops the app automatically when fixtures exist.
`MAKE_SHIFT_URL` reuses a production server; `CV_BROWSER_CHANNEL=chrome`
selects installed Chrome. Results go to
`frontend/test-results/cv-verification/`. Missing media produces an explicit
pending result, not a pass. `--require-fixtures` makes missing selected suites
fail. No physical latency tests are included; every software latency run
automatically collects source-frame offsets and AudioWorklet render timing.

Local execution on 2026-12-04, Apple M2 / macOS Darwin 22.6.0 arm64,
Node 24.2.0, Chrome 158.0.8127.108, base revision `96a01bf` with uncommitted
#320 changes:

- `cvVerification.test.ts`: 24 regressions passed, including explicit
  legacy-sidecar compatibility and the exact within-block first-output sample.
  Unit cases cover interval import, malformed labels, silence, FP/FN denominator,
  missed releases/stuck keys, sheet winding/degeneracy/fresh capture, clock
  conversion, and real processor leading-silence/mute/chord/reset receipts.
- `npx vitest run --maxWorkers=2`: 995/995 passed across 53 files. An initial unrestricted concurrent run
  had one Songs pagination timeout; its eight-case file passed in isolation and
  the complete bounded-worker run passed. No unrelated code was changed.
- `npm run lint`, `npx tsc --noEmit`, `npm run test:contrast`, production build:
  passed. Final automatic-run build also includes TypeScript checking.
- `MAKE_SHIFT_URL=http://127.0.0.1:3107 npm run test:cv-verification:smoke`:
  passed against a production server with the native fixture exporter. Three
  synthetic valid/blank/fresh sheet images passed; encoded accuracy replay
  matched one F4 press/release with zero extra/missed edges. Paced replay
  rendered one matched onset, no missing receipts, 16 processed frames and zero
  skips. At 44.1 kHz the one measured frame-to-worklet sample was 15.454 ms,
  with 2.902 ms mapping uncertainty and 0.677 ms end-anchor drift. These single
  synthetic observations verify plumbing, not representative performance.
  Artifacts: `frontend/test-results/cv-verification-smoke/` (ignored local files).
- Existing deployment, keyboard-layout, audio-browser and Selenium UI runners:
  passed using Chrome against the production server. Bundled Playwright Chromium
  was unavailable on this Mac; no Chromium result is claimed. Deployment database
  status was `unconfigured`; no hosted database evidence is claimed.
- Existing `npm run test:vision-browser`: passed on the final compatibility
  build, including calibration, production worker/audio, encoded v2 replay,
  explicit legacy-sidecar rejection and paired contact-region modes.
- Empty-input `npm run test:cv-verification`: all three suites reported
  `pending-fixtures`, zero evaluated reports and a null accuracy rate/pass.
- The automatic runner also passed all three synthetic suites with
  `--require-fixtures`, building the app, starting an ephemeral production
  server and shutting it down without `MAKE_SHIFT_URL`. Artifacts:
  `frontend/test-results/cv-verification-auto-smoke/` (ignored local files).

This initial synthetic record predates the recorded-input runs; see
[CV measurements](../docs/cv_measurements.md) for current evidence. Held-out
accuracy remains unverified. CI execution evidence is pending; the existing
Vitest discovery includes unit regressions, but none of the new browser runners
is invoked by CI. GitHub operations are managed by the user.

## Recorded CV pilot (2026-12-06)

Current results are maintained in [CV measurements](../docs/cv_measurements.md).
Four one-/two-octave clips completed accuracy and software latency on the
original build. With automatic reference refresh now allowed, three_octaves_1
at user-selected frame 5 completed both suites: 55% transition error and
39.96 ms mean software latency. three_octaves_2 still fails initial capture.
The five completed clips pool to 162/228 transition errors (71.05%) and
40.25 ms mean frame-to-AudioWorklet latency over 100 rendered onsets.
All completed latency runs had valid clocks and no missing receipts; no
measured sample reached 50 ms. These are software measurements, not physical
press-to-sound evidence. Independent source-frame and label review is pending.
The measurements doc links original outputs and failure logs without copying
artifacts into the test source directory. Lint, TypeScript, all 995 Vitest
cases, 42 contrast checks and the network-enabled production build passed.

## Recorded calibration pilot (2026-12-06)

Ran `npm run test:cv-verification -- --suite sheet-discovery --require-fixtures`
against the same production build/server (`MAKE_SHIFT_URL=http://127.0.0.1:3107`),
base `32476d4` with uncommitted #320 work, Chrome 158.0.8127.108, Apple M2 /
Darwin 22.6.0 arm64. A temporary `CV_VERIFICATION_DIR` copied the existing
manifest entries for 1–3 octaves and linked the original images. The two
four-octave cases were excluded as unsupported, not scored as passes or failures.
No original fixture or implementation was changed. Each 2470×1646 image ran
with a fresh production Vision worker/reference capture.

Result: 6/9 supported cases passed; runner exit code 1. Of six expected-valid
images, three were accepted and three rejected. All three expected-invalid
images were correctly rejected; there were no unexpected accepts.

Unexpected rejections, each with `referenceScan.status=blocked` and
`reason=markers-missing-or-invalid`:

- `pass_calibration1_3.jpg`
- `pass_calibration3_1.jpg`
- `pass_calibration3_2.jpg`

This records observed behavior against user-supplied labels, without assigning
a specific detection root cause. Independent image/marker review is pending;
capture hardware and lighting were not supplied. Coverage is sheet acceptance
and basic geometry, not precise overlay alignment or the complete live
calibration UI. Four-octave and CI evidence remain pending. GitHub operations
are managed by the user.

Raw local evidence: `frontend/test-results/cv-calibration-supported/` contains
`sheet-discovery-sheets.json` and `summary.json` (ignored artifacts).

## Paired recorded contact-region replay (2026-12-06)

Ran the existing `cvVideoReplay.browser.mjs` harness against a fresh production
build at revision `1a848dc0a84730d2759378a335a3b083181a66e6`, with documentation-only
working changes. Environment: Apple M2, macOS 13.5 arm64, Node 24.2.0,
Chrome 158.0.8127.108. Build and its TypeScript checks passed. Each completed
clip used identical video and compact manual JSON labels in `targets`,
`legacy-squares` and `full-keys` modes; no detector or frontend changes were
needed. Media is in `frontend/fixtures/cv-verification/accuracy/videos/` and
labels in the adjacent `labels/` directory (paths relative to `tests/`).
`one_octave_2.mov` uses the existing filename `one_ocatve_2.json`.

| Clip | Mode | Extra presses | Missed presses | Extra releases | Missed releases | Labeled transitions | Combined error |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| one_octave_1 | targets | 15 | 10 | 11 | 6 | 54 | 77.78% |
| one_octave_1 | legacy-squares | 6 | 18 | 6 | 18 | 54 | 88.89% |
| one_octave_1 | full-keys | 17 | 10 | 13 | 6 | 54 | 85.19% |
| one_octave_2 | targets | 9 | 10 | 6 | 7 | 46 | 69.57% |
| one_octave_2 | legacy-squares | 6 | 14 | 4 | 12 | 46 | 78.26% |
| one_octave_2 | full-keys | 14 | 10 | 11 | 7 | 46 | 91.30% |
| two_octaves_1 | targets | 12 | 12 | 7 | 7 | 42 | 90.48% |
| two_octaves_1 | legacy-squares | 11 | 14 | 9 | 12 | 42 | 109.52% |
| two_octaves_1 | full-keys | 14 | 12 | 9 | 7 | 42 | 100.00% |
| two_octaves_2 | targets | 7 | 12 | 2 | 7 | 46 | 60.87% |
| two_octaves_2 | legacy-squares | 6 | 18 | 2 | 14 | 46 | 86.96% |
| two_octaves_2 | full-keys | 7 | 12 | 2 | 7 | 46 | 60.87% |

Combined error is `(extra + missed press/release transitions) / labeled
transitions`, using one-to-one same-pitch matching with one-frame tolerance
at configured 30 FPS (33.33 ms). It can exceed 100%. All twelve runs completed
without browser errors; none met the strictly under-3% accuracy target.
Targets had lower combined error than previous squares on all four clips,
and lower error than full keys on three clips, tying on `two_octaves_2`.
This is an observation on supplied labels, not a causal detector diagnosis.

Matched press onset offsets had min/median/max **-1/0/+1 frames** for every
completed run. These ranges are conditional on matching within one frame.
For common matched onsets, targets minus previous squares had zero-frame
difference for all 9/9/7/5 pairs, respectively; targets minus full keys had
zero difference for all 17/13/9/11 pairs. All final held-key snapshots were empty.
Raw reports retain per-pitch unmatched events; wrong pitches and duplicates
are represented in those lists, without an inferred causal classification.

Both `three_octaves_1` and `three_octaves_2` failed initial reference capture in
targets mode: “Reference frame was not accepted. Choose an empty keyboard frame
with all four markers.” Other modes were not attempted for those clips after
this common prerequisite failed. Four-octave clips were excluded as unsupported.
No labels, reference frames or videos were changed to force acceptance.

Reproduce against a production server with `MAKE_SHIFT_URL=http://127.0.0.1:3107`,
`CV_BROWSER_CHANNEL=chrome`, absolute `CV_VIDEO_FILE` and `CV_SIDECAR_FILE` paths,
`CV_REGION_MODE=targets` / `legacy-squares` / `full-keys`, and a distinct
`CV_RESULT_FILE` for each invocation of
`node tests/frontend/cvVideoReplay.browser.mjs` from the repository root.

Raw JSON reports, progress logs, `runs.json` and comparison `summary.json` are
local ignored artifacts under `frontend/test-results/tip02-2026-12-06/`.
Capture hardware, camera height/angle, lighting and paper metadata were not
supplied for these recordings. Actual source CFR, seek alignment, label review
and held-out status remain unverified. Ordered replay is not live camera FPS or
physical latency; automatic reference refresh uses wall time. No CI execution
is claimed. These results do not establish the higher-camera comparison in #317.

## Live calibration manual checks (2026-12-06)

Francis Ozua reported successful fresh calibration and visually aligned outlines
for 1–3 octaves, including sheet joins, using the native viewer on a MacBook Air
M2 with actual-size prints and overhead lighting. Native checks also covered
orientation changes, empty-scene and incorrect-marker-configuration rejection,
and recovery. Initial Chrome two-octave baseline and four individual
missing-marker rejection checks passed. Detection became unreliable at
approximately 2 ft camera-to-sheet distance.

The [manual report](manual/2026-12-06_1.1.1.md) records setup, individual cases
and evidence limits. These are tester-reported live observations, without saved
footage or measured pixel errors. They supplement the recorded calibration pilot
above; its three unexpected rejections remain recorded. The full native matrix
was not repeated in Chrome. Exact running revisions, camera resolution/FPS and
independent review are not confirmed.

## Browser audio and readiness verification (#306)

Build with `npm run build`, then run `npm start` from `frontend/`. In a
second shell in `frontend/`, install Playwright Chromium once and run the
smoke checks and the focused browser runners:

```sh
npx playwright install chromium
npm run test:deployment
npm run test:keyboard-layout-browser
AUDIO_BROWSER_CHANNEL=chromium npm run test:audio-browser
node ../tests/frontend/volume.browser.mjs
node ../tests/frontend/coldReadiness.browser.mjs
node ../tests/frontend/countInGate.browser.mjs
node ../tests/frontend/countIn.browser.mjs
node ../tests/frontend/metronome.browser.mjs
```

These commands target `http://127.0.0.1:3000` by default. Set
`MAKE_SHIFT_URL` if the local server uses another port. The readiness runner
uses five fresh contexts per route, cache disabled, and CDP throttling
at 10 Mbps down, 2 Mbps up and 40 ms request latency. Home must reach
`loadEventEnd` in strictly under 3000 ms on each run. It also records FCP
and browser-observed worker/model readiness. The separate cold
`/audio?dev=1` run records enable-to-ready and the first post-compressor
A4 sample window crossing the digital threshold. Run on a local production
build that allows the Audio check developer controls.

For the optional profile, build with `NEXT_PUBLIC_PIPELINE_DIAGNOSTICS=1`.
Run `npm run test:performance-browser` with the matching
`MAKE_SHIFT_URL` and set `PERFORMANCE_BROWSER_CHANNEL=chromium` to use
Playwright Chromium. Local log files can go in `frontend/test-results/`.

The [#306 completion record](manual/2026-12-03_306-browser-audio.md#306-completion-scope)
links the cold-readiness measurements, digital audio results, physical audio
and MIDI captures, and the initial SEC-02 search and ownership confirmations.
The older SP-03 reports document
sampled-bank selection and full-range listening.

## Frontend CV cleanup (#297)

Home, calibration and labeled replay now use the production Vision WASM module
worker. Calibration has setup, lighting and explicit empty-reference steps;
version 2 setup records contain camera/layout/geometry rather than landmarks.
Home owns a separate worker and still needs Scan keyboard. Old calibration
records require recapture; saved profiles and recordings retain their formats.

Removed the MediaPipe/OpenCV.js packages, hand model/photo, unused hand/marker
overlays, legacy TypeScript contact/shadow/depth/velocity stack and its obsolete
tests. Shared keyboard/homography/falling-note geometry remains. Consumer tests
now inject chromatic snapshots, not a second frontend collision detector.
The unused OpenCV.js fs alias/shim and obsolete debug flags were also removed.

Replay requires version 2 sidecars with manually verified empty referenceFrame
and chromatic key offsets. Old footage/labels/results remain historical and are
rejected with migration guidance; no reference frame was guessed. See
[replay instructions](../docs/cv_video_tests.md). The synthetic encoded-video
helper is `tests/frontend/visionReplayVideo.mjs`, exercised by `test:vision-browser`.

Local macOS arm64 / Node 24.2.0 verification on 2026-11-20:

- Lint and TypeScript passed. Vitest: **50 files / 905 tests passed**, including
  nine replay-worker cases; `/tmp/makeshift-cv-vitest.log`. The final isolated
  rerun passed; an earlier run concurrent with build/lint hit the existing
  sampled-piano pitch test's 5-second timeout (904 passed, one timeout).
- Contrast: **37 token pairs passed**; production build passed with the verified
  tracked Vision bundle; `/tmp/makeshift-cv-build.log`. Fonts required network
  access outside the sandbox; no source or runtime font behavior changed.
- Deployment passed in Chrome 158.0.8127.36: ten assets, five pages, matching
  sheet ZIP downloads, three audio rounds with no note requests, denial/retry/
  loss/recovery. Database was explicitly unconfigured;
  `/tmp/makeshift-cv-deployment.log`.
- Keyboard-layout browser checks passed: matching 1–3 octave settings/reload,
  warning/override, invalidation and MIDI bounds; `/tmp/makeshift-cv-layout.log`.
- Selenium navigation passed at 1024x768, 1440x900 and 1920x1080, including
  calibration intro/About navigation; `/tmp/makeshift-cv-selenium.log`.
- Audio browser checks passed in installed Chrome: sampled piano, range,
  suspension recovery and navigation cleanup; `/tmp/makeshift-cv-audio.log`.
  Bundled Playwright Chromium was unavailable, so no Chromium-channel pass is
  claimed. No speaker/headphone or physical latency measurements were made.
- Real-worker calibration/Home passed with native-generated synthetic camera
  pixels: explicit capture, version 2 save, separate Home reference, sound
  dispatch, hold/release/recapture and camera loss. One concurrent-browser run
  timed out waiting for audio readiness; the isolated rerun passed.
- Expanded `test:vision-browser` passed in Chrome 158.0.8127.36, including red
  press highlights/cleared releases and legacy-sidecar rejection. Its encoded
  640×480 VP9 clip completed all 17 ordered frames, matched chromatic key 5
  press/release at frames 7/13 within synthetic windows, and reported one true
  positive and zero false positives/negatives for each edge type.
  `/tmp/makeshift-cv-vision-browser.log`; fixture/report directory:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-vision-live-rSZagX/`.
  These generated timings are software integration evidence, not physical labels.
- `test:cv-video` also passed with referenceFrame 1: 16 processed frames and
  the same matched press/release, with no extra/missed transitions. CLI evidence:
  `/tmp/makeshift-cv-replay-cli.log`, `/tmp/makeshift-cv-replay-nonzero.json`.

The replay blocker was initial canvas readback: Chrome reported readyState 4 at
currentTime 0, but all 307,200 submitted pixels were transparent/all-zero. The
same video displayed later. Replay now explicitly seeks and awaits `seeked` even
at time zero before readback; the browser regression checks decoded reference
pixels as well as successful worker capture and scored transitions. No arbitrary
sleep or skipped reference frame was added.

No new GitHub Actions evidence, deployed-site pass, real-camera accuracy, MIDI
importer or physical press-to-sound latency result is claimed. The historical
records below describe their original implementations and do not validate the
removed detector. Manual calibration workflow 6.2.2 needs a fresh user run.

## Deployment readiness wait (2026-11-19)

The deployment smoke test timed out at `checkPages`'s `networkidle` wait
in Actions and reproduced locally against the production build. The pages
already had explicit detector readiness checks; requiring all background
network traffic to stop introduced an unrelated failure condition. Individual
requests responsible for the non-idle interval were not captured; a separate
page-only diagnostic run reached idle on all five pages.

`deployment.browser.mjs` now waits for Home Vision/calibration detector status,
the Audio check heading and Turn on sound control, and the Tutorial/About
headings. It retains status-200, displayed-error, uncaught-error, asset-type,
ZIP-download, camera-recovery, database and zero-per-note-request assertions.
The Audio check uses the same explicit readiness helper before its playback
rounds. No timeout was increased.

Local macOS arm64 / Node 24.2.0 / Chrome 157.0.8103.79: deployment smoke passed
against the production server at `http://127.0.0.1:3107`: 13 assets, five pages,
two matching ZIP downloads at 320px, three audio rounds with zero note requests,
and denial/retry/loss/recovery passed. Supabase was explicitly unconfigured.
Logs: `/tmp/makeshift-deployment-{baseline,fixed,network}.log`.
ESLint, TypeScript, all 928 Vitest tests across 51 files and all 37 contrast
checks passed. Logs: `/tmp/makeshift-deployment-{lint,tsc,vitest,contrast}.log`.
The test ran against the existing production build; application sources were
unchanged. New Actions execution and physical camera/audio verification remain
pending.


## Vision merge reconciliation (2026-11-19)

Merge `f945298` retained legacy `fixtures.detect` assertions in the two
tab-return/page-restoration tests after Home switched to the synthetic Vision
fixture. The tests now require its active frame callback and retain the
fresh-snapshot, Playing, note-delivery and closed-recording assertions.

Running the suite also exposed a visibility-listener ordering regression in
#237 recovery: Vision reset invalidated calibration before Home recorded
that the session had been playing. The coordinator now marks the session
hidden before resetting Vision. This preserves live-audio recovery without
restarting the recording. The regression failed before this ordering fix;
all 68 recording-controls cases passed after it. ESLint, TypeScript, all 928
Vitest tests across 51 files, all 37 contrast checks and the production build
passed locally on macOS arm64 / Node 24.2.0.
Tests simulate camera/audio/visibility; physical tab-return verification
and new Actions execution remain pending. Logs:
`/tmp/makeshift-merge-{recording,lint,tsc,vitest,contrast,build}.log`.




## Vision key highlights (2026-11-15)

White keys now fill red and black keys blue from accepted live MIDI pitches.
White fills exclude the projected black caps; all drawing uses accepted Vision
geometry, with no frontend contact/key detection. Release/interruption clears
highlights, and count-in-suppressed contacts remain unlit. Existing red/blue
CSS tokens are reused. `recordingControls.test.tsx` now checks red white-key and
blue black-key fills, no false white fill for a black press, and clearing on
release/interruption. Inventory 2.1.7 covers these additions.

Local checks passed: lint, TypeScript, 49 Vitest files / 866 tests, contrast and
production build. Logs: `/tmp/makeshift-key-highlights-{lint,tsc,vitest,contrast,build}.log`.
The live browser runner has new red-fill/release assertions, but those additions
have not been run; the user is checking the overlay visually. Existing prior
Vision browser integration results do not establish these new visual assertions.


## Frontend Vision integration (2026-11-15)

Home now uses the shipped native Vision WASM in a plain module worker instead
of the MediaPipe/marker/LiveContactPipeline path. Calibration and replay retain
their existing helpers. A Set reference button requests the next submitted
frame; clear the piano and show all four markers. Compatible saved calibration
is still required in normal mode. Local/preview `?dev=1` still bypasses saved
calibration. Vision currently requires matching paper/playable octave counts.

The camera owner transfers one full-frame RGBA buffer at a time, echoes main
observation times and captured musical session IDs, drops obsolete epoch/camera
replies and fails closed at 500 ms. Worker errors/camera loss release notes and
require recovery. Fixed velocity is 0.2 (MIDI 20). Complete chromatic snapshots
feed the existing audio-first sessions, recorder and accepted-pitch feedback.
Empty reference refreshes preserve live playing and recording.

Local macOS arm64 / Node 24.2.0 verification:

- `npm run lint`, `npx tsc --noEmit`, contrast audit and production build passed.
- `npx vitest run --maxWorkers=4`: 49 files / 866 tests passed. The default
  unrestricted worker count hit a 5-second timeout in a CPU-heavy sampled-piano
  test on this machine; bounded-worker runs avoid that contention. The recording
  UI fixture allows 20 seconds of wall time for its long simulated video runs;
  its simulated session/contact deadlines are unchanged. Page integration now has
  58 tests using the documented synthetic Vision fixture, replacing the old
  overlap-only contact fixture. Legacy velocity tests remain in their own suite;
  Home tests assert fixed velocity. The former frame-loss skip is enabled.
- New transport/producer suites: 20 tests for single-in-flight capture, reset,
  source/session/time identities, stale/failure cleanup, reference request,
  chromatic mapping, real recorder/feedback, held snapshots and count-in gating.
- `MAKE_SHIFT_URL=http://127.0.0.1:3107 npm run test:vision-browser` passed with
  Chrome 157.0.8103.51: generated RGBA camera images reached the actual production
  worker and AudioWorklet (MIDI pitch 53), including manual/blocked reference,
  hold/release/recapture and camera-loss reset; no old detector or note requests.
  Fixtures: `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-vision-live-1BhjNm`.
- Deployment passed in Chrome: 12 assets with expected types, Home Vision and
  unchanged calibration startup, five pages, three audio rounds with no note
  requests, denial/retry/track-loss recovery. Database was explicitly unconfigured.
- Keyboard-layout browser checks passed: 1–3 octaves/start/paper, reload,
  warning/override, invalidation and MIDI bounds. Audio browser checks passed:
  production sample bank, stereo/velocity/register checks, suspension recovery
  and navigation cleanup. Installed Chrome was used; Playwright Chromium is absent.
- Selenium navigation could not run: the declared `selenium-webdriver` package
  is missing from local `node_modules`. Optional diagnostics-enabled profiling
  was updated for Vision readiness/resources but has not been rerun.

Logs: `/tmp/makeshift-vision-{lint,tsc,vitest,contrast,build,browser,deployment,layout-browser,audio-browser,selenium}.log`.
No physical camera contact accuracy, audible hardware or physical latency claim.
No GitHub issue/PR/Actions operation was performed; GitHub is user-owned here.
Frontend CI now also triggers on tracked WASM bundle changes. The new unit suites
are discovered by existing Vitest CI; the live synthetic browser runner requires
the native fixture exporter and is explicitly invoked locally, not added to CI.


## Vision WASM export

Local 2026-11-15 / macOS arm64: OpenCV 4.12.0 source revision
`49486f61fb25722cbcf586b7f4320921d46fb38e`, Emscripten 4.0.20 SDK revision
`e4fe26ef59168ff44f4c23c466e497bf60b3411e`, Release single-threaded/no SIMD,
exceptions enabled. Build/use commands: [WASM handoff](../docs/cv_wasm.md).
Artifact directory: `backend/src/CV/wasm/dist/` (tracked handoff bundle). The public module wraps
native Vision including chromatic lookup; application integration remains pending.

Native CV CTest passed 8/8; WASM CTest passed 2/2 (same pipeline and controlled-
clock reference-policy suites). The native fixture exporter
`tests/cv/wasm_parity.cpp` supplies 23 generated RGBA frames/33 actions, including
actual ArUco images, manual/timed capture, missing markers, inside/outside tips,
press creation/retention, blocked forced capture, release, reset, octave changes
and native resizing across 1–3 octaves. Clock control is a test-runtime shim;
production frames have no timestamp/clock-control field.

`node tests/cv/wasm_parity.mjs` passed with Node 24.2.0: all 23 result snapshots
and 15,974,400 diagnostic plane samples compared with the native oracle. Exact
mask/validity, floating planes within absolute 0.001; geometry/matrices within
0.001, drawing vertices within one pixel for rounding, remaining numbers within
0.000001. Input type/length/dimension/octave rejection, offset/clamped arrays,
instance independence, output/diagnostic snapshot lifetime and destruction checks
passed. Default Node loader asset resolution also passed separately.

`node tests/cv/wasm_browser.mjs` passed the same 23-frame/15,974,400-sample checks
in a real module worker under headless Chrome 157.0.8103.51. A temporary localhost
server served the compiled loader/WASM and fixtures; no camera, audio graph,
Next.js route, application worker scheduling, MIDI or end-to-end physical latency
was exercised. No COOP/COEP headers, threads or shared memory were required by
this single-thread build. Fixture processing-time output is not a physical
press-to-sound measurement or a performance acceptance result.

Execution logs: `/tmp/makeshift-wasm-full-build.log`,
`/tmp/makeshift-wasm-native-ctest.log`, `/tmp/makeshift-wasm-ctest.log`,
`/tmp/makeshift-wasm-node-parity.log`. Browser execution returned PASS with
fixtures preserved at
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-u8auXO`;
Node fixtures at the same temp root under `makeshift-wasm-parity-eAzOb1`.
Type declarations passed standalone TypeScript checking. Backend configure/build/
CTest passed 12 tests with two hardware audio checks explicitly skipped;
logs use `/tmp/makeshift-wasm-backend-{configure,build,ctest}.log`.
Clang-format 17 is unavailable locally. No new Actions run;
WASM checks are explicitly invoked and not integrated into CI.

Tracked-bundle follow-up: `backend/build_vision_wasm.sh` now publishes the six-file
bundle into `backend/src/CV/wasm/dist/`; intermediates/SDK remain ignored in
`build/`. Git visibility and artifact hashes were checked, and staged versus
published runtime files are byte-identical. The updated Node and Chrome worker
runners both passed all 23 frames/15,974,400 plane samples from the new location.
Node log: `/tmp/makeshift-wasm-tracked-node-parity.log`; browser fixture evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-KtRKA3`.



## Vision chromatic lookup (2026-11-15)

`ChromaticLookup.cpp` uses the frontend's physical white/black regions and
black-key priority. Vision returns sorted unique semitone offsets in
`pressedKeys` from fixed anchors. The frontend and calibration flow are unchanged.

Local macOS arm64 Release checks passed:

- Native CV CTest: 9/9, including the new `cv_chromatic_lookup` suite.
- WASM CTest: 3/3, running the same lookup, pipeline and reference-policy suites.
- Backend CMake configure/build and CTest: 12 passed, 2 hardware audio tests
  explicitly skipped. Logs: `/tmp/makeshift-chromatic-backend-{configure,build,ctest}.log`.
- Node 24.2.0 public-loader parity: 24 frames, 4 nonempty pressed-key frames,
  17,203,200 diagnostic plane samples. Fixtures:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-CqLGnH`.
- Chrome 157.0.8103.51 module-worker parity: the same 24 frames/17,203,200 samples.
  Fixtures:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-wrSzfy`.
- Standalone TypeScript declaration check passed using `tsc --noEmit
  --skipLibCheck --module nodenext --moduleResolution nodenext` on the published
  `.d.mts` file. The bundle was rebuilt with `bash backend/build_vision_wasm.sh`.

Lookup tests cover all white/black pitches and final C across 1–3 octaves,
perspective, black-cap dimensions and precedence, inclusive/shared boundaries,
outside/nonfinite inputs, singular transforms, unsupported layouts, and
sorted/deduplicated/empty snapshots. Reference tests additionally cross a
chromatic boundary during retention, preserve the pitch through a blocked refresh,
and release on missing anchors. The native exporter and shared Node/browser
assertions compare complete key snapshots, ordering, bounds and capture/unready
emptiness. No physical contact/latency, app integration or CI pass is claimed.
Clang-format 17 is unavailable locally. Build/CTest logs:
`/tmp/makeshift-chromatic-{native-build,wasm-build,wasm-ctest}.log`.


## Vision-owned reference policy (2026-11-15)

Native Vision owns analysis resizing and ArUco acquisition. First capture requires
`setReference()` (viewer B), confirming empty paper and requesting one attempt on
the next frame. Thereafter a monotonic 10-second or forced check requires four
valid markers, no current/retained presses and no detected fingertip inside the
newly scanned piano homography. The revised guard uses `withinHomography`,
ignoring outside/clothing/margin detections; the earlier full-paper guard is
superseded. Blocked checks keep accepted reference/geometry; success commits
both from one frame and clears old detections/anchors. Layout/size/reset clears
reference/timer and requires manual capture. The viewer shows scan status and
the piano key outlines. No physical camera was opened for verification.

`tests/cv/test_reference_policy.cpp` uses real generated ArUco markers and an
injected clock: manual startup, one-shot missing-marker failures, 9999/10000 ms
boundary, late frames without backlog, each blocker, retained presses despite
rejected shadows, inside-piano blockers versus outside/margin tips, forced
success/failure cadence, atomic moved-reference acceptance with an outside
old-margin detection, size/layout invalidation, reset, invalid input preservation,
1280x960-to-640x480 resizing/native marker coordinates and nonzero analysis
sizes for very thin frames. Current inner-pipeline tests remain unchanged.

Local Release viewer build/CTest passed 8/8 on macOS arm64 / AppleClang 15 /
OpenCV 4.12. Camera-free configure/build/CTest passed 2/2; backend
configure/build/CTest passed 12 tests with 2 hardware audio checks skipped.
The camera wrapper's build/help command passed. Logs:
`/tmp/makeshift-reference-policy-{build,ctest,core-build,core-ctest,backend-configure,backend-build,backend-ctest,camera-help}.log`.
Clang-format 17 remains unavailable locally. No held-out empty-paper/contact accuracy, physical latency, WASM or CI
result. Versions unchanged; objdetect is now required even without the viewer.


Piano-only guard follow-up: local Release CTest 8/8 passed, including detected
outside/margin tips allowing refresh and an inside-piano tip preserving the old
reference when blocked. Logs: `/tmp/makeshift-piano-reference-guard-build.log`;
camera-free CTest passed 2/2 and backend checks passed 12 tests with 2 hardware
audio skips. Further logs use the same prefix with `core-build`, `core-ctest`,
`backend-configure`, `backend-build`, `backend-ctest` suffixes. No camera was opened.

## Fixed press anchors and visible matching radius (2026-11-15)

The native pipeline keeps a previous/next array of fixed native-coordinate press
anchors. Eligible tips match the first old anchor within 25% of white-key width
(5.875 mm paper distance); an anchor is consumed at most once per frame. Matches
skip contact detection and keep the original point. Unmatched tips use normal
shadow detection; only accepted new presses enter the next array. Output contacts
retain current candidate order/coordinates. Missing tips drop unmatched anchors;
reset, recapture, geometry replacement and frame-size invalidation clear state.

The viewer draws magenta anchor crosses/range outlines in both panels, using the
same sheet-space radius and projecting it through the inverse homography.
Expanded `tests/cv/test_pipeline.cpp` covers fixed anchors with rejected-shadow
motion, no cumulative drift, expiration/no resurrection, one-to-one consumption,
new-press isolation within a frame, mixed retained/new output ordering, reset,
recapture, native-size invalidation and missing-geometry replacement. Geometry
checks exercise horizontal/vertical/diagonal inside/outside distances under
perspective, both sheet locations, 1–3 octaves, scaled display outline vertices,
and invalid projections. Live camera visual review remains pending.

Release build and CTest passed 7/7 on macOS arm64 / AppleClang 15 / OpenCV 4.12.
The core-only build and CTest passed 1/1; backend configure/build/CTest passed
12 tests with 2 hardware audio checks explicitly skipped. Logs:
`/tmp/makeshift-press-anchors-{build,ctest,core-build,core-ctest,backend-configure,backend-build,backend-ctest}.log`.
No physical accuracy, latency or CI claim; clang-format 17 remains unavailable
locally. No staging or commits were performed.


## Homography eligibility gates (2026-11-15)

`KeyboardGeometry::withinHomography(Point nativePoint)` checks the playable
keyboard footprint through the homography, including the edge-key regions beyond
the marker centers. Both the initial refinement inputs and the final per-tip
contact flow use this helper; no geometry admits no tips. Initial outside masks
remain available for occlusion; full-frame shadow measurements still drive the
class view. A refined tip moving outside is checked again before shadow searches.
The viewer now states that refinement/contact detection are inactive when markers
are missing. This intentionally tightens the previous no-geometry fallback;
the earlier ungated reference-comparison record below is historical evidence.

Expanded `tests/cv/test_pipeline.cpp` covers perspective footprint edges/corners
for 1–3 octaves, inclusive vertical edges, invalid points/transforms, scaled
native/analysis coordinates, ineligible/missing-geometry growth suppression,
inside growth, a refined tip crossing the boundary, mixed inside/outside fingers
with preserved occlusion masks, and identical light contacts accepted inside and
released outside/without geometry. Local macOS arm64 Release viewer build and
CTest passed 7/7; the camera-free core build and CTest passed 1/1. Backend
configure/build/CTest also passed (12 passed, 2 hardware audio checks skipped).
Logs: `/tmp/makeshift-homography-{build,ctest,core-build,core-ctest,backend-configure,backend-build,backend-ctest}.log`.
Clang-format 17 remains unavailable locally. No camera, physical accuracy/latency
or Actions claim.

## Clean native CV pipeline (2026-11-15)

Branch `feature/184-finger-shadow-impl`, based on `4a8d2b4`. Standalone native
implementation and live-viewer instructions: [CV pipeline](../docs/cv_pipeline.md).
Run `sh backend/run_shadow_camera.sh --help` to build without opening a camera,
then `ctest --test-dir build/vision --output-on-failure`. Use `--camera=0` (or the
appropriate device) for manual review; B captures reference, R resets, Q exits.

Local macOS arm64 / AppleClang 15 / C++17 / OpenCV 4.12.0 / Release: all seven
CTest checks passed (one synthetic pipeline suite, help and five invalid CLI
arguments). The suite covers reference ownership/reset/native and analysis size
invalidation, failed replacement, invalid inputs, RGB threshold boundaries,
frozen one-ring growth, localized reverse seeds, 1–3 octave black rectangles,
raw/percent score separation/inset/floors/alpha, dark threshold and paired-seed
cancellation, two-sided light fallback, distinct strict mid floors/front veto,
combined pipeline repeatability and shadow-class boundaries/precedence. A fresh
core-only configure/build (`MAKESHIFT_LIVE_CAMERA=OFF`) and its CTest suite passed.
The pinned Conan recipe resolved entirely from installed cache; no versions
changed. The viewer build/help passed; camera hardware was not opened.

A temporary comparison harness compiled the preserved native reference sources
and the new library together. All 100 seeded synthetic frames plus saved 000
analysis RGBA with black-key geometry enabled and disabled passed: 126 total
candidates with equal masks, tip geometry, validity, shadow scores (tolerance
0.0001), dark/light/both mid decisions and combined states. The ordinary-white
floating-luma arithmetic was retained to preserve reference-floor behavior.
This is development parity, not held-out contact accuracy. Harness/source and
logs: `/tmp/makeshift-clean-parity/`; saved input buffers/transform:
`/tmp/cv000-homography-black-ds0yylg7/`. These are temporary local evidence and
not CI fixtures. Existing captures and reports were not regenerated.

The repository backend configure/build/CTest passed (12 passed, 2 hardware audio
checks explicitly skipped). Clang-format 17 and Ruff are unavailable locally.
Physical camera review, accuracy, latency, native/WASM parity, browser integration
and new GitHub Actions results remain pending. The standalone CV suite is not
invoked by CI.

## Recording playback under main-thread load (issue #258)

From the repository root after installing frontend dependencies and Playwright
Chromium, run the timing and suspension cases, then the visibility case in an
interactive desktop session:

```powershell
node tests/frontend/playbackTiming.browser.mjs
$env:PLAYBACK_VISIBILITY_ONLY = '1'
node tests/frontend/playbackTiming.browser.mjs
Remove-Item Env:PLAYBACK_VISIBILITY_ONLY
```

Set `AUDIO_BROWSER_CHANNEL` to `msedge` or `chrome` for the timing and suspension
cases on an installed browser. The visibility case uses Playwright Chromium
in a regular window with its own temporary profile.
The runner serves the production timeline, audio owner, loader, piano samples,
and worklet from a loopback fixture. The test-only processor subclass observes
commands and PCM at the first render quantum after delivery. Each row reports
signed milliseconds relative to the recording's expected deadline, pairing the
main monotonic clock and the AudioContext render clock at playback start.
Release rows mark delivery of the release command. The sampler then renders its
normal 200 ms release tail.

### Local digital evidence

2026-11-12, headless Edge 157.0.4341.46 on Windows x64 build 26200, Intel
Core i9-14900K, 48 kHz AudioContext. Eight takes per condition. The loaded
case blocked the renderer's main thread from a timer targeting 90 ms until
245 ms (152.40 ms median, 154.70 ms maximum). The stall overlapped an
expired short note, a three-note chord onset, and an already sounding note's
release. A separate burst followed at 400/410/420 ms.

| Condition | Boundary | Samples | p50 (ms) | p95 (ms) | Max (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Baseline | Onset | 64 | 0.00 | 10.67 | 21.43 |
| Baseline | Release | 64 | 4.33 | 11.33 | 11.43 |
| Baseline | Following burst onset | 24 | 1.33 | 11.43 | 21.43 |
| Stalled | Onset | 56 | 2.00 | 90.67 | 90.67 |
| Stalled | Release | 56 | 4.43 | 65.10 | 75.67 |
| Stalled | Following burst onset | 24 | 0.67 | 10.67 | 10.77 |

All eight expired notes were skipped. Each delayed chord used its remaining
interval, and the later burst retained the original deadlines. Rate/seek,
pause/resume, stop and explicit AudioContext suspend/resume passed. Command
traces and final zero PCM verified canceled callbacks and cleared voices after
release tails or reset.

Headed Chromium 151.0.7922.34 also passed an actual tab hide/show on the same
host. Playback stayed paused across tab return, even after two upcoming note
boundaries had passed. The worklet rendered the original note, then went silent.
The same test against main at 5668488 observed playback still playing after
the tab became hidden. A Vitest regression covers a hide during pending startup
and explicit Play after returning.

Proposed playback budget for team review is **p95 ≤25 ms** software lateness
for foreground note boundaries outside a deliberate stall, including the
first burst after recovery. This gives headroom over the baseline and recovered
burst in this fixture. Under a stall, require expiry filtering, shortened
late starts, and preserved subsequent deadlines. The runner uses a wider
50 ms timing assertion for detecting shifts in the fixture's subsequent deadlines.
Agreement and validation on additional hardware are pending.

The clock comparison is approximate to render-quantum and clock-pairing
resolution and can report small negative values. Chord voices share render
quanta, and the PCM probe observes mixed output. This fixture bypasses React,
CV, and the production bundle, and substitutes a controlled busy loop for CV
load. It measures software timing before device output. Acoustic output,
physical speakers and Bluetooth latency, mobile and real CV load are pending.

Lint, TypeScript, Vitest (772 passed, one existing skip), all 37 contrast pairs,
and the production build passed locally. The build used a temporary Turbopack
root to resolve dependencies linked from the worktree. Chromium 151.0.7922.34
passed deployment, keyboard layout, and audio smoke checks on the local
production build with fake camera media and an unconfigured database.
### PR #293 merge verification (2026-11-17)

Merged main `d7a14f1`, preserving hidden-tab pause alongside recorded pedals,
audio ownership and scoring timestamps. The timing fixture now serves the new
pedal/volume/storage dependencies and forwards AudioWorklet parameters to the
production processor, including volume.

Windows 10.0.26200 x64, Intel Core i9-14900K, Node 22.20.0, Chromium
151.0.7922.34, 48 kHz: eight baseline and eight stalled runs passed. Baseline
onset/release p95 were 12/17 ms; stalled onset/release p95 were 90.67/73 ms.
The following burst onset p95 was 11.43 ms after a median 153 ms stall.
Expiry, shortened late chords, transport and AudioContext suspension checks
passed. The real tab-switch runner timed out waiting for an initially visible
tab, so this rerun does not establish native visibility behavior; the prior
2026-11-12 evidence remains historical. The simulated visibility regression
passed with the full suite (908 passed, one existing skip).

Lint, TypeScript, 37 contrast pairs and the production build passed. The build
used a temporary Turbopack root for linked worktree dependencies, then restored
the configuration. Chromium deployment, keyboard layout and audio browser
checks passed with fake media and an unconfigured database. These measurements
are software-only; physical audio and Actions execution remain pending.

## Side navigation scrollbar fix (issue #247)

2026-11-12, Windows, production build. Selenium Chrome passed 3.1.2 at
1024×768, 1440×900 and 1920×1080 across home, developer home, Calibration
and About. The Calibration navigation flow (6.2.1) passed. Record control
visibility (3.1.1) still reported the known D25 failure.

At 1440×900 in Chromium with classic scrollbars, the body measured 1425 px
on both home and Calibration. Overriding the root gutter to `auto` restored
the 15 px width difference. Updated Actions execution is pending.
## Standard piano range verification (issue #262)

2026-11-16 follow-up merge against main at `fb2f2a5`: lint, TypeScript,
37 contrast checks, the production build and 897 Vitest tests passed (one
existing skip, 49 files). Chromium 151.0.7922.34 passed all 264 key/rate
measurements, recorded pedal replay, volume, deployment and keyboard layout.
The deployment run included both piano-sheet ZIP links. The database was
unconfigured and physical audio was outside this run.

2026-11-16 conflict resolution against main at `9c901d3`: the sampler
applies the volume curve once per blended voice and passes the worklet mix
to the existing output compressor. The range probe forwards the worklet
parameters at unity volume.

Lint, TypeScript, all 37 contrast pairs, the production build and 879 Vitest
tests passed (one existing skip, 48 files). Chromium 151.0.7922.34 passed
the production audio, volume, deployment and keyboard-layout checks.
All 264 key/rate measurements passed, with no tuning or transition failures.
At 48 kHz, the 129 volume chord cases peaked at 0.995825 over the measured
1.2 seconds. Worklet held-note mute and unmute passed. The database was
unconfigured. Physical audio and latency were outside this verification.

On 2026-11-08, the isolated `feature/262-full-piano-range` worktree
based on `5668488` passed lint, TypeScript, Vitest (772 passed, one existing
skip), all 37 contrast pairs and the production build. The Vitest checks
include A0/C8 playback through the timeline and audio owner, plus sampled
pedals, retriggers, stealing, late releases and reset.

Edge 157.0.4341.42 on Windows 11 25H2, Intel Core i9-14900K and Node 22.20.0
rendered each of the 88 keys through the deployed worklet at 44.1, 48 and
96 kHz. The offline probe injects frame-aligned commands into the production
processor. The real-time smoke test exercises the actual message port and
UI, including endpoint playback without network access, the mixed-register
chord, picker, Stop, suspension/restart and navigation teardown.

| Worklet rate | Keys passed | Worst absolute tuning error | Stereo RMS range | Peak |
| :--- | ---: | ---: | ---: | ---: |
| 44.1 kHz | 88/88 | 24 cents | 0.001433–0.015162 | 0.057252 |
| 48 kHz | 88/88 | 24 cents | 0.001433–0.015162 | 0.057159 |
| 96 kHz | 88/88 | 24 cents | 0.001433–0.015163 | 0.057232 |

All rates measured A0 at −24 cents using its third partial and C8 at
+23 cents using its fundamental. At 48 kHz the A0 fundamental accounted for
0.0014% of windowed energy, and C8 had the lowest sustained-window RMS.
Across the 18 root transitions, the largest adjacent RMS step was 2.14 dB
at MIDI 90→91 (C6 to C7 sample root). This is a digital level comparison
over 50–450 ms. Perceived loudness, high-register decay and endpoint timbre
are recorded separately in [SP-03](manual/2026-11-08_SP-03.md).

The current [19 Salamander recordings](../frontend/public/audio/piano-samples/NOTICE.md)
met the digital thresholds. The bank remains
1,377,637 compressed bytes and decoded to 111,179,616 bytes of stereo PCM at
48 kHz before the worklet copy. Two local runs measured 1,054–1,089 ms
from before the Enable audio click until ready, including automation overhead.
The measured ten-voice coherent peak across MIDI 0–127 at 48 kHz was 0.572.

The paired browser profile alternated the previous Audio check chord and
the updated A0–C8 chord through the same production sampler at 48 kHz. Each
row summarizes 300 batches after 100 warmup batches. Values are milliseconds
per 128-frame block, averaged within 64-block batches. Dispatch and setup
were excluded. Both chords use the same render loop.

| Chord | p50 | p99 | Max batch mean |
| :--- | ---: | ---: | ---: |
| Previous chord (MIDI 48–84) | 0.0219 | 0.0375 | 0.0484 |
| A0–C8 chord | 0.0141 | 0.0281 | 0.0469 |

The table shows the final run. The full-range chord had lower median and p99
cost in both runs. Its worst batch mean was 0.0031 ms higher in the first run
and 0.0016 ms lower in the final run. This is synchronous browser main-thread
DSP timing. Worklet deadline, dropout and physical press-to-sound measurements
remain pending.

Run the browser checks against a production server with
`npm run test:audio-browser`. The JSON output includes the 264 key/rate
measurements with their selected roots and measured partials.
The final production deployment and keyboard-layout smoke checks passed
in Edge with fake media. The deployment check recorded zero requests across
three enable/play/stop rounds. The local database was unconfigured.
Playwright Chromium failed to launch on this host with `spawn UNKNOWN`.
Hardware listening and GitHub Actions evidence are pending.

### Follow-up from the listening sweep

The initial sweep sounded lower at F♯1→G1 and accented roughly every third
note. The original sampler switched from the C1 recording to C2 at G1.
The updated sampler uses the same bank and blends pitch-matched neighbors
with onset-level correction. [Listening report](manual/2026-11-08_SP-03.md)

At 48 kHz the energy-weighted center of the first four partials moved
from 172→120 Hz with nearest-root playback and now moves from 131→134 Hz.
The largest A0–C7 adjacent 5–80 ms attack RMS step fell from 3.07 dB to
1.02 dB. The production worklet passed both transition checks and all 88
pitch and level checks at 44.1, 48 and 96 kHz. Maximum absolute pitch error
remained 24 cents. The 48 kHz coherent ten-voice peak was 0.645. The
19-recording bank still decodes to 111,179,616 bytes at 48 kHz. The
automation measured 1,128 ms from before the enable click until ready.

A paired Edge profile on the same machine alternated the nearest-root and
blended samplers over the same ten-note chord, MIDI 28, 31, 38, 41, 44, 47,
50, 53, 62 and 91. For each version, 400 measured batches followed 100
warmups. Each batch averaged 64 stereo blocks of 128 frames at 48 kHz.

| Sampler | Median ms/block | p99 ms/block | Max batch mean |
| :--- | ---: | ---: | ---: |
| Nearest root | 0.0094 | 0.0109 | 0.0422 |
| Blended | 0.0219 | 0.0250 | 0.0266 |

The second read costs about 0.014 ms at p99 in this run. Constructor time
was 22.3 ms versus 34.3 ms. These are synchronous browser main-thread
measurements. Worklet deadlines and physical latency remain pending.
Lint, TypeScript, Vitest (773 passed, one existing skip), all 37 contrast
pairs, build, and Edge audio, deployment and keyboard-layout checks passed.
The requester reported that the blended sweep sounded good. Individual
listening steps and GitHub Actions evidence remain pending.
## Piano audio after tab switch (issue #237)

2026-11-16 merge verification against main at `9c901d3`: 887 Vitest tests
passed (one existing skip, 48 files), including tab-return and volume coverage.
Lint, TypeScript, all 37 contrast checks and the production build passed.
Chromium 151.0.7922.34 passed deployment, keyboard layout, audio and volume
checks against the local build. Tab-return tests remain simulated. Physical
camera and audible verification on macOS Chrome are pending.

Windows, Node 22.20.0, 2026-11-08. The mocked session, Web Audio and Home
tests exercise tab return and page restoration, fresh marker and hand
observations, the worklet reset acknowledgement, new live notes, stale
identity rejection, cancellation and gesture retry. Home also checks that
the interrupted recording remains saved and closed.

Vitest passed 781 tests across 40 files with one existing skip. Lint,
TypeScript, the production build and all 37 contrast checks passed.
Production Edge 157.0.4341.42 passed the deployment, keyboard layout and
audio browser suites. The tab-return regressions use simulated visibility,
camera and audio state. Physical camera and audible verification on macOS
Chrome and GitHub Actions execution remain pending.

## Paper-step simplification (issue #234, 2026-11-02)

Branch `fix/234-remove-check-paper`, based on `233ffd4`, tested in an isolated
worktree to preserve unrelated checkout edits. Removed the manual paper-check
button, its duplicate scan/error path and obsolete recovery instructions. The
automatic paper scan now reuses the initialized detector; validation, settings
snapshots, navigation and detector readiness remain in place.

Windows / Node 22.20.0: lint, TypeScript, all 37 contrast pairs and full Vitest
passed (697 tests, one existing skip, 36 files). All 19 calibration workflow
cases passed, including missing-marker acquisition, invalid geometry, Back to
paper reacquisition, both hand captures, settings mismatch and persistence.
The production Turbopack build passed after temporarily expanding its root to
include the worktree dependency junction; the config was restored afterward.
Vitest needed outside-sandbox execution after cache rename EPERM.

Edge 156.0.4314.58 production deployment, keyboard-layout and audio browser
checks passed against port 3234 with fake media; database unconfigured. Chromium
was attempted for all three checks but could not launch (`spawn UNKNOWN`).
Real camera/printed-paper verification and new Actions execution remain pending.
## Record control visibility (issue #245)

The Home transport sits above the camera. Test 3.1.1 now fails if the Record
control is clipped, covered unexpectedly, or requires scrolling at 1024×768,
1440×900, or 1920×1080. It checks both a fresh visit after dismissing the
welcome dialog and a visit in dev mode.

On 2026-11-12, Selenium 4.50.0 with headless Chrome 157 on Windows and
Node 22.20.0 passed 3.1.1 at all three sizes against the production build
with fake media. Calibration navigation (6.2.1) passed. The classic scrollbar
shift (3.1.2, #247) still reported KNOWN FAIL. A Playwright geometry check
confirmed a 16:9 Home feed from 390×844 through 2560×1080 and matching
Calibration and About box dimensions at the four tested desktop sizes.
Lint, TypeScript, contrast (37 pairs), Vitest (771 passed, one skipped),
production build, and Chromium deployment, keyboard layout and audio checks
passed. The deployment check used an unconfigured database. Actions pending.

### PR #291 merge verification (2026-11-17)

Merged main `96376a0` into the Record visibility branch, retaining the transport
above the camera and main's pending count-in display/timing, volume control,
pedal recording callback, play-along scoring and page recovery changes.
Lint, TypeScript, 907 Vitest tests (one skipped), all 37 contrast pairs and the
production build passed on Windows with Node 22.20.0. Chromium 151 deployment,
keyboard layout and audio browser checks passed against the production server
with fake media; the database was unconfigured and acoustic behavior was not
measured. Selenium Record visibility passed at all three desktop sizes and
calibration navigation passed; the existing #247 scrollbar shift remains a
KNOWN FAIL. The build required network access for Google Fonts. Actions pending.

## Selenium UI navigation verification (issue #244)

Local macOS execution on 2026-10-31, Node 26.8.1, Selenium WebDriver 4.50.0,
headless Chrome from Selenium Manager with fake media, production build of
`8d7e944` served by `next start`. Viewports set exactly through
`Emulation.setDeviceMetricsOverride`. Since #260, 6.2.1 throttles the CPU 6x
for the home → intro → Begin Calibration step so it fails reliably when home
CV work stalls the route transition (D28).

- **3.1.1, KNOWN FAIL (D25, #245):** after "Skip for now" on the welcome
  dialog, the Calibration, Tutorial and About tabs were inside the viewport,
  unscrolled and uncovered at 1024x768, 1440x900 and 1920x1080. The Record
  control was below the fold at all three (top/bottom 874/917, 877/920 and
  1121/1164 px), uncalibrated and in `?dev=1`.
- **3.1.2, PASS:** the three tabs kept identical rects (within 1 px) across
  `/`, `/?dev=1`, `/calibration` and `/about` at each viewport, for example
  `1127,126,267,72` for Calibration at 1440x900. `/tutorial` has no side nav
  and is not covered. macOS overlay scrollbars hide D26.
- **3.1.2 in GitHub Actions (ubuntu-latest Chrome, PR #246 first run):**
  every tab sat 15 px further left on `/` than on `/calibration` at all three
  viewports, matching home's classic scrollbar ([run](https://github.com/Kakrl/MakeShift/actions/runs/41236234016)).
  Filed as D26 (#247). The document root now reserves the classic scrollbar
  gutter across routes, and the runner fails on any tab movement beyond 1 px.
- **6.2.1, PASS (1440x900):** home Calibration tab opened the intro dialog,
  Begin Calibration reached `/calibration` with that tab `aria-current`, and
  the About page's Calibration link reached `/calibration`.
- The runner treats D25 as a known failure and fails on any tab movement beyond 1 px.
  Not covered: real camera, browsers other than Chrome, widths below `lg`,
  the Documentation control (no nav entry; `/documentation` is the Next.js
  starter page).
- GitHub Actions (ubuntu-latest Chrome, PR #246 at the D26 commit): [Actions job log](https://github.com/Kakrl/MakeShift/actions/runs/41236674591/job/124641810203)
  matched locally for 3.1.1 (D25) and 6.2.1 (PASS); 3.1.2 was KNOWN FAIL (D26)
  with a 15 px scrollbar on `/` and `/?dev=1`.

## UI verification backlog (2026-12-01)

Local runs on macOS 27.0.1, Apple M5, headless Chrome 158.0.8127.91 with fake
media devices, against production builds (`next start -p 3100`). The first run
used `upstream/main` at `46dbdb1`; the rerun used the fix branch with the D30
and D31 changes. Actions evidence is pending.

- **3.4.1, PASS (24/24):** `npm run test:a11y-selenium` ran axe-core 4.11.2
  `color-contrast` on `/`, the welcome dialog, `/calibration`, `/about`,
  `/tutorial` and `/audio` at 375x812, 768x1024, 1440x900 and 200% zoom of
  1280x800. No violations and no sideways scrolling. A few needs-review nodes
  over the camera feed are counted, not failed. A text node injected at
  `#ddd` on white produced one violation, so the rule runs.
- **3.3.2, PASS (partial):** at 375x812, 768x1024, 1024x768, 1440x900 and
  1920x1080 in dev mode, 38 controls outside the camera stage stayed clear of
  it with pedal setup closed and open. The whole stage stands in for the
  keyboard area. In-stage overlays cover more of the camera at small widths:
  at 375x812 the Set reference bar covers 27-46% (its message wraps) and the
  dev-mode alignment message 25%. Whether they cover the printed keys needs
  tracked keyboard bounds (3.2.1) or the manual 3.3.1 check.
- **6.1.1 and 6.1.2:** on `46dbdb1` both failed (D30): no Documentation nav
  entry, and `/documentation` was the Next.js starter page. The fix removes
  that route and makes the Tutorial the documentation page. The rerun passed:
  the Tutorial tab opens `/tutorial`, its 3 internal links and
  `#pedal-recording` resolve, and it has no starter copy.
- **6.3.1 to 6.3.3:** [content review](manual/2026-12-01_6.3.1-6.3.3.md).
  Start passed on `46dbdb1`; stop and pause failed (D31) and pass with the
  corrected step 5.
- 3.1.1, 3.1.2 and 6.2.1 reran unchanged in both Selenium runs and passed.
- Not covered: browsers other than Chrome, a real camera, tracked keyboard
  bounds, `/play/[id]` (needs a database), and screen reader output (3.4.2).

### PR #309 review rerun (2026-12-04)

After merging `upstream/main` at `65c6e17`, which includes the Pedal keys
dialog that replaced the pedal setup disclosure (#305). Same machine, headless Chrome
158 with fake media devices, production build on port 3100.

- **3.3.2, PASS (partial):** the test opens Pedal keys through its button.
  At all five viewports, 19 controls outside the stage stayed clear of it
  with the dialog closed and open. The modal dialog fits the viewport, does
  not scroll sideways and closes on Escape. It covers 15% of the stage at
  1920x1080 and 97% at 375x812; as a modal, it is reported, not failed.
- **3.4.1, PASS (24/24):** dialog pages (welcome, `/tutorial`) now also fail
  when a scroll container inside the dialog scrolls sideways. A 3000 px block
  injected into the Tutorial's scroll area tripped the new check while the
  page itself did not scroll.
- **6.1.2, PASS:** the Pedal keys help link now targets
  `/tutorial#pedal-recording`, and `/documentation` returns a 308 redirect to
  `/tutorial` for old bookmarks. The test checks the redirect.
- 3.1.1, 3.1.2, 6.1.1 and 6.2.1 passed. Lint, TypeScript, 967 Vitest tests
  in 51 files, the contrast audit and the production build passed. Vitest
  ran with `NODE_OPTIONS=--no-experimental-webstorage` because Node 25's
  built-in `localStorage` breaks jsdom; CI uses Node 20. Actions evidence is
  pending.

## Piano volume and strike dynamics (issue #315)

2026-12-02, Windows / Node 22.20.0, production build from `c444c7a`
plus #315. Lint, TypeScript, 963 Vitest cases, all 40 contrast checks and
the production build passed. Chromium passed the deployment, keyboard layout,
browser audio and VOL-03 checks against localhost with no database configured.

At 48 kHz, the decoded C2, C4 and C6 samples at velocities 0.3 and 0.6
had twice the pre-compressor RMS at 100% as at 50%. The stronger strike
remained louder at both levels after compression. The first 1.2 s of all
129 maximum-volume pedal chord cases stayed below full scale (peak 0.920).
The real worklet started at unity and reached 2× at maximum. A held note
muted to zero and sounded again after unmuting. Home and Songs shared the
same slider value after keyboard adjustment and reload. Camera-derived
velocity and recording tests passed in the full suite.

Speaker loudness and perceived strike dynamics on a Windows laptop remain
pending in [VOL-04](manual/2026-11-02_VOL-04.md). The gain measurements are
digital and the compressor can reduce the boost for loud passages.

### Loud A4 and Vision strikes (issue #315)

2026-12-02, Windows / Chromium 151.0.7922.34, 48 kHz. The decoded A4 sample
at the new loud setting had 2.994× the pre-compressor RMS of the previous
Loud A4 at the same master volume. The Audio check button sent velocity
0.95. A synthetic fast Vision contact on A4 sent the same velocity through
the live session to the audio sink. The sampler retained soft and medium
strike gains and increased gain monotonically through the loud end.

At maximum volume, the 129 decoded pedal chord cases peaked at 0.883 after
the overload knee and browser compressor. Browser audio, deployment, and
keyboard layout checks passed. All 965 Vitest cases, lint, TypeScript and
all 40 contrast checks passed. The production Vision browser runner could not
start because its native fixture exporter requires OpenCV 4.12 development
files. The synthetic Vision-to-audio integration test ran in Vitest.
A physical A4 comparison at the same volume
remains pending in [VOL-04](manual/2026-11-02_VOL-04.md).

### PR #321 review verification

2026-12-04, Windows / Node 22.20.0: lint, TypeScript, 967 Vitest tests across
52 files, all 40 contrast pairs and the production build passed. Edge
158.0.4370.45 passed deployment, keyboard layout, audio and VOL-03 against
the local production build with no database configured.
VOL-01 verifies that v1 mute stays at 0%, low nonzero settings stay audible,
and valid v2 values take precedence over conflicting v1 values. An invalid v2
value falls back to v1 when present and the 50% default otherwise. Actions
evidence is pending. The original UAT slider setting and Windows listening
comparison are still pending in [VOL-04](manual/2026-11-02_VOL-04.md).

## Piano volume (issue #228)

2026-11-16 merge verification against main at `1970f43`: lint, TypeScript,
863 Vitest passes (one existing skip, 48 files), 37 contrast pairs and the
production build passed. Chromium 151.0.7922.34 passed deployment, keyboard
layout, audio and VOL-03 volume checks with a local production server
and no database configuration. The build used a temporary Turbopack root
adjustment for the worktree's dependency junction.

2026-11-02, Windows / Node 22.20.0, isolated `feature/228-volume` worktree from
`b1700ee`: lint, TypeScript, **733 Vitest passes** (one existing skip, 38 files),
all 37 contrast pairs and production build passed. Vitest required execution
outside the sandbox after EPERM cache renames. The build temporarily expanded
Turbopack's root to include the existing dependency junction and used network
access for Google Fonts; the repository config is unchanged.

Edge 156.0.4314.58 passed production deployment, keyboard-layout, audio and
count-in-gate checks against port 3229 (fake media, database unconfigured).
`volume.browser.mjs` passed at 48 kHz using all 19 decoded recordings and the
actual output graph helper. Following user listening feedback that soft notes
were too loud with uniform gain, volume now adjusts each voice's velocity math.
C2/C4/C6 at velocity 0.6 gained 6.3613 dB (2.08x) from 100% to 200%; velocity
0.3 gained only 1.27x. Offline unit cases cover 0.1/0.3/0.6/1 strikes (respective
maximum multipliers 1.03/1.27/2.08/4), downward gain and audio-rate held-note mute.
The real BrowserAudio owner/worklet passed parameter delivery, held-note mute
and unmute; original note/MIDI velocity data is unchanged. All 128 pitches with ten coherent
sustain-held voices plus a mixed-register chord stayed below full scale over
the first 1.2 s; worst absolute sample was 0.969187. Both initial mute and
30 ms ramp-to-mute had exact-zero output after settling. Native End/Home/arrows,
reload persistence and 320px page width passed. An earlier -3 dB threshold
iteration exceeded full scale on MIDI 0; final -6 dB threshold passed all cases.
Songs-dialog keyboard control and synchronization back to Home also passed.

The initial uniform-gain preview was rejected by the user for over-amplifying
low-velocity notes. Carl Xu subsequently confirmed the revised preview:
"now it sounds good." This is a qualitative listening pass; device metadata
and individual VOL-04 steps remain pending.

Chromium was attempted outside the sandbox and failed before execution with
`spawn UNKNOWN`; sandbox Edge could not write its profile, so successful Edge
checks ran outside the sandbox. Browser PCM is digital evidence, not a listening
or physical latency result. The compressor has makeup gain/lookahead and may
change loud chord dynamics. Speaker/headphone maximum usability, full-duration
peaks, other sample rates and latency under real CV remain pending in
[VOL-04](manual/2026-11-02_VOL-04.md). No new Actions execution is claimed.

Run the volume browser check with a production server:

```powershell
$env:MAKE_SHIFT_URL = 'http://127.0.0.1:3229'
$env:AUDIO_BROWSER_CHANNEL = 'msedge'
node tests/frontend/volume.browser.mjs
```

## Ordered pedal performances (issue #222)

### PR #253 conflict resolution (2026-11-16)

Merged main at `9c901d3`. The recorder retains pedal ordering and uses the
audio-clock timestamps for Start and Resume. Home retains the volume control
and the pedal capture callback. The PR-06 browser harness now loads the real
volume module and its storage dependency.

Lint, TypeScript, 895 Vitest tests (one existing skip, 49 files), all 37 contrast
pairs and the production build passed on Windows. Chromium 151.0.7922.34 passed
deployment, keyboard layout, audio, pedal replay, volume, metronome and count-in
gate checks. PR-06 measured 48 kHz digital output. The build temporarily expanded
the Turbopack root for the dependency junction. The database was unconfigured.

### PR #253 merge and review verification (2026-11-13)

Merged main at `4a8d2b4`. A delayed callback skips an undispatched strike
after its physical release, including under sustain. A strike that already
sounded can still ring after its release. The reference synth regression
covers both cases in a single delayed callback.

Windows / Node 22.20.0: lint, TypeScript, 864 Vitest passes with one existing
skip, 37 contrast pairs and the production build passed. The local build
temporarily expanded the Turbopack root for the dependency junction.
Chromium 151.0.7922.34 passed deployment, keyboard-layout and audio smoke
checks with fake media and an unconfigured database.
PGlite 0.3.14 applied the migration chain and verified pedal and legacy uploads,
octave fallback, quota rejection, rollback on invalid pedals and RPC grants.
The hosted Supabase migration and live API round trip remain pending.

### Original verification

Carl Xu tested the production implementation at `http://localhost:3222` on
2026-11-02 and confirmed "it works as intended," requesting PR #253 be made
ready for review. [PR-05](manual/2026-11-02_PR-05.md) records this general
functional pass; individual scenarios, device details and measurements were
not supplied. External MIDI import and live database verification remain pending.

2026-11-02, Windows / Node 22.20.0, isolated branch
`feature/222-pedal-recording`: after reconciling main at d6ff155,
763 Vitest cases passed, one existing skip, 39 files. Lint, TypeScript and all 37 contrast pairs passed. Initial sandbox
Vitest cache renames failed before execution; the outside-sandbox suite passed.
Production build passed with Google Fonts access and a temporary Turbopack
root expansion to include the dependency junction. The config was restored;
no root/dependency configuration change is proposed.

The tests cover physical note pairing with separately ordered pedal transitions,
snapshot isolation, pause/stop handling, version/malformed-control rejection and
legacy persistence, mocked API round trips, actual MIDI bytes with separate
repeated-pitch channels, deterministic reference-DSP capture/soft semantics,
bounded long-history seek restoration, stolen-held-voice retirement, interruption,
canceled initialization, idle/retired disposal, same-context playback claims,
source-side stale-token rejection and audio-before-recording UI observation.
PR-01 through PR-04 map individual scopes. The [Frontend CI job](https://github.com/Kakrl/MakeShift/actions/runs/41550485293/job/125636554008)
for head `41a81e5` passed on 2026-11-02 (local date): 763 tests, one existing
skip, lint, types, contrast, build and Chromium 151.0.7922.34 deployment/layout/
audio smoke checks. The job logs list the pedal, owner, API and UI suites.
The manually invoked PR-06 runner is not included in that workflow.

Edge 156.0.4314.58 deployment, keyboard-layout and production audio smoke checks
passed against port 3222 with fake media; database unconfigured. The production
bank decoded all 19 recordings at 48 kHz, using 111,179,616 bytes; the existing
ten-voice peak check reported 0.571588. Chromium was attempted but could not
launch locally (spawn UNKNOWN); CI Chromium execution is verified above. All three smoke checks and PR-06 passed again against the final production build.

The new source-timeline/real-worklet runner PR-06 passed in Edge at 48 kHz.
Sustain/sostenuto retained RMS was 0.004638/0.004954 before pause, exactly zero
after pause/resume into released tails and after stop, and nonzero after seek
to a fresh onset. Old callbacks remained silent and the same context was used.
It loads actual TypeScript modules as data URLs and reuses the actual decoded
sample bank; it does not exercise full-page CV capture or physical speakers.
Run against a production server (PowerShell):

```powershell
$env:MAKE_SHIFT_URL = 'http://127.0.0.1:3222'
$env:AUDIO_BROWSER_CHANNEL = 'msedge'
node tests/frontend/recordedPedals.browser.mjs
```

Apply `20261113000000_recording_pedals.sql` before API deployment. The local
Supabase CLI was unavailable; `npx --no-install supabase db push --linked`
failed resolving the package (ENOTFOUND). Live migration/round trips, external
MIDI-instrument import, detailed camera/audio conditions and physical latency
remain unverified in [PR-05](manual/2026-11-02_PR-05.md), alongside the user-reported
localhost functional pass.
Main reconciliation retains the new metronome and recovery work without changing
their test cases. Edge deployment, layout, audio, PR-06 pedal replay, input-gate,
metronome and recovery browser runners all passed on the combined build.
The general user confirmation does not establish specific hardware compatibility
or physical latency compliance.

## PR #235 main merge (2026-11-02)

Merged main at a205fde into the count-in input gate. Retained the continuous
metronome controller/worklet and its selected-meter clock, standalone playback,
failure isolation and StrictMode behavior. The gate closes before preparation,
opens only after recorder start/resume, clears pedal sources, and preserves
release/repress policy. Count-in preparation failure or interruption restores
free play without capturing muted holds. Retained the stable announcement and
shortened tutorial copy from review.

The page tests now use main's real controller/worklet over simulated transport;
click-continuity and preparation-failure/retry cases replace oscillator-specific
fixtures. The gate browser runner accounts for the reference helper's 50 ms lead
and checks silence before it; that helper is no longer Home's clock. Historical
execution records below retain their original scope.

Windows / Node 22.20.0: lint, TypeScript, 724 Vitest tests (one existing skip),
37 contrast pairs and production Turbopack build passed in an isolated worktree.
The temporary verification config expanded Turbopack root to include the existing
dependency junction and was restored before commit. Edge 156.0.4314.58 deployment,
keyboard-layout, production audio, input-gate and metronome browser checks passed
against port 3236 with fake media. The gate measured exact-zero PCM during both
sustain and sostenuto suppression, with fresh sound afterward and no context
invalidation; the metronome runner retained sample-accurate spacing under UI
load, standalone operation, pause/resume and muted count-in behavior.
Chromium's three required runners were attempted but failed to launch (spawn
UNKNOWN). Database unconfigured; acoustic, real camera, screen-reader and new
Actions execution evidence remain pending.


## PR #235 review verification (2026-11-02)

The count-in live region now keeps one start announcement across beat updates;
the existing recording-controls case observes zero DOM mutations during the
three intermediate beats and retains pause/resume/completion checks. Visible
copy drops the em dash, and the tutorial recording card is shorter. Accepted
note highlights remain enabled through `activePitches`; raw collision coloring
stays disabled during live play so muted held contacts do not appear sounding.

Verified an isolated snapshot of PR head `99bd9fd` plus these review changes,
because concurrent work was editing the shared checkout. Windows / Node 22.20.0:
lint, TypeScript, 696 Vitest tests (one existing skip), all 37 contrast pairs
and production Turbopack build passed. The temporary build expanded only its
Turbopack root to include the dependency junction; no repository build config
change is proposed. Edge 156.0.4314.58 deployment, keyboard-layout and audio
browser checks passed against port 3235 with fake media; database unconfigured.
Chromium was attempted for all three but failed to launch (`spawn UNKNOWN`).
Real screen-reader and physical camera/audio verification remain pending;
stable DOM content is not a screen-reader listening test. Actions pending.

## Count-in input gate (issue #205)

2026-10-27, Windows / Node 22.20.0, branch
`feature/205-count-in-input-gate`: full Vitest **696 passed**, one existing
frame-loss skip, 36 files. Lint, TypeScript, all 37 contrast pairs and production
build passed. Vitest needed outside-sandbox execution after EPERM cache renames;
build needed network access for the configured Google Fonts.

Start/resume gate notes and positive pedal activation synchronously before
startup/first beat. Entry retires accepted feedback/history and clears voices,
pedal tails and captures without invalidating the live session. Physical
identities and sequence validation continue; suppressed releases retire them.
The final complete meter callback drains history, opens/resumes the recorder,
then opens input. Equal timestamps are eligible only if delivered after opening;
earlier observations and held identities stay suppressed until release. The home
page never captures held notes at that boundary. Tests revise former count-in
free-play and resumed-held-capture expectations; cover every requested 120 BPM
meter, 20 BPM 1/1 and 300 BPM 32/32 extrema, taps on every start beat, holds across resume, cancellation at
0/500/1000/1500/1999 ms on both paths, zero gated MIDI-export notes, and free play
outside count-in. Existing startup/Stop/background/interruption/navigation and
stale-callback cases passed, including count-in AudioContext construction failure. Hold/Toggle UI tests require keyup and a fresh press
after inactive count-in keydown.

Edge 156.0.4314.42 deployment, keyboard-layout and production audio checks
passed against a temporary port 3235 production server with fake media.
`countInGate.browser.mjs` passed using actual owner/session/sink source modules,
the production worklet and decoded stereo sample bank at 48 kHz: sustain and
sostenuto retained tails were nonzero before entry, exactly zero while gated,
and nonzero on a fresh press afterward. Each case independently rendered all
four scheduled metronome clicks; zero owner invalidations and the same context.
The runner transpiles source modules into data URLs and reuses the decoded bank;
it does not test full-page camera interaction or physical speakers. Run with
a production server:

```powershell
$env:MAKE_SHIFT_URL = 'http://127.0.0.1:3235'
$env:AUDIO_BROWSER_CHANNEL = 'msedge'
node tests/frontend/countInGate.browser.mjs
```

All four browser runners were attempted with Chromium but failed before
execution (`spawn UNKNOWN`); Chromium remains pending. Database unconfigured.
Human camera/audio, physical pedals, screen reader and MIDI-import checks
remain pending in [CI-04](manual/2026-10-27_CI-04.md). No physical accuracy or
latency pass and no new Actions execution is claimed.

This branch builds on the existing unmerged #207/#232 scheduler commit
`4cbc67c` in PR #233. The #205 draft targets main and depends on #233;
its dependency commit remains visible until that PR merges.

## PR #233 main reconciliation (2026-11-02)

Merged main at 65bb20f into the configurable-meter PR. Retained main's separate
continuous metronome worklet, failure isolation, default-off toggle and
pre-calibration playback. Extended its controller/processor to support meter
numerators through 32 and denominator-note intervals at quarter-note BPM.
Recording start/resume snapshots the selected meter; tempo/meter persist and
remain locked during a take. Kept the reviewed label, chevron and error spacing.
The original oscillator helper remains reference-only; Home uses worklet beat
and completion notifications. No per-click React timer or past-currentTime
oscillator start remains in the live count-in path.

Windows / Node 22.20.0: full Vitest 708 passed, one existing frame-loss skip,
37 files. Lint, TypeScript, 37 contrast pairs and production Turbopack build
passed. The isolated checkout needed a temporary filesystem-root override for
its dependency junction; the configuration was restored after building.
New processor regressions verify exact selected-meter frames and completion for
4/4, 3/4, 6/8, 7/8, 2/2 and 32/32. Page tests retain meter across start/resume
alongside main's metronome lifecycle/failure regressions.
Edge 156.0.4314.58 deployment, keyboard-layout, production audio and 320px meter
browser checks passed with fake media. Database unconfigured; hosted migration,
physical camera/speaker timing and new Actions execution remain pending.

The real-worklet metronome browser runner also passed: standalone Home toggle
and mute with camera denied, beat spacing within one sample during a 1.8 s
UI stall, pause silence, resume/muted count-in, and cleanup/reuse.


## PR #233 review follow-up (2026-11-02)

Isolated PR head `4cbc67c`, Windows / Node 22.20.0: Vitest 681 passed,
one existing skip (36 files); lint, TypeScript and all 37 contrast pairs passed.
Updated numerator queries use its explicit accessible name. Audible count-in
regressions assert a 50 ms audio lead and matching recording completion deadline.
Edge 156.0.4314.58 offline rendering at 48 kHz confirms silence for the first
2400 samples, equal denominator-beat spacing and silent cancellation.

Production Turbopack build passed with a temporary filesystem-root override
covering the shared dependency junction; committed Next configuration is unchanged.
The initial normal build rejected that junction; webpack fallback lacked the
Turbopack-only fs alias. Edge deployment, keyboard-layout, production audio and
320px meter browser runners passed against port 3233 with fake media.
Database was unconfigured; hosted migration and live round trips, physical
listening/camera timing and new Actions execution remain pending.
Supabase CLI lookup failed with npm ENOTFOUND; no hosted migration was applied.


## Count-in timing correction (issue #232, 2026-10-27)

The user heard swung/unequal count-in intervals on localhost. Code audit found
that each immediate click waited for a React effect after the previous timer;
CV/render delays could move clicks and compound drift. The earlier deterministic
meter tests did not model delayed UI callbacks. The bounded measure now schedules
all oscillators once at fixed AudioContext times. A monotonic origin anchors the
visual/completion deadlines; late callbacks skip stale display beats instead of
shifting later deadlines. Recording starts when the final deadline is handled,
never early; severe main-thread stalls may still delay capture and are not backdated.
The audio context must resume before scheduling; canceled resume promises do nothing.

Windows / Node 22.20.0: all 681 Vitest cases passed (one existing skip,
36 files), lint, TypeScript, 37 contrast pairs and production build passed.
New scheduler cases check all five timing examples plus 32/32, accents,
fixed timestamps despite UI clock progress, idempotent cancellation, completed
node cleanup and partial scheduling failure. Integration cases check a callback
100 ms late without shifting subsequent boundaries; Stop/interruption/pagehide
cancel every queued click and a canceled audio-resume promise cannot restart.

Edge 156.0.4314.42 rendered the actual TypeScript scheduler through Web Audio
OfflineAudioContext at 48 kHz. Every click-onset difference was exactly 24000
samples (4/4, 3/4), 12000 (6/8, 7/8) or 48000 (2/2) at 120 BPM; canceled measures
rendered silence. Run `AUDIO_BROWSER_CHANNEL=msedge node tests/frontend/countIn.browser.mjs`
with shell-appropriate environment syntax. This standalone runner is manual,
not CI. Digital rendering does not verify live-CV worklet deadlines or speakers.
[User listening report and retest procedure](manual/2026-10-27_232-count-in.md)
record the initial failure; physical retest and new Actions execution are pending.
On the rebuilt fix, Edge 156 deployment, keyboard-layout and production audio
smoke checks passed against a temporary port 3230 server with fake media;
Chromium was attempted for all three but failed to spawn (UNKNOWN), so its
execution remains pending. Database unconfigured. The temporary server and
the user-facing port 3000 server were stopped after verification.


## Configurable meter verification (issue #207)

2026-10-27, Windows, Node 22.20.0, branch
`feature/207-configurable-meter`: full Vitest passed (668 passed, one existing skip, 35 files),
including deterministic 120 BPM 4/4, 3/4, 6/8, 7/8 and 2/2 start/resume
boundaries, muted count-ins, accent generation through a mocked AudioContext,
locked settings, draft/commit/error/reload and legacy/corrupt meter recovery.
Real MIDI byte parsing verifies tick-zero 7/8 and legacy 4/4 metadata while
retaining exact expected note ticks, pitch and velocity. Local-library snapshots
and mocked upload/list/read preserve meter; invalid uploads never query the DB.

Lint, TypeScript, all 37 contrast pairs and production build passed. The initial
sandbox suite could not rename Vitest cache files (EPERM); the outside-sandbox
rerun executed successfully. Build required outside-sandbox Google Fonts access.
Chromium deployment/layout/audio checks were attempted but failed to spawn
(`spawn UNKNOWN`); their execution remains pending. Edge 156.0.4314.42 fallback
deployment, keyboard-layout and production audio checks passed with fake media.
The 320px meter browser runner passed maximum 32/32 editing, Tab focus,
invalid-draft explanation, no horizontal page overflow and persisted reload.
Run it with `MAKE_SHIFT_URL=... BROWSER_CHANNEL=msedge node tests/frontend/meter.browser.mjs`
(PowerShell environment syntax differs). It is not invoked by CI.

Supabase CLI is not installed locally. `npx supabase db push --linked` failed
fetching the package (ENOTFOUND); the no-install attempt confirmed it is absent.
The database was unconfigured during browser checks: migration application and
live shared-recording round trips remain pending. Apply the new migration before
API deployment. CI execution, real audio/camera and the 32-beat live overlay
remain unverified; [manual procedure](manual/2026-10-27_METER-04.md) is prepared,
not executed. No physical latency or listening-quality pass is claimed.


## PR #219 integration and uniform volume (2026-10-26)

Merged current main while retaining sampler documentation and the MIDI, tempo
and pedal records. Production sampled notes gain a uniform +6 dB after the
existing normalization and bass curve, with a fixed +/-0.95 overload clamp.
Sampler sustain, sostenuto and soft onset gain preserve the new pedal controls;
soft does not synthesize a different recorded hammer timbre. Added all-pitch
gain-ratio and sampled-pedal lifecycle regressions. Windows / Node 22.20.0 local verification: lint, TypeScript, 37 contrast pairs,
production build and full Vitest passed (602 passed, one existing skip, 33 files).
The first all-pitch regression timed out while repeatedly preparing banks;
reusing the same immutable bank removed redundant setup and the full rerun passed.
Edge 156.0.4314.42 deployment, keyboard-layout and production audio runners
passed with fake media against port 3219. All 19 actual recordings decoded at
48 kHz; all-pitch coherent ten-voice output peaked at 0.571588 in each pitch's
first 500 ms, below the safety ceiling. Offline registers, recovery, navigation
cleanup and zero per-note requests passed. Readiness took 1052 ms in one run.
Chromium runners were all attempted but failed before execution (spawn UNKNOWN).
Database unconfigured. Physical listening and live-CV performance remain
unverified; Actions execution pending.


## Sampled production piano verification (issue #210)

The live renderer now preloads 19 attributed stereo Salamander recordings and
uses the selected +6 dB bass curve with RMS normalization. Carl Xu preferred
that sampled sound in the local matched-velocity prototype; the +4 dB modal
experiment was rejected and is not shipped. Historical modal/sine results below
remain scoped to their original renderers.

Follow-up: full live velocity now requires 4 instead of 8 palm lengths/s.
Moderate 2 palm lengths/s motion maps to about 0.543 rather than 0.36 (MIDI 54
instead of 36); the soft/noise floor, onset latch and maximum sample gain stay
the same. The estimator-to-sampled-output and recording regressions cover this
more responsive mapping; physical listening of the new threshold is pending.

New sampler/preparation/asset/loader regressions and expanded owner/browser
checks cover stereo, gain/headroom, velocity/pitch, identities, release/stealing,
loading/readiness/cancellation/retry, offline playing and cleanup. See the
[dated listening/verification record](manual/2026-10-19_210-register-balance.md)
for actual results, memory/startup measurements and remaining hardware gaps.

## Manual MIDI export verification (issue #107, 2026-10-17)

Harry Deng reports completing normal calibration, recording a C3-C4 scale,
stopping and downloading Cmaj.mid on Windows 11 using localhost development
mode. REAPER 7.82 imported and played the file successfully. Independent
comparison with the captured Cmaj data matched all 15 exported notes, including
seven unintended detections during hand movement to Stop. Pitch, converted
velocity, and rounded start/end ticks match exactly; maximum duration rounding
difference is 3.675 ms at 120 BPM/128 PPQ. No unclosed notes were found.

[Manual report and evidence](manual/2026-10-17_4.2.3.md) distinguish successful
export from detection accuracy, initial readiness delay, quiet low-note output,
unconfirmed exact device checkout, and omitted intentional manual chord test.
Reviewer sign-off is pending. No application code or test implementation changed.


## Piano timbre verification (issue #175)

CI timeout follow-up 2026-10-14: the [frontend job at e6de2fa](https://github.com/Kakrl/MakeShift/actions/runs/38662133296/job/116185643600)
failed when the combined three-rate rapid-retrigger case took 5058 ms against
Vitest's default 5000 ms timeout; no assertion failure was reported. Each rate
now runs as a separate case with a 15000 ms offline-test timeout. The same
999 presses per rate, malformed-event checks and reset checks are retained;
this timeout is not a real-time DSP performance threshold. Local full-suite
verification after integrating the updated PR branch passed 510 cases across
26 files with one existing skip;
all fourteen piano-modal cases passed. New Actions execution is pending.

PR #202 review follow-up, local execution 2026-10-14 on the same Windows/Node
host: equal effective cutoff endpoints now use a fixed filter and zero pitch
tracking. The regression checks every pitch preset, constant filter coefficients,
finite nonzero held output, release and retirement at 8/48/96 kHz. All twelve
piano-modal cases passed; the full suite passed 500 cases across 25 files with
one existing skip. Lint, TypeScript, all 37 contrast pairs and the normal
Turbopack production build passed. Deployment, keyboard-layout and audio browser
checks passed in headless Edge 155.0.4283.45 with fake media; soft/loud graph RMS
was approximately 0.003739/0.010006. Audible hardware was not measured by these
runners. Chromium and new Actions execution evidence remain pending.

Local execution 2026-10-13 on Windows 10.0.26200, Node 22.20.0,
Vitest 4.1.11. The default production DSP now has decaying modal piano voices;
explicit legacy mode retains the sine/ADSR baseline. Existing pitch-only
zero-crossing oracles intentionally remain baseline regressions, while
pianoTimbre.test.ts covers the new default with spectral and state checks.
The velocity estimator DSP test now asserts stronger fast strikes rather
than the exact sine amplitude ratio because velocity also changes timbre.

Frontend lint, TypeScript, 37 contrast pairs and production build passed.
The final full suite passed **495 cases across 25 files**, including eleven
piano-modal cases. Production audio,
deployment and keyboard-layout checks passed against port 3175 in headless
Edge 155.0.4283.45 with fake media. Soft/loud piano graph RMS was approximately
0.003707/0.010006; Stop, suspension/re-enable and navigation cleanup passed.
Chromium could not launch (`spawn UNKNOWN`), so its local result remains pending.
Database was unconfigured. The browser threshold changes account for decaying,
normalized timbre; they establish output presence, not acoustic quality.

The paired synchronous browser DSP benchmark covered 44.1/48/96 kHz single
notes, chords and rapid stealing; see [the complete timing table and limits](../docs/performance.md#piano-paired-dsp-profile-175-2026-10-13).
Real AudioWorklet deadline/dropout stress with simultaneous live CV remains
pending. The provisional 16-sample control interval has no listening-quality
pass claim for that interval. Carl Xu reported on 2026-10-13 that the piano
sounds good and responds swiftly: a qualitative user-reported listening pass.
The [listening/reference report](manual/2026-10-13_PT-03.md) is PARTIAL;
individual structured steps, reference comparison and exact listening environment
remain pending. Physical latency/dynamics remain
unverified. Existing CI invokes Vitest and the three production browser runners;
new Actions execution evidence is pending. The paired profile runs manually.
## Piano-sheet verification (issue #187)

Local Windows execution on 2026-10-13, Python 3.12.14, reportlab 4.4.9,
OpenCV 5.0.0, pypdf 6.10.0, Pillow 12.3.0, NumPy 2.5.4 and pytest 9.1.1:
five rendered-PDF cases passed in `tests/python/test_piano_sheets.py`.
The full Python suite passed (30 cases), Ruff passed for `backend/src`,
`tests` and the generator, and mypy passed for the five backend source files.
They check deterministic committed assets, Letter dimensions, actual-size
key boundaries, zero-left-margin extension, 18 mm canonical marker payloads
and orientation, 3 mm quiet rings, and two-/three-sheet opaque overlaps.
OpenCV detects exactly IDs 0-3 on each assembly; interior marker footprints
are entirely white after overlap. Both final pages were rendered with Poppler
and visually inspected. Physical printing and webcam detection remain pending.

Install `tests/python/piano_sheet_requirements.txt` and Poppler on PATH to
run these optional checks. Missing tools skip explicitly. CI discovers the
test file through pytest but does not install the optional PDF toolchain;
no CI execution pass is claimed. See [printing/trim instructions](../docs/piano_sheet.md).
## Calibration workflow

Local macOS execution on 2026-10-11, Node 24.2.0, Vitest 4.1.11:

- All 481 tests across 23 files passed; all 15 calibration workflow tests passed.
- Frontend lint, TypeScript, all 37 contrast pairs and production build passed.
- The five-step wizard goes from paper alignment directly to five depth
  captures for each hand. Each position requires the corresponding detected
  hand, and the final capture supplies the required rest landmarks. Legacy hover samples remain
  accepted but are optional and are not written by new calibration captures.
- Real camera/printed-sheet verification remains unverified.

### Hand-detector recovery follow-up (2026-10-14)

Local macOS execution, Node 24.2.0, Vitest 4.1.11:

- `cd frontend && npx vitest run ../tests/frontend/calibrationWorkflow.test.tsx`:
  **16 tests passed**, including failed hand-detector initialization followed
  by Reload and successful readiness. The error and retry control are shown in
  depth step 4; capture stays disabled until the detector is ready.
- Targeted ESLint checks for `frontend/src/app/calibration/page.tsx` and
  `tests/frontend/calibrationWorkflow.test.tsx` passed. `git diff --check`
  passed.
- Full frontend suite, build, Actions execution and real camera verification
  were not run for this follow-up.

## Finger-speed velocity verification (issue #28)

Local Windows execution on 2026-10-07, Node 22.20.0, Vitest 4.1.11,
on `feature/28-browser-piano-integration-followup`:

- All 481 tests across 23 files passed, including 20 `fingerVelocity.test.ts`
  cases and 24 recording-control cases. Frontend lint, TypeScript, all 37
  contrast pairs and production build passed.
- Estimator fixtures cover stationary/noisy motion, monotonic mapping,
  timestamp/frame-rate and image-aspect correction, palm scale/translation,
  optional depth, finite fallback, peak expiry/consumption, bounded history,
  duplicate frames, source/time/gap/reset/invalid data, and pipeline latch/loss.
  A simulated shadow worker confirms a press 50 ms after the motion sample,
  retains the recent peak and rejects its result after reset.
- Real coordinator/overlay integration with synthetic landmarks sends
  velocities 0.36 and 1 to a chord's audio calls and records 36 and 100, with
  matching 40 ms durations. Two simultaneous fingers on one key use the
  stronger onset; held motion does not retrigger or rescale it. Missing palm
  data gives velocity 0.2 (20 in MIDI), replacing old fixed-0.8 expectations.
- The production DSP offline RMS ratio for estimated slow/fast input is 0.36
  (about 8.87 dB difference). This is software amplitude evidence, not the
  ten-trial physical dynamics test 2.4.2 or a user-volume-control check.
- Production audio, keyboard-layout and deployment checks passed in Edge
  154.0.4258.62 on port 3128 with fake media. Audio RMS/suspension/navigation,
  persisted layout controls, camera denial/retry/loss/recovery, five assets/pages
  and three local-play rounds with no note requests passed. Database was
  unconfigured. Chromium remains unavailable locally (`spawn UNKNOWN`).
- Existing CI invokes these Vitest tests; Actions execution for this change is
  pending. Physical dynamics tuning and audible hardware remain unverified.

## Direct contact delivery verification (issue #28)

Local Windows execution on 2026-10-07, Node 22.20.0, Vitest 4.1.11,
branch `feature/28-browser-piano-integration-followup`, based on `b46f342`:

- The new `recordingControls.test.tsx` case sends a chord, a hold, an empty
  frame and a repress within one React batch. Audio dispatch precedes commit;
  the completed take retains both pitches, velocities, 40 ms initial durations
  and 60 ms repress durations. Against the original coordinator it failed:
  expected two audio calls before commit, received zero.
- Frontend lint and TypeScript passed; all 459 Vitest tests across 22 files,
  all 37 contrast pairs and production build passed. All 22 recording-control
  cases passed. The existing frontend CI workflow invokes Vitest; new-regression
  Actions execution evidence is pending.
- Chromium runners could not launch (`spawn UNKNOWN`). Production audio,
  keyboard-layout and deployment checks passed in Edge 154.0.4258.62 with fake
  media on port 3128. Audio rendering/suspension/navigation, layout persistence,
  camera denial/retry/loss/recovery, five assets/pages and three local-play
  rounds with zero note requests passed. Database was unconfigured.
- Real-camera contact, velocity sensing, audible hardware and physical latency/
  accuracy remain unverified. Keep #28 open pending #30/#39 and
  [physical follow-up](manual/2026-10-07_2.1.2.md).

### Finger-owned key output (issue #181)

Local macOS execution on 2026-10-14, Node 24.2.0, Vitest 4.1.11:

- `cd frontend && npx vitest run ../tests/frontend/recordingControls.test.tsx`:
  **26 passed, one existing case skipped**. New cases cover one key for a
  fingertip overlapping adjacent polygons, output changing when one finger
  moves to another key, and a shared key releasing only after its last finger
  leaves.
- Targeted ESLint passed for `MarkerTrackingOverlay.tsx` and
  `recordingControls.test.tsx`; TypeScript passed with
  `cd frontend && npx tsc --noEmit`.
- The integration fixture uses simulated camera landmarks and mocked audio.
  Gray-boundary switching remains for Step 3; this verifies output wiring and
  key aggregation only.

## PR #177 main reconciliation and PDF relocation

Local Windows execution on 2026-10-06 after merging main `5f26515` into
`feature/36-octave-layouts`: retained main's MIDI export fixes, recording-state
announcements, tests and RCA documentation alongside the octave/calibration work.
Both conflict-side recording-control cases remain active.

Frontend lint, TypeScript, all 454 Vitest tests across 22 files, all 18 contrast
pairs and production build passed. Production deployment, keyboard-layout,
audio and MIDI browser checks passed in Edge 154.0.4258.53 against port 3177
with fake media. Physical camera, printer and audible hardware remain unverified;
Actions execution for this merge remains pending.

Moved both piano-sheet PDFs into `docs/`, updated links and generator destination,
and removed `output/`. Regeneration produced byte-identical PDFs and did not
recreate `output/`. Python Ruff, mypy and pytest could not run because those
modules are absent in the available Python runtimes; no Python-suite pass is claimed.

## PR #177 final depth capture recovery

Jadden's [review](https://github.com/Kakrl/MakeShift/pull/177#discussion_r4201139161)
identified a Medium defect: a final sheet-check exception removed capture and
Next controls. Going back and repeating hover/depth was the workaround.
The catch now resets the collector/index while retaining hover. Inventory
6.2.3 includes a regression that hides a marker at final capture, checks retry
availability and blocked advancement, then recaptures all five positions and
verifies both saved models and navigation.

Local Windows execution on 2026-10-06: 15 calibration workflow cases and all
452 Vitest tests across 21 files passed. Lint, TypeScript, all 18 contrast
pairs and production build passed. Production deployment, keyboard-layout
and audio browser checks passed in Edge 154.0.4258.53 with fake camera
on port 3100; audible hardware was not measured. New-regression CI and physical camera
verification remain pending. The Medium defect is tracked in
[#178](https://github.com/Kakrl/MakeShift/issues/178), fixed by PR #177.

## Key gray boundary geometry (issue #181)

Local macOS execution on 2026-10-14, Node 24.2.0, Vitest 4.1.11:

- `cd frontend && npx vitest run ../tests/frontend/keyBoundary.test.ts`:
  **7 tests passed**. Coverage includes interior/boundary/outside points,
  width scaling, shared edges, invalid points, and usable interiors for one,
  two and three octaves.
- Targeted ESLint passed for `collision.ts` and `keyBoundary.test.ts`.
- This checks synthetic projected geometry only. Camera behavior and the
  selected 15% gray-band width have not been physically evaluated.

### Live gray-boundary contact verification (issue #181)

Local macOS execution on 2026-10-14, Node 24.2.0, Vitest 4.1.11:

- `cd frontend && npx vitest run ../tests/frontend/liveContactPipeline.test.ts ../tests/frontend/recordingControls.test.tsx ../tests/frontend/fingerState.test.ts`:
  **39 passed, one existing case skipped** across three files.
- The pipeline cases verify that a pressed finger keeps its key while moving
  through the gray band, survives jitter across the shared edge, switches after
  entering the next key's interior, and does not lock a key while hovering.
- Targeted ESLint and TypeScript passed. Geometry and camera observations are
  synthetic; physical camera behavior remains pending.
- Frontend checks on this change also passed: `npm run lint`, `npx tsc --noEmit`,
  the full `npx vitest run` suite (**525 passed, one skipped across 28 files**),
  `npm run test:contrast` (**37 pairs passed**), and `npm run build` (Next.js
  production build completed). The build needed network access to fetch Google
  Fonts. No physical camera test was run.

Review follow-up on 2026-10-24, targeted Vitest run:

- `cd frontend && npx vitest run ../tests/frontend/liveContactPipeline.test.ts`:
  **3 tests passed**. A new press at x=105 in adjacent 0–100 and 100–200
  polygons has tolerance candidates `[0, 1]`, exact containment `[1]`, and is
  assigned key 1. This remains synthetic geometry; physical camera behavior
  is pending.

## Home starting note verification (issue #288)

2026-12-02, Windows, production build based on `c444c7a`. The Home test
changes Lowest C on an existing calibrated session. It checks that the saved
bytes stay identical, audio stays ready, held notes do not retrigger, the new
black-key pitch reaches audio and feedback, and a new take records the selected
pitch. The selector stays locked during count-in, recording and pause.
A preference change arriving from another tab is applied when the take ends.
Completed recordings retain their pitches. An active Play Along round ends
when the range changes.

The Chromium keyboard-layout check verifies the selector on Home at desktop
and 320 px, reload persistence, MIDI bounds, saved calibration preservation,
and invalidation on a physical paper-count change. The session and calibration
tests also check stale-frame rejection, fresh presses, preserved reference
capture and unchanged camera and paper geometry requirements. Live camera and
speaker behavior remain outside the software fixture evidence.

Lint, TypeScript, 966 Vitest tests, all 40 contrast checks and the production
build passed. Chromium passed the keyboard-layout, deployment and audio
checks on the local production server.

### PR #324 review verification

2026-12-04, Windows / Node 22.20.0, after merging main at `f9ad034`:
lint, TypeScript, 971 Vitest tests, all 42 contrast checks and the production
build passed. Edge passed deployment, keyboard layout, audio and synthetic
Vision replay. The production tutorial displayed both the Lowest C
instruction and the striped-rectangle wording.

## Octave layout and calibration verification (issues #36 and #162)

Local Windows 11 Home 10.0.26200, Node 22.20.0, Vitest 4.1.11 execution on
2026-10-06, branch `feature/36-octave-layouts`, based on main `856eef9`:

- Full Vitest suite: **451 passed**, across 21 files, with no expected failures.
- Inventory 1.2.1/1.3.1: every white key in all 27 supported starting-C/octave
  combinations (391 pitch cases) reaches the real DSP, audio adapter, recorder
  and feedback. A two-second 48 kHz offline render checks frequency using
  positive zero crossings over its final second (error below 1.1 Hz).
  This verifies software pitch, not physical sound or black-key contact mapping.
- `keyboardLayout.test.ts`: physical 23.5 mm key pitch, 8/15/22 hit regions,
  overlap/marker proportions, all MIDI bounds, invalid inputs and unchanged
  full range under explicit paper-fit override. These are synthetic points.
- `calibrationWorkflow.test.tsx`: 15 passing cases cover the five-step wizard
  and its five depth buttons; complete rest landmarks and both records are
  saved before navigation. Missing hands/markers and storage failures block
  completion. There is no separate hover capture step.
  One/two/three-octave selection, starting-C bounds, override and invalidation
  are covered. The old five `it.fails` cases are restored as normal regressions.
- Live-session/real-overlay fixtures verify immediate held-note release,
  interrupted startup, stale producer rejection and recalibrated two/three-
  octave geometry/pitches. Contact techniques and hardware are mocked.
- Frontend lint, TypeScript, 18 contrast pairs and production build passed.
- PDF vector measurements, marker payload/quiet-zone pixels, deterministic
  regeneration and simulated sheet overlaps passed; both pages were rendered
  with Poppler and visually reviewed. Physical printer/camera checks are pending.

Production browser checks passed using Microsoft Edge 154.0.4258.53 with fake
media against `npm start -- -p 3100`: `test:keyboard-layout-browser` verified all
three persisted layouts, reload, warning/override, invalidation and MIDI bounds;
`test:deployment` verified five assets/pages, camera denial/retry/loss/recovery
and three local-play rounds with no per-note network; `test:audio-browser`
verified production DSP loading, output RMS, suspension recovery and navigation
cleanup. Set `MAKE_SHIFT_URL=http://127.0.0.1:3100`, `BROWSER_CHANNEL=msedge`
for layout/deployment and `AUDIO_BROWSER_CHANNEL=msedge` for audio.
Downloaded Chromium 151.0.7922.34 failed to launch locally (`spawn UNKNOWN`),
so its local checks are unverified; CI uses Chromium. Python 3.12.10 Ruff/mypy
and all 25 pytest cases passed; generator Ruff and 18 RCA automation cases passed.
CI at `2d7698a` passed on 2026-10-06: [Frontend job log](https://github.com/Kakrl/MakeShift/actions/runs/37531834854/job/112502867295)
records all 451 tests, lint/types/contrast/build and all three production browser
checks in Chromium 151.0.7922.34 on Ubuntu. [Python tests](https://github.com/Kakrl/MakeShift/actions/runs/37531834799/job/112502867677),
[lint](https://github.com/Kakrl/MakeShift/actions/runs/37531834858/job/112502867866),
[RCA automation](https://github.com/Kakrl/MakeShift/actions/runs/37531834865/job/112502867581)
and [RCA requirements](https://github.com/Kakrl/MakeShift/actions/runs/37531868674/job/112502989054)
also passed. These logs verify software execution, not physical hardware.
Manual system test 1.2.2 records physical limitations in
[the configuration workflow report](manual/2026-10-06_1.2.2.md).

The #162 root cause is replacing the reachable fifth-step countdown with depth
buttons without creating the validated primary result from those buttons,
combined with navigation/legacy writes before validation. Final depth capture
now creates the result, completion retains its model, and saving precedes
navigation. RCA publication is left to merge automation.

## Recording lifecycle and export verification (issue #88)

PR #173 review follow-up, local Windows execution on 2026-10-06,
Node 22.20.0, based on `852a10e`: removed the redundant constructor tick
argument while retaining the post-construction tick-zero workaround, and
documented the React recording-state snapshot with lazy initialization.
Lint, TypeScript, all 18 contrast pairs and production build passed;
Vitest reported 344 passed and the same 5 expected D21 failures.
Existing real-writer chord/timeline and recording-control regressions passed.
Production checks against `npm start -- -p 3173` passed in Edge
154.0.4258.53: MIDI exact bytes/downloads/reload/rename/delete,
deployment assets/camera recovery/local playing, and audio output,
suspension recovery/navigation cleanup. Chromium failed to launch locally
(`spawn UNKNOWN`); `test:keyboard-layout-browser` is absent on this PR branch.
Browser inputs were synthetic; physical hardware and Actions execution for
this follow-up remain unverified. No test implementations changed.

Local Windows execution on 2026-10-05, Node 22.20.0 and Vitest 4.1.11,
branch `fix/88-midi-recording-export`, based on `8c9d33d`:

- Full Vitest suite: 344 passed and 5 expected failures (existing D21),
  across 20 files. The real-writer regression failed before the fix: the second
  origin chord note started at tick 128 instead of tick 0.
- `recordingExport.test.ts` independently reads actual exported MIDI bytes:
  header/track lengths, resolution, tempo, pitches, velocities, absolute note
  times, chord alignment, release before rearticulation, split held notes,
  pause exclusion, stop closure, rejected stopped writes and independent takes.
  It uses a deterministic fixture and a fake download anchor, not a browser.
- `recordingControls.test.tsx` covers accessible announcements through initial
  count-in, capture, pause, resume count-in and completion with mocked hardware.
- These tests run through Vitest in `frontend-ci.yml`; Actions evidence is
  pending. Seeded random streams and physical recording remain unverified.
- Final frontend lint, TypeScript, 18 contrast pairs and production build
  passed. Playwright Chromium 151.0.7922.34 passed production MIDI downloads
  with exact bytes and library reload/rename/delete, deployment recovery/assets
  and audio suspension/navigation checks. Browser camera/audio are synthetic;
  audible hardware was not measured.

Issue #88's RCA is included in [PR #173](https://github.com/Kakrl/MakeShift/pull/173)
and the RCA log below. The PR targets main from the main repository's branch
at the user's explicit request; it does not use a personal fork.
The root cause of the newly exposed chord error is midi-writer-js's constructor
using a truthiness check for tick zero; prior writer mocks and a single-note
browser fixture could not expose it. Export now explicitly assigns every note's
absolute tick after construction and resolves the explicit-event merge before
serialization so the file contains a single end-of-track marker. The strict
reader rejects trailing events after that marker. Keep real-writer lifecycle
parsing in CI.
The original D2 came from UI controls changing React state without recorder or
download calls; the existing shared-event wiring and library download implement
that behavior. D11 came from retaining the writable track after Stop; the
instance recorder's stopped-state guards prevent later input from changing it.

This directory holds MakeShift's verification tests and their documentation:
the test inventory, manual test reports, known defects, and root cause
analyses (RCAs).

## Where Test Documentation Lives

| Document | Location |
| :--- | :--- |
| Verification Test Inventory | [`verification_test_inventory.md`](verification_test_inventory.md) |
| Manual test template | [`manual/manual_test_template.md`](manual/manual_test_template.md) |
| Manual test reports | `manual/YYYY-MM-DD_<test-case-id>.md` |
| Defect report template | [`.github/ISSUE_TEMPLATE/defect_report.yml`](../.github/ISSUE_TEMPLATE/defect_report.yml) |
| Defect reports and RCAs | GitHub issues labeled `bug`. RCAs are posted as comments on the defect issue |
| Known defects and RCA log | This file |
| V&V plan, SDP, design | [`docs/`](../docs) |

**Why here.** `tests/` already holds the test code (GoogleTest suites, the
contrast audit, pytest), so the inventory and reports sit next to the tests
they describe. A PR that adds a test can update its inventory row in the same
directory. `docs/` stays for planning documents (SDP, V&V plan, design) that
change once per milestone, and `tests/` holds records that change every
sprint. The defect template has to live in `.github/ISSUE_TEMPLATE/` because
GitHub only reads templates from there. RCAs stay on the defect issue so the
analysis, fix PR, and discussion are in one place, and the log below indexes
them.

## Layout

```text
tests/
├── README.md
├── verification_test_inventory.md
├── audio/
│   ├── test_audio.cpp                # PortAudio lifecycle
│   └── test_audio_events.cpp         # rendering, polyphony, SPSC queue
├── automation/
│   └── rca.test.cjs                  # repository-process regression tests
├── frontend/
│   ├── performanceMetrics.test.ts # aggregation, clocks, bounds and overhead
│   ├── performanceResources.test.tsx # CameraProvider lifecycle
│   ├── performanceMetrics.browser.mjs # profiles and paired overhead
│   ├── fingerState.test.ts           # per-finger contact state transitions
│   ├── liveContactPipeline.test.ts   # active key ownership and gray-band switching
│   ├── fingerVelocity.test.ts        # normalized speed, onset latch and DSP response
│   ├── cvVideoEvaluation.test.ts     # sidecar, calibration, matching and replay core
│   ├── cvVideoReplay.browser.mjs     # Playwright clip replay through production CV
│   ├── browserAudio.test.ts      # production DSP offline rendering
│   ├── browserAudioLifecycle.test.ts # browser owner mocks
│   ├── browserAudio.browser.mjs  # production browser graph check
│   ├── cameraLayout.browser.mjs  # home camera feed 16:9 across viewports
│   ├── deployment.browser.mjs    # production assets, camera recovery, offline playing
│   ├── uiNavigation.selenium.mjs # Selenium control visibility, tab position, keyboard clearance, docs and calibration nav
│   ├── accessibility.selenium.mjs # Selenium axe-core contrast, viewport and 200% zoom checks
│   ├── sampledPiano.test.ts         # sample bank, stereo renderer, assets and loader
│   ├── homePage.test.ts              # home page modals and overlays (jsdom)
│   ├── supabaseHealth.test.ts    # /api/health database check
│   ├── noteEvents.test.ts            # shared event validation, sessions and clocks
│   ├── playbackTimeline.test.ts      # recording playback clock and lifecycle
│   ├── midiUtils.test.ts             # MIDI unit tests
│   └── check-contrast.mjs            # theme token contrast audit
├── python/
│   ├── latency_estimate.py          # software latency estimator
│   ├── latency_estimate.example.json # metadata and explicit allowances
│   ├── test_latency_estimate.py     # synthetic estimator regression cases
│   ├── latency_profile.fixture.json # synthetic diagnostics export
│   ├── latency_simulation.fixture.json # modeled software durations
│   ├── latency_simulation.report.json # versioned scenario result
│   └── test_dummy.py                 # existing placeholder, no product coverage
└── manual/
    └── manual_test_template.md
```

Add future tests, helpers, and fixtures to the matching suite directory.
Frontend tests import application modules from `../../frontend/src/`.
`frontend/vitest.config.mts` selects `tests/frontend/` and resolves frontend
package dependencies. Bare imports used by tests, including any module passed
to `vi.mock`, need an alias there because `tests/` has no `node_modules`. Add a
`// @vitest-environment jsdom` comment to tests that render components. The frontend TypeScript and ESLint commands also include
that directory. Keep frontend dependencies and tool configuration in `frontend/`,
C++ build definitions in `backend/CMakeLists.txt`, and CI workflows in `.github/`.
Python's default recursive discovery finds `tests/python/` without extra config.
No test implementation requires an exception to this layout.

## Running the Tests

| Suite | Command | Needs |
| :--- | :--- | :--- |
| C++ (GoogleTest) | `cmake -B build -S backend && cmake --build build --config Release && ctest --test-dir build -C Release --output-on-failure` | CMake 3.15+, C++23 compiler, Python 3.12, `pip install -r requirements.txt` |
| Python | `python -m pytest --cov=backend --cov-report=term-missing` | `pip install -r requirements.txt` |
| Latency estimate | `python tests/python/latency_estimate.py profile.json config.json estimate.json` | #38 JSON export and explicit assumptions; [procedure](../docs/latency_estimation.md); no physical equipment required |
| Frontend unit (Vitest) | `cd frontend && npx vitest run` | `npm ci` in `frontend/` |
| Browser audio smoke | `cd frontend && npm run test:audio-browser` | Production server on `MAKE_SHIFT_URL` (default `http://127.0.0.1:3000`); `AUDIO_BROWSER_CHANNEL=chromium` for Playwright Chromium (default `msedge`) |
| Vision live integration | `cd frontend && npm run test:vision-browser` | Running production server, installed Chrome (or `BROWSER_CHANNEL`), native fixture exporter (`sh backend/run_shadow_camera.sh --help`); synthetic camera pixels, no physical hardware claim |
| Deployment smoke | `cd frontend && npm run test:deployment` | Production server or Vercel URL in `MAKE_SHIFT_URL`; `npx playwright install chromium`; network for jsDelivr WASM; `EXPECT_DATABASE=ok` requires Supabase secrets (`infisical run`) |
| CV video replay | `cd frontend && npm run test:cv-video:auto` (all checked-in clips, sequentially) | Builds/starts production app once; Playwright Chromium installed once where supported (Apple Silicon Mac uses installed Chrome); optional `-- --clip N` or `-- --browser chrome`; per-clip and combined reports saved under `frontend/test-results/cv-video/` |
| Contrast audit | `cd frontend && npm run test:contrast` | Node 20. Writes `frontend/test-results/contrast-report.json` |
| Hosted recording round trip | `node tests/frontend/recordingsHosted.mjs` | MAKE_SHIFT_URL must explicitly select an approved HTTPS deployment; creates one temporary recording, increments its replay count, deletes it; consumes one upload slot |
| Hosted redirects | `node tests/frontend/httpsRedirect.mjs` | Public official HTTPS hostname by default; MAKE_SHIFT_URL selects another HTTPS deployment; HEAD requests only; invoked by frontend CI |
| MIDI download and browser restart | `cd frontend && npm run test:midi-browser` | Running production server; Playwright; temporary persistent profile; optional MAKE_SHIFT_URL / MIDI_BROWSER_CHANNEL (Edge default, Chromium in CI) |
| Pipeline profiling | `cd frontend && npm run test:performance-browser` | Production server on port 3100, Playwright + Edge; synthetic camera; local only |
| Selenium UI navigation | `cd frontend && npm run test:ui-selenium` | Running production server; optional MAKE_SHIFT_URL; Chrome and chromedriver found or downloaded by Selenium Manager. Prints `KNOWN FAIL` for D25 without failing |
| Selenium keyboard and WCAG (3.4.2) | `cd frontend && npm run test:keyboard-a11y-selenium` | Running production server; optional MAKE_SHIFT_URL; Chrome found by Selenium Manager. Screen reader review stays manual |
| My recordings and sharing name (4.2.2, PROFILE-02) | `cd frontend && npm run test:my-recordings-browser` | Running production server; Playwright Chromium (or `BROWSER_CHANNEL`); seeds local takes and stubs `/api/**`, no database |
| Meter editor (METER-05) | `cd frontend && npm run test:meter-browser` | Running production server; Playwright Chromium (or `BROWSER_CHANNEL`) |
| Playing recovery (REC-05) | `cd frontend && npm run test:recovery-browser` | Running production server; Playwright Chromium (or `BROWSER_CHANNEL`); fake camera |
| Camera feed layout | `cd frontend && npm run test:layout-browser` | Running production server; Playwright bundled Chromium; optional MAKE_SHIFT_URL / LAYOUT_BROWSER_CHANNEL |
| RCA automation | `node --test tests/automation/rca.test.cjs` | Node 22; no package installation or GitHub credentials needed |

### CV video replay (#39)

See the [quick guide](../docs/cv_video_tests.md) for preparing a clip/sidecar
pair and running the browser replay.

The sidecar parser and evaluation helpers are covered by
`cd frontend && npx vitest run ../tests/frontend/cvVideoEvaluation.test.ts`.
They validate annotations, build knuckle/Z calibration models from raw
landmarks for both hands, derive press/release transitions, and match events
one-to-one by key. Run `cd frontend && npm run test:cv-video:auto` to replay all
checked-in clips sequentially; it starts/stops the production app and saves
per-clip reports plus a combined summary under
`frontend/test-results/cv-video/`. Pass `-- --clip 2` to run just one clip.
For custom clips, start the production app and run
`CV_VIDEO_FILE=/path/clip.mp4 CV_SIDECAR_FILE=/path/clip.json npm run test:cv-video`.
The Playwright harness at `/cv-video-replay` uses the browser's video decoder,
MediaPipe hand landmarker, ArUco marker detector and live contact pipeline.
It steps through the clip while paused, preserves frame order, scores
transitions, and reports every transition plus per-frame stage timings. It
requests MediaPipe's GPU delegate and falls back to CPU if unavailable. Marker
detection follows the live 250 ms acquisition / 10 s check cadence and keeps
the last usable geometry. Results go to stdout; set `CV_RESULT_FILE` to save
the complete JSON report. The sidecar's `framesPerSecond` must match the clip's
constant frame rate. Validate browser seeking against encoded frames before
using scores as an accuracy ceiling.

Local verification on 2026-10-15: all five CV evaluation Vitest cases passed,
the production build succeeded, and the first labeled MOV replay completed in
Google Chrome on Apple M2. MediaPipe selected GPU with the Metal WebGL renderer.
With overlap-only contact (`knuckles: false`, `shadows: false`), all 288 frames
processed at 29.3 FPS including the first frame, and 30.6 FPS after it; median
inference was 18.6 ms. The replay performed one ArUco scan (63.9 ms) during
the 9.6 s clip. Presses matched 5/8 labels (8.2% precision, 62.5% recall);
releases matched 2/8 (3.3% precision, 25% recall). The overlap-only run
produced 122 transitions, so false transitions were common. This is one fast
ordered run, not a live-performance or population accuracy result. The full
109 KB report, including all transitions and per-frame stage times, is
[`cv_automated_test_1.results.json`](automation/CV%20Test%20Videos/cv_automated_test_1.results.json).

With both `knuckles` and `shadows` enabled, the same clip completed at 26.5 FPS
(27.6 FPS after the first frame) and emitted 6 transitions. Press scoring was
1 TP / 2 FP / 7 FN (33.3% precision, 12.5% recall); release scoring was
0 TP / 3 FP / 8 FN (0% precision and recall). Fourteen shadow samples were
submitted to the worker. This run is also exploratory; the small labeled set
and asynchronous shadow sampling limit accuracy conclusions. Its complete
report is
[`cv_automated_test_1.knuckles-shadows.results.json`](automation/CV%20Test%20Videos/cv_automated_test_1.knuckles-shadows.results.json).

With knuckles enabled and shadows disabled, the replay completed at 28.3 FPS
(29.6 FPS after the first frame) and emitted 12 transitions. Press scoring was
1 TP / 5 FP / 7 FN (16.7% precision, 12.5% recall); release scoring was
0 TP / 6 FP / 8 FN (0% precision and recall). This did not recover more
labeled presses than the combined gates on this clip. The complete report is
[`cv_automated_test_1.knuckles-only.results.json`](automation/CV%20Test%20Videos/cv_automated_test_1.knuckles-only.results.json).

## Per-finger contact state verification

Local execution on macOS, 2026-10-04, Node 24.2.0 and Vitest 4.1.11:

- `cd frontend && npx vitest run`: **308 passed, 5 expected failures across 17
  files.** The expected failures are existing `it.fails` cases; no unexpected
  failures occurred.
- `cd frontend && npx vitest run ../tests/frontend/fingerState.test.ts`:
  **6 tests passed.** Cases cover unavailable recovery through ready, unknown
  and stale shadow results, press confirmation, eligibility loss, release
  grace/recovery, stale release, and shadow-free tracking timeout.
- `cd frontend && ./node_modules/.bin/eslint --config eslint.config.mjs src/cv/finger.ts`
  passed; from the repository root,
  `./frontend/node_modules/.bin/eslint --config frontend/eslint.config.mjs tests/frontend/fingerState.test.ts tests/frontend/recordingControls.test.tsx`
  also passed.
- `cd frontend && npx tsc --noEmit`: passed.
- The recording-controls fixture now sends the next stable observation after
  the initial unavailable-to-ready transition. Its timing remains synthetic
  and does not measure camera or physical latency.
- The normal Vitest configuration initially could not load because dependencies
  were missing from `node_modules`. `npm ci` restored the locked dependencies;
  no manifest or lockfile changes were made. Actions execution evidence is
  pending.

### Key ownership lifecycle follow-up (issue #181)

Local macOS execution on 2026-10-14, Node 24.2.0, Vitest 4.1.11:

- `cd frontend && npx vitest run ../tests/frontend/fingerState.test.ts`:
  **11 tests passed**. The added cases verify that a key is assigned only when
  the finger becomes active, remains assigned through overlap changes and
  release grace, and is cleared after release, tracking timeout, or reset.
- Targeted ESLint passed for `finger.ts` and `fingerState.test.ts`; TypeScript
  passed with `cd frontend && npx tsc --noEmit`.
- Key assignment remains internal to `Finger` in this step. Output wiring and
  boundary-based switching are not covered yet.

## Marker acquisition and geometry retention verification

Local execution on 2026-10-04, Node 24.2.0 and Vitest 4.1.11:

- `cd frontend && npx vitest run`: **313 passed, 5 expected failures across 18 files**. New policy and overlay cases verify 250 ms acquisition, latched 10-second checks after a missed marker scan, retaining/replacing last good geometry, and resetting for a new camera session. Live-session coverage verifies calibration remains valid across unlimited missed marker scans while hand tracking stays fresh. Overlay integration coverage retains geometry across three consecutive missed scans and checks the detector remains on its 10-second cadence.
- `cd frontend && npm run lint` and `cd frontend && npx tsc --noEmit` passed. `cd frontend && npm run test:contrast` passed all 18 pairs.
- `cd frontend && npm run build` passed after retrying with network access; the sandboxed attempt could not fetch the existing Geist and Geist Mono Google Fonts.
- The marker policy is unit-tested; a browser run with real marker misses and a physical sheet/camera remains unverified. Actions evidence is pending.

## Playback timeline verification (issue #130)

Sources: [timeline tests](frontend/playbackTimeline.test.ts) and the added
recording-timeline cases in [audio lifecycle tests](frontend/browserAudioLifecycle.test.ts).
Run from `frontend`: `npx vitest run playbackTimeline.test.ts browserAudioLifecycle.test.ts`.
The timeline tests use fake timers and an audio fixture; the integration cases
use the production BrowserAudio owner with mocked AudioContext/AudioWorkletNode.
They do not require hardware, and make no audible playback or physical latency claim.
Real-browser timing/listening verification remains pending. Vitest is not invoked
by frontend CI (D3), so Actions execution evidence remains pending.

Local execution on Windows, 2026-09-29, Node 22.17.0 and Vitest 4.1.11,
on `feature/130-playback-timeline` based on upstream `614203f`:

- Full Vitest suite: **186 tests passed across six files**, including 32 timeline
  cases and four new production-audio-owner integration cases (mocked devices).
- TypeScript passed with incremental checking disabled. Lint passed with eight
  pre-existing unused-variable warnings outside the changed files.
- All 18 contrast pairs passed. Production build passed with network access;
  the sandboxed attempt failed to fetch the existing Geist Google Fonts.
- No real browser timing/listening run was performed. PB-1.1–PB-1.5 map the
  actual coverage; CI does not run these Vitest cases and remains pending.

## Software latency estimator verification (issue #30)

Issue #30 delivers a completed simulation/software estimation workflow. Run
`python tests/python/latency_estimate.py tests/python/latency_simulation.fixture.json tests/python/latency_estimate.example.json simulation.json`
and see [the scenario procedure/results](../docs/latency_estimation.md).
The versioned `python/latency_simulation.report.json` records 500 modeled samples
from five synthetic software durations and uniform random frame phase.
At 30 FPS with a 19 ms central allowance, the estimate is mean 47.67 ms,
p50 47.50 ms, p95 63.83 ms, maximum modeled sample 69.17 ms and 43% at/above
50 ms. Allowance/FPS sensitivity is included. Inputs are scenario assumptions,
not a hardware measurement; physical and accuracy verification are outside #30.

Local Windows verification on 2026-10-05, Python 3.12.10 and pytest 8.2.2,
branch `test/30-end-to-end-latency`: 24 estimator cases passed
(25 total including the placeholder). Ruff and required backend mypy passed.
Cases include published numeric regression expectations, FPS/allowance
sensitivity, aggregate arithmetic without invented quantiles, paired model
distributions, retained misses/invalid data, invalid assumptions and CLI reports.
`testing.yml` invokes these tests on Python changes. Inventory 2.3.7 maps the
estimator/simulation; 2.3.1 retains the distinct physical test scope.

## Note-list recorder verification (issues #108 and #115)

Local execution on Windows, 2026-09-26, Node 22.17.0 and Vitest 4.1.11,
on `feature/115-note-list-recorder`, working tree based on `3506cb5`.

- `npx.cmd vitest run`: 111 tests passed across four files, including 20
  cases in `tests/frontend/midiUtils.test.ts` (replacing the seven old cases).
- Recorder cases cover metadata, BPM validation, millisecond note pairing,
  duplicate and unknown events, repeated pitches, overlapping notes, zero
  duration, stop/release-all, pause boundaries, excluded time, repeated pauses,
  ignored idle/stopped input, independent instances/takes and copied snapshots.
- Three export adapter cases mock MidiWriter and the DOM. They check tempo,
  tick rounding, note values, paused-time removal, input preservation, empty
  and repeated exports, filename and click. They do not parse an actual MIDI
  file or prove browser download behavior.
- TypeScript passed; lint passed with seven existing unused-variable warnings
  in `page.tsx`; all 18 contrast pairs passed. Production build passed after
  rerunning with network access for Google Fonts (sandboxed attempt failed
  fetching Geist fonts).
- Vitest is still not invoked by `frontend-ci.yml` (D3); no Actions evidence
  exists for this run. Inventory 4.1.1 is partial: seeded random streams and a
  real MIDI parser oracle are pending. UI count-in/Stop interactions, CV-held-key
  behavior, camera workflows and actual file export remain unverified.

### Recording controls integration verification (#108)

Local execution on Windows, 2026-09-26, Node 22.17.0, Vitest 4.1.11,
same working tree/branch as the note-list recorder record above.

- `npx.cmd vitest run`: **116 tests passed in five files**, including five new
  cases in [recordingControls.test.tsx](frontend/recordingControls.test.tsx).
- These mount the production Home page, CV coordinator, marker overlay,
  homography/collision/transition code and recorder. Marker detector observations,
  MediaPipe hand landmarks, camera readiness, audio initialization and canvas
  drawing are fixtures/mocks. Next dynamic imports are replaced with direct
  components; jsdom provides the DOM under the Node test environment. Test
  aliases in frontend Vitest/TypeScript configuration resolve package dependencies
  for specs located outside `frontend/`.
- Verified held keys (including keys pressed during Pause) become new recorded
  notes after the resume count-in; keys released before resumption are omitted;
  repeated pauses preserve prior notes and exclude elapsed pause/count-in time.
  Buttons show the expected recording/paused/stopped state. Stop cancels both
  initial and resume count-ins; resume cancellation retains the completed take.
- The delayed-audio-initialization case failed before the fix: after Stop, the
  stale Resume continuation started another count-in and the UI showed recording.
  `playRequestRef` now invalidates that continuation on Stop/unmount; the same
  regression passed afterward. This was found in the uncommitted #108 work.
- TypeScript, lint (seven existing unused-variable warnings), all 18 contrast
  pairs and production build passed. Build used network access for Google Fonts.
- No CI execution evidence: Vitest remains outside the frontend workflow (D3).
  No physical webcam, calibration procedure, actual browser download, audio
  listening, or MIDI parser result is claimed. A physical manual workflow/report
  remains pending. Inventory 4.1.1 remains partial for seeded/random-file coverage;
  4.1.2 and 3.2.2 now have partial simulated DOM coverage.

### Upstream integration verification (2026-09-27)

Prepared `feature/115-midi-recording-pause-resume` from upstream `019e2f0`,
applying only the #108/#115 work and excluding unrelated fork commits.
Upstream had removed the disabled-tracking reset in `MarkerTrackingOverlay`.
Two existing held-key integration tests failed; restoring that reset made both
pass without changing the chosen policy or audio behavior.

- Windows, Node 22.17.0, Vitest 4.1.11: all **150 tests passed in five files**,
  including the same 20 MIDI and five recording-control cases. Upstream added
  34 audio tests since the earlier run.
- TypeScript, lint (eight existing warnings), all 18 contrast pairs and production
  build passed. Physical webcam and real-file verification remain pending.
- This supersedes the earlier branch's results for PR delivery. Actions evidence
  remains pending; Vitest is still not in CI.

## Shared-event verification (issue #86)

Local Windows verification on 2026-09-22, branch
`feature/86-note-events`, stacked on #35 at `12d93f4`, with Node 22.20.0
and Vitest 4.1.11. This is local execution evidence, not an Actions result.

- All 98 Vitest tests passed: 43 shared event/clock/MessagePort cases,
  11 browser-owner/adapter lifecycle cases, 37 offline DSP and seven MIDI.
- Shared tests cover validation, immutable schema copies, ordered sequences,
  duplicates and gaps, same-pitch press identities, release matching,
  stop/reset/interruption/release-all, stale-session rejection, bounded
  recovery, audio-first deferred observers, and invalid/delayed clock inputs.
- The adapter tests use production BrowserAudio with mocked device objects.
  Suspension, overload, processor failure and close retire shared presses,
  deliver release-all to observers, and reject stale input after recovery.
- TypeScript, lint (zero errors; seven existing home-page warnings), all 18
  contrast pairs, and production build passed.
- Extra production Edge 153.0.4234.48 / Playwright 1.62.1 smoke check:
  the unchanged runner FAILED its final immediate navigation-cleanup
  assertion (context still running after the URL changed). A local diagnostic
  copy waiting for the unmount cleanup passed: asset HTTP 200, soft/loud RMS
  0.0140931503 / 0.0426029731, chord output, stop silence, suspension recovery
  and navigation closure. The diagnostic is not a passing result for the
  unchanged test. See D16 and [issue #105](https://github.com/Kakrl/MakeShift/issues/105)
  for the separate test-harness fix.
- Vitest and the browser smoke runner remain outside CI (D3). No physical
  latency, camera accuracy, hardware listening, full MIDI recording lifecycle,
  live detector wiring or deployed cross-browser result is claimed.

## Browser audio verification (issue #35)

Local Windows verification on 2026-09-22, branch
`feature/35-browser-audio`, based on `30706c4`, with Node 22.20.0 and
Vitest 4.1.11. This is local evidence, not a CI result.

- Offline DSP: 37 tests passed, covering eleven pitches at 44.1/48/96 kHz,
  linear velocity, attack/release, ten voices, deterministic stealing, slot
  reuse, phase continuity, validation and session resets.
- Browser ownership: six tests passed for user activation, concurrent
  initialization, module failure/retry, suspended startup, interruption,
  bounded backlog, processor failure and close during initialization.
- Existing MIDI suite: seven tests passed.
- Production Edge 153.0.4234.48, Playwright 1.62.1, headless:
  `npm run test:audio-browser` passed. Soft/loud A4 RMS was
  0.014200991 / 0.042602973 (3:1). The worklet asset returned HTTP 200;
  ten-note graph output, stop silence, suspension/restart and navigation
  cleanup passed. Graph samples do not establish hardware audibility.
- Lint: zero errors, seven existing home-page unused-variable warnings.
  TypeScript, 18 contrast pairs, and production build passed.
- User-reported speaker listening passed for soft/loud A4, ten-note chord
  and Stop sound; see [manual report](manual/2026-09-22_2.2.3.md).
  Output device and browser details were not supplied. Physical latency,
  full shared #86 event integration and deployed/cross-browser compatibility
  remain pending. No native files changed.

To repeat the production smoke test: install frontend dependencies, run
`npm run build` and `npm start -- --hostname 127.0.0.1`; in another terminal
run `npm run test:audio-browser`. It uses an installed Edge by default.
See [browser audio](../docs/browser_audio.md) for environment overrides.
The tests remain outside CI (D3); no Actions execution is claimed.

## Navigation cleanup verification (issue #105)

Local Windows verification on 2026-09-28, Node 22.20.0, Playwright 1.62.1,
headless Edge 154.0.4258.37, based on `614203f`.

- The production browser audio runner now waits up to 5 seconds for the
  AudioContext to close after client navigation, then retains its final
  closed-state assertion. URL completion alone does not prove React cleanup
  has run; missing cleanup still fails with a bounded timeout.
- `npm run test:audio-browser` passed against the production build at
  `http://127.0.0.1:3105`: worklet HTTP 200, soft/loud RMS
  0.009940531 / 0.029822081, chord output, stop silence, suspension recovery
  without replay, navigation closure and no page errors.
- All 150 Vitest tests, TypeScript, 18 contrast pairs and production build
  passed. Lint passed with eight existing unused-variable warnings.
- This verifies browser graph behavior only. Hardware audibility, physical
  latency and Actions execution remain unverified; the runner is outside CI.

## Test relocation verification (issue #83)

Local Windows verification on 2026-09-17, against baseline
`e34d73624c4d776cb2dd7c4e23a5f1d7d37ce33a`. Counts below are runner results,
not claims of CI execution. Node 22.20.0, Vitest 4.1.11, Python 3.12.10,
pytest 8.2.2, and the Release CMake build were used.

| Suite | Before relocation | After relocation | Source |
| :--- | :--- | :--- | :--- |
| MIDI | 7 passed | 7 passed | [MIDI unit tests](frontend/midiUtils.test.ts) |
| Audio and queue | 14 reported passed | 14 reported passed | [Lifecycle](audio/test_audio.cpp), [events and queue](audio/test_audio_events.cpp) |
| RCA | 18 passed | 18 passed | [RCA tests](automation/rca.test.cjs) |
| Python placeholder | 1 passed | 1 passed | [Placeholder](python/test_dummy.py) |
| Contrast audit | 18 pairs passed | 18 pairs passed | [Audit](frontend/check-contrast.mjs) |

Assertions and test cases are unchanged; only location-dependent imports changed.
The existing audio tests can report a pass without exercising stream operations
when no audio device is available (D5). The Python placeholder verifies no
product behavior (D14). Neither limitation is fixed by relocating files.
Frontend type checking and production build, Ruff, and mypy passed locally.
ESLint passed with the two existing application warnings. clang-format 17 was
not available locally; the C++ files were moved without content changes.
The frontend CI path filters now include `tests/frontend/**`; Vitest remains a
local suite pending the separate CI integration work tracked as D3 (since
fixed by #152).

## Vitest CI verification (issue #152)

Local macOS execution on 2026-09-30, Node 26.8.1 and Vitest 4.1.11, branch
`fix/152-vitest-in-frontend-ci` from upstream `main`.

- `.github/workflows/frontend-ci.yml` adds a `Unit tests` step
  (`npx vitest run`) after type checking, so a failing Vitest case fails the job.
- The workflow's own file is now in its path filters (and in the Frontend
  Bypass `paths-ignore`), so edits to `frontend-ci.yml` run the real job
  instead of the bypass.
- Frontend-configured `npx vitest run`: **174 tests passed across seven files**.
- CI on PR #158 (Node 20): the `Unit tests` step ran and **174 tests passed
  across seven files** ([job log](https://github.com/Kakrl/MakeShift/actions/runs/36744857972/job/109988354672)).

### After merging `main` at `47400c7` (2026-10-01)

PR #148 merged after the run above and changed key contact and calibration.
On `main`, 23 of 236 Vitest cases failed. Nothing caught it because Vitest was
not in CI yet.

- 18 needed test updates for #148, now in this PR. Both suites stub
  `getComputedStyle` and the canvas methods the new overlays call.
  `recordingControls.test.tsx` passes `HandObservation` objects and runs the
  real `LiveContactPipeline` in its overlap-only mode, since jsdom has no
  `Worker` and the fixture has no depth calibration. Contact now highlights
  keys before a session starts (intended in #148), so the highlight test
  expects that and still checks that an interrupted session records nothing.
- 5 cases in `calibrationWorkflow.test.tsx` (6.2.3) found a real defect, D21
  ([#162](https://github.com/Kakrl/MakeShift/issues/162)). They are marked
  `it.fails` and linked to the issue. The fix PR switches them back to `it()`.
- Local result: **231 passed and 5 expected failures across 11 files**. CI on
  PR #158 (Node 20) matched ([job log](https://github.com/Kakrl/MakeShift/actions/runs/36897106200/job/110486733691)).

## Documentation Expectations by Severity

Not every defect needs the same amount of documentation. Use this table to
decide what to record.

| Severity | Examples | Documentation Required |
| :--- | :--- | :--- |
| High | A core workflow is broken or a High priority requirement fails: no sound on a detected key press, latency over 50 ms, calibration can't be completed, a merged feature is missing from the app, wrong notes play | Defect issue from the template, a row in Known Defects, and a full RCA comment on the issue after the fix, logged in the RCA table. The fix PR must name its regression test |
| Medium | A requirement is degraded or verification has a gap, but a workaround exists: tests not running in CI, a test that passes without checking anything, a resource leak on repeated actions, debug logging in a hot loop | Defect issue from the template and a row in Known Defects. RCA only if the team or mentor asks. The fix PR links the issue |
| Low | Cosmetic issues, dead code, stale docs, lint warnings, or edge cases with no user impact | A row in Known Defects or a line in the fixing PR description. No issue required |

Aim for 2 to 3 postmortem RCAs per build checkpoint unless the team mentor
asks for more.

The defect selected for the assignment requires an RCA regardless of severity.
Select **Assignment example (required)** in its issue form. On older issues, or
when the team requests an additional RCA, apply the `rca-required` issue label
(create that label if it does not exist). High severity is read from the issue
form's **Severity** field. Defect targets must retain the `bug` label.

## High Severity Bug Workflow

Follow these steps from discovery through publication of the RCA. Automatic
checks and comments are available once the RCA workflow is merged into `main`
(see [initial rollout and recovery](#automated-checks-publication-and-recovery)).
The assignment example follows the same RCA steps even at a lower severity.

1. **Report the defect.** Create a GitHub issue with the
   [defect report template](../.github/ISSUE_TEMPLATE/defect_report.yml), select
   **High** severity, and keep the `bug` label. Include the affected requirement,
   reproduction steps, expected and actual results, environment, and evidence.
   Identify the test that exposed it, or explain if it was found another way.
2. **Track it here.** Add or update its row in [Known Defects](#known-defects),
   linking the issue and marking it Open. Reuse an existing row for the same bug.
3. **Fix and verify.** Create a `fix/<issue>-short-description` branch using the
   [repository workflow](../docs/dev_process.md). Reproduce the failure, make
   the fix, add or identify a regression test that catches it, and run the checks
   for the affected areas. Record actual results and evidence links.
4. **Open the fix PR and write the RCA.** Target upstream `main` and include
   `Closes #N`. Copy the [RCA PR template](#rca-pr-template) into the description,
   set its explicit issue number, and complete all seven sections. Use a separate
   block for each defect. Open as a draft if you still need its PR number to
   complete the documentation.
5. **Complete the records in the same PR.** Fill all eight cells of the
   [RCA log](#root-cause-analysis-log), including the defect issue URL, fix PR
   URL, and regression test. Update the
   [verification inventory](verification_test_inventory.md) for any new or
   changed tests. If manual testing validates a critical workflow or exposes
   the defect, copy the [manual template](manual/manual_test_template.md) to
   `manual/YYYY-MM-DD_<test-case-id>.md`, record the results, and link the report
   in the inventory. Prepare the Known Defects status change so it records the
   fix when the PR merges.
6. **Review before merging.** Obtain at least one reviewer approval and passing
   required checks. The `RCA requirements` check validates the RCA fields,
   evidence link, target issues, and log rows. The reviewer verifies that the
   analysis, test results, and regression coverage are accurate; the check does
   not establish those facts. Request another review of substantive RCA edits.
7. **Merge and confirm publication.** Automation posts the RCA to each explicit
   defect issue with the fix PR and merged commit links. You do not need to copy
   the comment manually. Confirm that `Publish RCA` succeeded and the comment
   is present. For a failure, follow the
   [recovery steps](#automated-checks-publication-and-recovery); rerunning the
   job reuses existing bot comments instead of creating duplicates.

## Known Defects

Found in the codebase audit for issue #79 (2026-09-16, upstream `main` at
`c4cc55b`). Status is updated when a fix merges. "Issue" is filled in once a
defect report is filed.

| ID | Severity | Area | Defect | Location | Issue | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| D307 | High | Sharing / hosted API | Selected chi deployment accepts a fixture upload but list/read return 502 while health returns ok; [API-08 report](manual/2026-12-03_API-08.md). Cleanup request completed; independent 404 check blocked. | chi `/api/recordings` and `/api/recordings/:id` | [#307](https://github.com/Kakrl/MakeShift/issues/307), [#318](https://github.com/Kakrl/MakeShift/issues/318) (both closed) | Current chi observation requires follow-up; root cause unconfirmed, hosted verification blocked |
| D1 | High | CV / UI | (Req 1.1, 3.2) The ArUco marker and virtual keyboard overlay from PR #63 never renders. `MarkerTrackingOverlay` is imported in `page.tsx` but no JSX uses it. The `<MarkerTrackingOverlay videoRef={videoRef} />` element was dropped while resolving conflicts in merge `1669079` ("Merge branch 'main' into feature/visual-keyboard"). ESLint flags it as an unused variable, but warnings don't fail CI | `frontend/src/app/page.tsx:10` | | Open |
| D2 | High | MIDI / UI | (Req 4.1, 4.2) Original audit found UI-only recording/export. Recording now calls the recorder through shared-event consumers (#139); production download is verified locally by 4.2.3 (#141, D18). Delete clears the completed take but lacks browser verification; Listen has no handler. Issue #88 adds recorder-owned UI state and accessible pause/count-in announcements. Real-file parsing exposed origin chords shifted by the writer treating tick zero as absent; explicit ticks fix that locally. Complete file-control coverage in 4.2.2 remains pending. | `frontend/src/app/page.tsx`, `frontend/src/events/pianoIntegration.ts` | [#28](https://github.com/Kakrl/MakeShift/issues/28), [#140](https://github.com/Kakrl/MakeShift/issues/140) | Recording/export fixes verified locally in [#139](https://github.com/Kakrl/MakeShift/pull/139) / [#141](https://github.com/Kakrl/MakeShift/pull/141); review/merge pending; Listen and full file-control verification open |
| D3 | Medium | CI | The Vitest suite (4.1.3-4.1.7, 4.2.3) is not run in CI. `frontend-ci.yml` runs lint, type check, contrast, and build, but not `vitest run`, so MIDI regressions merge undetected | `.github/workflows/frontend-ci.yml` | [#152](https://github.com/Kakrl/MakeShift/issues/152) | Fixed in [#158](https://github.com/Kakrl/MakeShift/pull/158) |
| D4 | Medium | CI | The C++ test path filter `'CMakeLists.txt'` only matches a root-level file. A PR that only changes `backend/CMakeLists.txt` skips the C++ build and tests. It should be `'**/CMakeLists.txt'` | `.github/workflows/testing.yml:29` | | Open |
| D5 | Medium | Tests | `AudioEngineTest.StreamStartsAndStops` and `MultipleStartStopCycles` `return` early when there is no audio device, so on CI they report PASS without testing anything. Use `GTEST_SKIP()` so the skip shows in results | `tests/audio/test_audio.cpp:24-27`, `:35-38` | | Open |
| D6 | Medium | Calibration | Versioned geometry/camera/layout and rest inputs replace the boolean; live compatibility gates reuse. Manual calibration checklist passed (Carl Xu, user-reported 2026-09-28). | `frontend/src/cv/calibration.ts`, `frontend/src/app/calibration/page.tsx` | [#87](https://github.com/Kakrl/MakeShift/issues/87) | Manual verification passed (user-reported); review/merge pending |
| D7 | Medium | CV / performance | Remaining automatic CV telemetry and detector debug logging at #140 base; older per-frame logs were already removed upstream. #38 replaces telemetry with opt-in bounded reports and removes debug logging. | `frontend/src/diagnostics/performanceMetrics.ts`, `frontend/src/cv/markerDetector.ts`; [diagnostics](../docs/performance.md) | [#149](https://github.com/Kakrl/MakeShift/issues/149) | Fixed on feature/38-pipeline-metrics; verified locally, merge pending |
| D8 | Medium | Audio | Calling `AudioEngine::startStream()` twice overwrites `stream` without closing it, which leaks the first PortAudio stream. `Pa_GetDeviceInfo` is dereferenced without a null check | `backend/src/audio/AudioEngine.cpp:89-119` | | Open |
| D9 | Medium | Audio / Python | Importing `backend.src.audio` builds an `AudioEngine` and calls `Pa_Initialize()` as a side effect. Any import (including from pytest) touches audio hardware and fails if the extension is not built. The example in `docs/audio_events.md` creates a second engine | `backend/src/audio/__init__.py:3-5` | | Open |
| D10 | Low | CV | `HandTrackingOverlay` loads MediaPipe WASM from `@latest`, the version mismatch that #12 fixed in `useHandLandmarker`. The component isn't used right now | `frontend/src/app/cv/HandTrackingOverlay.tsx:7-8` | | Fixed on `feature/116-89-supabase-vercel` (#89): WASM path reuses the pinned version |
| D11 | Low | MIDI | Original recorder kept a writable track after Stop. The instance-owned recorder now rejects paused/stopped input; real-writer lifecycle regression also verifies stopped input cannot leak into export or the next take. | `frontend/src/app/midi/midiUtils.ts` | [#88](https://github.com/Kakrl/MakeShift/issues/88) | Fixed locally; regression passed 2026-10-05; PR and review pending |
| D12 | Low | Backend | `backend/src/MIDI/noteMap.ts` is a TypeScript file inside the Python backend package and nothing imports it | `backend/src/MIDI/noteMap.ts` | | Open |
| D13 | Low | Tests | The contrast audit only checks `--color-*` token pairs. Hardcoded canvas colors drawn over live video (`#00ff88`, `#ffd60a`, `#ff3b30`) aren't checked | `frontend/src/app/MarkerTrackingOverlay.tsx:136-192`, `frontend/src/app/cv/handLandmarkDrawing.ts:33-34` | | Open |
| D14 | Low | Tests | The only Python test is `test_dummy.py`, so the pytest coverage report in CI measures nothing | `tests/python/test_dummy.py` | | Open |
| D15 | Low | Docs | The root README said Python 3.10+ for the C++ build, but `backend/CMakeLists.txt` requires Python 3.12 | `README.md` | | Fixed in #79 PR |
| D16 | Low | Tests | Browser audio smoke runner checks context closure immediately after URL navigation, before React's unmount effect may run. The unchanged runner failed; a bounded cleanup-wait diagnostic passed during #86 verification | `tests/frontend/browserAudio.browser.mjs` | [#105](https://github.com/Kakrl/MakeShift/issues/105) | Fix implemented for #105; bounded wait and final assertion verified locally ([evidence](#navigation-cleanup-verification-issue-105)); merge pending |
| D17 | Medium | UI | (Req 3.1, 3.4) The UI is not responsive. Home, calibration, and about use a fixed 267 px side column with no breakpoints, and `body` is `h-dvh overflow-hidden`, so at tablet or phone widths, short laptop screens, or 200% zoom the camera is squeezed and controls are clipped with no way to scroll to them | `frontend/src/app/layout.tsx:32`, `frontend/src/app/page.tsx:213-400`, `frontend/src/app/calibration/page.tsx:669-681`, `frontend/src/app/about/page.tsx:42-63` | [#109](https://github.com/Kakrl/MakeShift/issues/109) | Fixed in [#111](https://github.com/Kakrl/MakeShift/pull/111) |
| D18 | High | MIDI / UI | Runtime path alias points midi-writer-js at a declarations-only file, so final Export throws on undefined Track and produces no download (Req 4.2) | `frontend/tsconfig.json` | [#140](https://github.com/Kakrl/MakeShift/issues/140) | Fix verified locally in [#141](https://github.com/Kakrl/MakeShift/pull/141); review/merge pending |
| D19 | Medium | CI | The `Vercel preview` workflow fails on every fork PR: `actions/checkout` refuses fork code in `pull_request_target` unless the step sets `allow-unsafe-pr-checkout: true`, so labeling `preview-link` never deploys | `.github/workflows/preview.yml:33-39` | [#160](https://github.com/Kakrl/MakeShift/issues/160) | Open |
| D20 | High | UI | (Req 3.1, 3.2, 4.2, 6.2) Merge `30706c4` (PR #98) resolved `page.tsx` by keeping the branch's older JSX, dropping the welcome and Calibration intro modals, count-in overlay, Recording Complete banner, Delete confirmation, calibration prompt, `CameraStatusOverlay`, and the aria-live region. The home Calibration tab and Delete button did nothing. ESLint flagged the orphaned state only as warnings | `frontend/src/app/page.tsx` | [#112](https://github.com/Kakrl/MakeShift/issues/112) | Fixed in [#113](https://github.com/Kakrl/MakeShift/pull/113) |
| D22 | Medium | Calibration | Final depth sheet-check exception removed capture/Next controls. Reset collector/index on exception so all five depth positions can be retried. | `frontend/src/app/calibration/page.tsx` | [#178](https://github.com/Kakrl/MakeShift/issues/178) | Fixed in PR #177; local 6.2.3 regression passed; CI/merge pending |
| D21 | High | Calibration | (Req 6.2, 1.1, 2.1) #148 replaced the reachable result capture with depth buttons and navigated before validation/save. Final depth capture now creates the primary result; completion retains its model and saves both records before navigation. 6.2.3's expected failures are restored as passing regressions. | `frontend/src/app/calibration/page.tsx` | [#162](https://github.com/Kakrl/MakeShift/issues/162) | Fix verified locally 2026-10-06; review/merge and physical check pending |
| D24 | Medium | Audio | User camera-device testing of the initial #206 implementation found no live accompaniment and unstable clicks during page actions. | `frontend/src/app/audio/metronome.ts` | [#206](https://github.com/Kakrl/MakeShift/issues/206) | Worklet revision verified automatically; [user-reported behavior retest passed](manual/2026-10-25_MET-04.md), tested device commit 2cf30d0 confirmed |
| D25 | Medium | MIDI / UI | Confirmed No, delete it plus accepted browser confirmation leaves the take accessible through Recordings; reload persistence not yet separately confirmed. | `frontend/src/app/midi/RecordingsLibraryPanel.tsx`, `frontend/src/app/share/SaveTakeDialog.tsx` | [#224](https://github.com/Kakrl/MakeShift/issues/224) | Not reproduced on current main: panel and real-page regression tests ([LIB-05](verification_test_inventory.md)) pass; reporter retest on a current build pending |
| D26 | Medium | Audio / UI | Visual count-in and recording boundary drift under delayed message handling; original physical offset remains unmeasured. | `frontend/src/app/page.tsx`, `frontend/src/app/audio/metronome.ts` | [#225](https://github.com/Kakrl/MakeShift/issues/225) | Fix verified automatically locally 2026-11-05; [user-reported device checklist passed at 5022324](manual/2026-11-05_MET-06.md); quantitative offset, review/merge pending; [verification](#count-in-synchronization-verification-225); original [MET-04 observation](manual/2026-10-25_MET-04.md), 300 BPM follow-up reported 2026-10-26 |
| D27 | Medium | Calibration / UI | Moving the sheet after calibration leaves audio/record controls disabled while the marker overlay appears valid, without clear mismatch/recovery feedback. | `frontend/src/events/liveSession.ts`, `frontend/src/app/MarkerTrackingOverlay.tsx`, `frontend/src/app/page.tsx` | [#226](https://github.com/Kakrl/MakeShift/issues/226) | Open; overlaps broader recovery/alignment work in [#220](https://github.com/Kakrl/MakeShift/issues/220) |
| D23 | Medium | Audio | (Req 2.4, related 2.2) User reports high-velocity strikes are not loud enough and wants more apparent velocity dynamics. Listening report 2026-10-14; cause and hardware verification pending. | `frontend/src/cv/fingerVelocity.ts`, `frontend/public/audio/synth.js` | [#209](https://github.com/Kakrl/MakeShift/issues/209) | DSP tuning implemented locally; [verification and listening limits](manual/2026-10-14_209-velocity.md); user confirmed audible velocity changes locally 2026-10-14; measured trials/chord distortion checks pending |
| D24 | Medium | Audio | (Req 2.2, related 2.4) Higher notes dominated the procedural sound; +4 dB gain was insufficient. User selected sampled Salamander piano at +6 dB after RMS normalization. | `frontend/public/audio/sampled-piano.js`, `frontend/src/app/audio/pianoSamples.ts` | [#210](https://github.com/Kakrl/MakeShift/issues/210) | Sampled production implemented; [software and qualitative prototype evidence](manual/2026-10-19_210-register-balance.md); production hardware listening and review/merge pending |
| D25 | Medium | UI | (Req 3.1) On first load the home Record control sits under the 16:9 camera feed, below the fold at 1024x768, 1440x900 and 1920x1080 (top at 874, 877 and 1121 px). The nav tabs are visible. Found by 3.1.1 | `frontend/src/app/page.tsx` | [#245](https://github.com/Kakrl/MakeShift/issues/245) | Open; 3.1.1 reports it as a known failure |
| D26 | Low | UI | (Req 3.1) Home overflows the viewport (D25), so browsers with classic scrollbars show a scrollbar there but not on `/calibration`, and the side nav shifts left by its width (15 px in Actions Chrome). macOS overlay scrollbars hide it. Found by 3.1.2 in CI | `frontend/src/app/globals.css` | [#247](https://github.com/Kakrl/MakeShift/issues/247) | Fixed locally. Selenium 3.1.2 passed at all three viewports. Updated Actions execution pending |
| D28 | Medium | Calibration / UI | (Req 6.2) Begin Calibration could leave the user on `/`: the home marker and hand-tracking `requestAnimationFrame` loops kept the main thread busy enough to starve the `router.push("/calibration")` transition on slow CPUs. Made 6.2.1 flaky in CI after #246. Home now unmounts the CV overlays before navigating | `frontend/src/app/page.tsx` | [#260](https://github.com/Kakrl/MakeShift/issues/260) | Fixed locally; 6.2.1 with 6x CPU throttle fails on `main` and passes with the fix; review/merge pending |
| D25 | Medium | Audio / UI | (Req 3.2, #207) Immediate per-beat clicks depended on React/main-thread timer delivery, allowing uneven intervals and accumulated drift under CV/render work. | `frontend/src/app/page.tsx`, `frontend/src/app/audio/countIn.ts` | [#232](https://github.com/Kakrl/MakeShift/issues/232) | Fix implemented; digital audio/timer regressions pass locally; physical listening, review/merge and Actions pending |

| D25 | Medium | Calibration / UI | (Req 3.2, 6.2) A moved sheet can have all four markers and a visible debug keyboard while saved calibration is incompatible, leaving Enable audio/Record disabled without a clear recovery explanation. | `frontend/src/events/liveSession.ts`, `frontend/src/app/page.tsx`, `frontend/src/app/SheetAlignment.tsx` | [#226](https://github.com/Kakrl/MakeShift/issues/226) | Addressed with #220 in [PR #238](https://github.com/Kakrl/MakeShift/pull/238); 2.1.5/REC-03 automated recovery checks passed; physical recovery, including knuckles enabled, remains pending in REC-04; review/merge pending |

| D29 | Medium | Audio / UI | Vision reset on tab hide interrupts live play before background recovery remembers it was playing; returning requires Enable audio instead of automatic live-audio recovery. | `frontend/src/app/CVOverlayCoordinator.tsx` | [#237](https://github.com/Kakrl/MakeShift/issues/237) | Merge regression fixed locally; both tab-switch/page-restoration cases pass; physical verification and review/merge pending. [Verification](#vision-merge-reconciliation-2026-11-19) |
| D30 | Medium | UI / Docs | (Req 6.1) `/documentation` was not in the main navigation and still rendered the Next.js starter page (heading, Deploy Now and template links) above count-in and pedal help that repeated the Tutorial. Found by 6.1.1 and 6.1.2 | `frontend/src/app/documentation/page.tsx`, `frontend/src/app/PedalSettingsDialog.tsx`, `frontend/next.config.ts` | [#308](https://github.com/Kakrl/MakeShift/issues/308) | Fixed locally: route removed and redirected to `/tutorial`, the Tutorial is the documentation page, the Pedal keys help link points to `/tutorial#pedal-recording`; 6.1.1 and 6.1.2 pass ([PR #309 rerun](#pr-309-review-rerun-2026-12-04)); review/merge pending |
| D31 | Medium | UI / Docs | (Req 6.3) Tutorial step 5 said to "Download MIDI next to your take" after Stop, but Stop opens a review dialog without a download; Download MIDI is in My recordings. It omitted Resume and the resume count-in. The pedal section said recordings include pedals, then said they omit them. The Quick-Start PDF download linked to a missing file. Found by 6.3.2 and 6.3.3 | `frontend/src/app/tutorial/page.tsx` | [#308](https://github.com/Kakrl/MakeShift/issues/308) | Fixed locally: step 5 and pedal copy corrected, broken PDF card removed; [content review](manual/2026-12-01_6.3.1-6.3.3.md) passes; review/merge pending |
| D32 | Medium | Audio | (VOL-1) UAT reported weak piano output from Windows laptop speakers; model and volume settings were not recorded. | `frontend/src/app/audio/volume.ts`, `frontend/public/audio/sampled-piano.js` | [#315](https://github.com/Kakrl/MakeShift/issues/315) | [Local digital verification passed](#piano-volume-and-strike-dynamics-issue-315); Windows laptop listening and review/merge pending |

| D33 | High | CV / contact | (Req 2.1, 3.2) Native manual trials falsely highlight hovering fingers, intermittently miss/flicker during taps/holds and miss a chord key. Release cleanup, intended-key edge placements, slow/fast detection and post-occlusion fresh contact passed in reported trials. | Native Vision contact pipeline; cause unconfirmed | Pending; tester will file | Open; [manual evidence](manual/2026-12-06_REC-04.md), 2026-12-06. No fix attempted; RCA required when fixed under standard High severity policy |
| D34 | Medium | Release packaging | Repo-wide Turbopack root emits standalone frontend/server.js, but packaging copied assets to the standalone root and attempted to start an absent root server.js. The extracted-package CI smoke check fails before serving requests. | `.github/workflows/release.yml` | Pending; user manages GitHub | Fixed locally: retain nested frontend/dependencies, copy assets beside its server and add a root launcher; [exact packaging regression passed locally](#standalone-release-layout-regression-2026-12-06). Linux CI rerun pending. |

## Root Cause Analysis Log

Every completed RCA is listed here. Add its row in the fix PR so it receives
review with the fix. The full analysis is automatically posted as an issue
comment after merge. Link the issue before the comment exists.

| Defect | Issue | Severity | Root Cause (one line) | Fix PR | Regression Test | RCA Date | Author |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Calibration can become stuck after depth validation fails | [#194](https://github.com/Kakrl/MakeShift/issues/194) | High | #177 added final calibration checks, but failure returns left the depth capture index outside the five-position list; backward navigation also discarded the primary result while retaining completed depth models. | [#195](https://github.com/Kakrl/MakeShift/pull/195) | 6.2.3 — `tests/frontend/calibrationWorkflow.test.tsx`; retry after final camera-settings validation failure and back/forward navigation after both hand captures; frontend CI | 2026-10-14 | Francis Ozua (Codex-assisted) |
| Calibration completion loses validated result | [#162](https://github.com/Kakrl/MakeShift/issues/162) | High | Replacing step five with depth buttons bypassed primary-result creation; completion cleared the model and navigated before validation/save. | [#177](https://github.com/Kakrl/MakeShift/pull/177) | 6.2.3 — `tests/frontend/calibrationWorkflow.test.tsx`, 14 normal workflow regressions run in `frontend-ci.yml`; local execution linked above | 2026-10-06 | Carl Xu (Codex-assisted) |

| MIDI recording lifecycle and origin-chord export | [#88](https://github.com/Kakrl/MakeShift/issues/88) | High | UI-only controls and retained writable tracks caused D2/D11; subsequent writer mocks missed falsy tick-zero handling and duplicate end markers, while UI booleans misreported paused capture. | [#173](https://github.com/Kakrl/MakeShift/pull/173) | 4.2.3 real-writer `recordingExport.test.ts` and production MIDI download; 3.2.2/4.1.2 `recordingControls.test.tsx`; Vitest runs in frontend-ci.yml | 2026-10-05 | Carl Xu (Codex-assisted) |
| MIDI note-off events missing required duration information | [#91](https://github.com/Kakrl/MakeShift/issues/91) | Medium | Custom MidiWriterJS TypeScript declarations hid the library's required note event fields, allowing invalid note-off event construction. | [#92](https://github.com/Kakrl/MakeShift/pull/92) | `tests/frontend/midiUtils.test.ts` — `creates a note event using the note start time and duration` (not currently run in CI) | 2026-09-20 | harrydeng104 |
| Home page modals and overlays dropped in merge 30706c4 | [#112](https://github.com/Kakrl/MakeShift/issues/112) | High | A conflict in `page.tsx` was resolved by keeping the older branch JSX, and ESLint reported the orphaned state only as warnings, so CI passed. | [#113](https://github.com/Kakrl/MakeShift/pull/113) | `tests/frontend/homePage.test.ts` (3.1.3, 3.2.3, 3.2.4, 6.2.4; not run in CI until D3) plus `no-unused-vars` as an ESLint error (runs in `frontend-ci.yml`) | 2026-09-23 | jaddenki |
| Production MIDI export fails | [#140](https://github.com/Kakrl/MakeShift/issues/140) | High | TypeScript path alias to a .d.ts file erased the runtime MIDI module in Turbopack; mocked tests bypassed it. | [#141](https://github.com/Kakrl/MakeShift/pull/141) | 4.2.3; `tests/frontend/midiExport.browser.mjs`, production download bytes and dialog closure; local only | 2026-09-29 | Carl Xu (Codex-assisted) |

### RCA PR Template

Copy this block into the fix PR description, replacing `123` with the target
defect issue number. Repeat the block for each defect and add `Closes #123`
outside the block for each target. Only same-repository bug issues that GitHub
recognizes as closed by the PR are eligible. Ordinary PRs need no RCA block.
Keep the exact headings and replace every placeholder with actual analysis.

```markdown
<!-- rca:start issue=123 -->
### Root cause
<The mechanism that caused the defect, not just its symptom.>

### Discovery
<How the defect was discovered.>

### Exposing test
<Test ID or report. If no test caught it, explain why.>

### Fix verification
<Actual test results and an HTTPS link to the CI run, report, or other evidence.>

### Regression test
<Test ID, file, and whether it runs in CI.>

### Remaining risk
<Where else the issue could occur, what was checked, and what remains.>

### Process improvement
<What changes to catch this earlier, or explain why no change is needed.>
<!-- rca:end -->
```

Complete all eight cells of the log row above; do not leave `TBD` or placeholder
values. Use Markdown links with full URLs in the Issue and Fix PR cells:
`[#123](https://github.com/Kakrl/MakeShift/issues/123)` and
`[#124](https://github.com/Kakrl/MakeShift/pull/124)`. Open a draft PR to get
its number, then commit the log row before requesting review. Avoid table pipes
inside cells. The regression test must be identified, not invented.

### Automated checks, publication, and recovery

The read-only `RCA requirements` job runs on PR opening, description edits,
new commits, reopening, and readiness for review. It requires an RCA for every
closing High severity or explicitly RCA-required issue. Changing issue fields
does not itself trigger a PR run; rerun the check or edit the PR description
after changing severity or assignment selection. Reviewers must ensure all
fixed defects are linked and verify the evidence before merge.

After merge, `Publish RCA` validates again using the merged README and posts
one comment per explicit RCA target. It includes the fix PR and merged commit.
A stable PR/issue marker identifies its own bot comment, so reruns update that
comment instead of duplicating it. All targets validate before posting begins;
an API failure may still leave some comments posted and others pending.

If publication fails:

1. Open **Actions → RCA**, select the run for the merged PR, and inspect the
   `Publish RCA` failure. API/permission failures appear as failed jobs.
2. Restore the required repository permissions or resolve the transient API
   problem, then choose **Re-run failed jobs** (or **Re-run all jobs**).
   Previously posted comments are reused, including after partial failure.
3. A rerun uses the original merge event's PR description and original merged
   README. Editing a merged PR does not repair that snapshot. If the RCA text
   or log was incomplete, submit a reviewed follow-up PR with corrected RCA
   blocks, closing references, and log rows pointing to the follow-up PR.
   That PR publishes its own attributable correction; do not fabricate evidence
   to make the old run pass.

The workflow executes scripts only from the trusted base commit. PR descriptions
and README files are fetched as data, never executed. Only the publication job
has `issues: write`; regression tests run separately with a read-only token.
There is no AI-generated analysis or automatic assertion that tests passed.

**Initial rollout:** the trusted workflow becomes active after this change
lands on `main`; its own regression suite runs in the introducing PR. Once the
`RCA requirements` check appears, a maintainer should make it required in the
branch protection/ruleset alongside existing checks. The workflow alone does
not change repository merge settings. A missing required check on the first
rollout is not evidence that an RCA was validated.

## Browser envelope verification (issue #27)

Local Windows verification on 2026-09-24, branch
`feature/27-browser-envelopes`, Node 22.20.0 and Vitest 4.1.11:

- All 132 Vitest tests passed (71 DSP, including 34 new ADSR cases; 43 shared
  events, 11 browser lifecycle, seven MIDI). Default sustain RMS expectation
  changed from full level to 0.7; pitch/velocity/session coverage still passes.
- ADSR cases cover sample timing at six rates (8–384 kHz), every active-stage
  note-off, duplicate release, independent repeated-pitch presses, hard stealing
  during attack/decay/sustain/release, zero/sub-sample durations, parameter
  validation, slot reuse, block continuity, and boundary discontinuity bounds.
- Lint passed with zero errors and eight existing warnings in the home page
  and marker overlay. TypeScript and all 18 contrast pairs passed.
- Production build passed (Next.js 16.2.3).
- The unchanged production browser runner passed locally in Edge 153.0.4234.48:
  worklet HTTP 200, soft/loud RMS 0.0099406937 / 0.0298220811, chord output,
  stop silence, suspension recovery and navigation closure. This run passed
  despite the previously recorded D16 timing race; D16 is not fixed here.
- [Listening report 2.2.18](manual/2026-09-24_2.2.18.md): user-reported PASS
  on 2026-09-24: intended behavior, no sudden stopping and no audible pops.
  Browser/device and exact tested commit were not supplied. No measured physical
  latency, universally seamless stealing, or realistic piano timbre is claimed.
- Vitest remains outside CI (D3); no GitHub Actions execution is claimed.

## Calibration verification (issue #87)

Windows, 2026-09-27, Node 22.20.0, Vitest 4.1.11, working tree based on
614203f on fix/87-calibration-result. `npm ci` restored locked dependencies.

- All 169 tests passed across seven files: 12 calibration contract/geometry
  cases, six simulated calibration workflow cases, and six recording controls
  cases including invalidation while holding a key. Other existing suites passed.
- TypeScript passed. ESLint passed with five pre-existing unused-variable
  warnings in the home page. All 18 contrast pairs and production build passed.
- Calibration cases cover copied validated data, legacy flags, versions,
  coordinate convention, missing/duplicate markers, degenerate geometry,
  finite complete hand samples, MIDI bounds, perspective/key round trips,
  corrupt/denied storage, and camera/sheet/layout/movement compatibility.
- Workflow cases cover missing markers with retry, hover/rest capture failures,
  validated save, denied writes without navigation, and rechecking before save.
- Vitest is still absent from frontend CI (D3). These are local results;
  Actions execution and reviewer approval remain separate from local results.
- Carl Xu reported successful completion of the seven-step manual calibration
  checklist on 2026-09-28: marker/hand rejection and retry, saved result, reload
  reuse, sheet-loss interruption, corrupt-data recovery and camera-permission
  recovery. See the [passing manual report](manual/2026-09-27_6.2.2.md).
  Browser/device details and exact tested commit were not supplied. This is
  user-reported evidence, not independently observed or measured contact/latency
  verification.


## Session readiness verification (issue #24)

Local Windows execution on 2026-09-28, Node 22.20.0, Vitest 4.1.11,
`feature/24-session-gating`, stacked on #87 commit `71d44b2`:

- 196 tests passed across eight files. New `liveSession.test.ts` has 22 cases:
  invalid/mismatched calibration, missing tracking, transition sequence, startup
  cancellation, fresh identities, stale events, release on interruption,
  watchdog expiry/delayed execution, independent detector freshness, audio
  rejection, malformed events, retry, changed calibration and teardown.
- `recordingControls.test.tsx` now has ten simulated page/coordinator/marker
  cases. Existing pause/resume and calibration tests still pass through the
  gate; new cases cover audio interruption/restart, initial pending-start Stop,
  pagehide and repeated Play during initialization.
- `browserAudioLifecycle.test.ts` now has twelve cases, adding the real
  BrowserAudio owner with mocked context/worklet: startup reset, suspension,
  reset command, explicit reactivation and obsolete-session rejection.
- TypeScript passed. ESLint passed with five pre-existing unused-variable
  warnings in the home page. All 18 contrast pairs and production build passed.
- Vitest is not invoked by CI (D3); Actions evidence remains pending. These
  mocks establish neither device audibility nor physical latency/accuracy.
- Carl Xu reported all manual session-readiness checks passing on 2026-09-28,
  including calibration loss/recovery, audio suspension/reactivation, background
  and navigation, camera loss, startup recovery, Stop/restart and Pause/resume.
  See the [passing manual report](manual/2026-09-28_2.1.6.md). Results are
  user-reported; browser/device details, exact tested commit and per-step
  artifacts were not supplied. No quantitative latency/accuracy claim follows.
  Required independent review remains pending.

## One-octave integration verification (issue #28)

Windows, 2026-09-29, branch feature/28-browser-piano-integration, based on
#24 at 5d5f0b8 plus #137 at 7c2f77c (combined base b37db8d).

- All 213 Vitest tests passed across nine files. The 15 new deterministic
  pianoIntegration cases exercise eight pitches through production DSP, accepted
  note feedback and recording, velocity conversion, observer timing, chords,
  repeated presses, immediate Stop, same-pitch identities, tracking interruption,
  stale producers, audio rejection, invalid keys and invalid velocity.
- recordingControls now has 12 cases: the original ten still pass; added canvas
  highlight gating and immediate-Stop recording assertions use the real page,
  coordinator and geometry with simulated camera/hand/audio inputs.
- TypeScript passed. Lint passed with five existing home-page unused-variable
  warnings. All 18 contrast pairs and the Next.js 16.2.3 production build passed. Vitest remains outside CI (D3); no Actions
  execution is claimed.
- MIDI uses event observation times, independent press identities and normalized
  velocity × 100 for the writer. Existing recorder default-time/pause/export
  tests passed unchanged. Accepted history drains before lifecycle snapshots.
- Carl Xu reported the [manual checklist](manual/2026-09-29_2.1.2.md) passed
  on 2026-09-29, including successful export retest after the separate #141 fix
  for #140. That export fix is not included in PR #139 alone. Browser/device
  details, exact tested commit and per-step artifacts were not supplied.
- This user-reported pass does not establish intentional contact, measured
  finger-speed velocity, deployed cross-browser behavior, under-50-ms latency
  or under-3% errors. Independent review remains pending. This update changes
  documentation only; prior automated results are retained without a rerun.

Merge compatibility at implementation commit fc8f4f6: normal merge against the
resolved dependency base b37db8d produced the identical implementation tree
3142af798b00f2cc5287dd7bcd1d8076c230e90e. A simulated squash of all dependency
contents onto main 614203f conflicts if merged naively (ancestry is lost).
Transplanting only #28, using b37db8d as the merge base, passed with the same
identical tree. The historical transplant check below has been superseded by PR #139
merge reconciliation; do not replay the dependency commits. These checks use the
current heads, not unknown future edits. No existing PR or main was modified.

## MIDI export runtime verification (issue #140)

Local Windows execution on 2026-09-29; fix implementation 45304f6, based on
#139 head 025588e. Edge 154.0.4258.37, Playwright 1.62.1, Next.js 16.2.3.

- Baseline production page: seed a C3 completed take, open export and click the
  final Export button. Browser raised "Cannot read properties of undefined
  (reading 'Track')" in client chunk 15z31avwcs4s~.js; no download occurred.
  The user independently reported the same visible failure; browser unspecified.
- Root cause is the midi-writer-js paths entry targeting build/types/main.d.ts.
  Turbopack compiled the runtime import to undefined. Removing it and adding
  a type-only bridge to the shipped declarations preserves actual runtime code.
- Fixed production build: npm run test:midi-browser passed. Two downloads named
  recording.mid had exact valid MIDI bytes: one track, 128 ticks/quarter,
  120 BPM, C3/MIDI 48, velocity 102 and note-off after 128 ticks (500 ms).
  Both final Export clicks closed the dialog; no browser page errors.
- All 213 Vitest tests, TypeScript, production build and all 18 contrast pairs
  passed. Lint passed with five existing unused-variable home-page warnings.
- Browser regression uses guarded private React state injection for a completed
  take and actual production UI/library/downloads. It intentionally excludes CV,
  physical recording, audible playback, other browsers and timing requirements.
  UI hook changes require updating the fixture; failures are never skipped.
- Source: [browser regression](frontend/midiExport.browser.mjs). CI does not run
  this browser test or Vitest (D3); Actions execution remains pending. No new
  requirement or scope change. Listen remains unfinished; on the reconciled
  branch Delete clears the completed take but lacks browser verification.

User baseline failure and automated fix are recorded separately in the
[manual report](manual/2026-09-29_4.2.3.md); Carl Xu reported the export fix retest passed on 2026-09-29.
## Pipeline diagnostics verification (issue #38)

Executed locally on 2026-09-29 against implementation commit
`a482a18d56fc3713b4725313054866f37b89abc2`, Windows / Node 22.20.0,
Next.js 16.2.3, Vitest 4.1.11 and Playwright 1.62.1.

- All **228 tests in 11 files passed**, including 13 metrics cases and two
  real CameraProvider/mocked-media lifecycle cases. Metrics cases cover
  disabled logging/collection, full-run aggregates versus bounded rolling
  quantiles, invalid and unavailable values, positive/negative clock offsets,
  fresh media-time polls versus actual presentation advances, dropped callback
  gaps, stream resets, stop/restart, copied/bounded snapshots and metadata,
  incompatible workload rejection, repeated resource release, async audio
  closure and isolated paired overhead measurement.
- TypeScript, production build, all 18 contrast pairs and whitespace checks
  passed. Lint passed with the same five pre-existing home-page warnings.
  Source scan found no debug log/info calls in CV/overlay paths.
- `npm run test:performance-browser` passed in headless Edge **154.0.4258.37**.
  Three audio enable/chord/stop + home CV + client navigation cycles completed,
  every created browser AudioContext closed, and there were no page errors.
  MediaPipe initialized with the GPU delegate in all three cycles. At the final
  snapshot, audio contexts/worklet nodes/hand models/marker detectors were zero,
  while the shared CameraProvider correctly retained one track. Worker count was
  unavailable (not implemented). Unit tests separately checked provider teardown
  stops tracks and does not double-decrement after an ended event.

Representative synthetic profile: Intel Core i9-14900K, 64 GiB RAM, 32 reported
logical cores, synthetic 1920x1080 camera reporting 20 FPS, headless audio.
The app requested its normal camera defaults; no keyboard sheet, hands or
calibration were supplied. Initial camera settings were unavailable because
acquisition was still pending; export recorded the actual settings above.
This is a **startup/navigation workload**, not steady intentional playing.
The 29,120.8 ms run observed 785 processing polls, 266 presentation callbacks,
20.028 delivered FPS, 38.809 processing polls/s and 57 missed callback
presentations. Processing can revisit decoded frames and is not camera FPS.

| Software metric | Samples | Whole-run mean ms | Recent p50 ms | Recent p95 ms | Whole-run max ms |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Hand inference | 785 | 12.724 | 8.000 | 12.500 | 2607.200 |
| Marker detection | 161 | 41.763 | 43.500 | 51.000 | 112.200 |
| Presentation-to-callback age | 219 | 18.233 | 14.900 | 46.400 | 59.400 |
| Video callback interval | 263 | 60.752 | 61.500 | 109.900 | 200.100 |

p50/p95 use the latest 256 valid samples at most; negative/nonfinite intervals
are rejected, so not every video callback supplies a valid frame-age sample.
The cold inference maximum must not be represented as warm inference latency.
Contact/collision, event delivery and worker transfer were unavailable in this
uncalibrated fixture; no zero-time claim is made. No physical output was timed.
JS heap snapshots ranged from 5,071,783 bytes at startup to 101,685,956 bytes at
stop. Loading models and uncontrolled GC make this unsuitable as a leak verdict.
Long sessions, native/GPU memory, other hardware and other browsers are unverified.

Instrumentation overhead: six alternating 20,000-call hook pairs after warm-up
reported an average increment of **0.00000917 ms/call**. This is close to timer
resolution and excludes callback registration, caller clocks, snapshots and
export. Matched warm-scene rAF trials (same synthetic input, four seconds each):

| Diagnostics | rAF intervals | Mean interval ms | p95 interval ms |
| :--- | ---: | ---: | ---: |
| Off, first pair | 238 | 16.831 | 66.700 |
| On, first pair | 187 | 21.628 | 77.200 |
| On, reversed pair | 224 | 18.057 | 72.200 |
| Off, reversed pair | 204 | 19.826 | 72.500 |

Pair differences were +4.798 and -1.769 ms in mean interval. These short,
variable trials do **not** establish negligible overhead or a physical latency
pass. Keep diagnostics off for normal playing. The software implementation,
profiling protocol, metric boundaries and reproduction commands are in
[performance documentation](../docs/performance.md). Raw local reports are in
ignored `frontend/test-results/performance/profile.json` and `overhead.json`.
Inventory 2.3.2 remains partial; physical stage/render and worker tests remain
pending. Neither Vitest nor this profiling runner runs in CI (D3); Actions and
reviewer evidence are not claimed.

Merge verification uses dependency base
`b5245ea31fc2c6c3e56608fe9cac4682ab771666` and main
`614203fe00af2db95001a1ce77105ba4dd9b7d52`. All current heads for #136-#141 are
ancestors of that base. Temporary Git merge objects with the resolved dependency
tree verified both a normal merge and a squash transplant of only #38 without
conflicts, with output identical to the feature tree. After real squash merges,
use the documented rebase boundary and rerun checks; later edits and unrelated
contributor PR #113 are not covered. No existing branch or PR was modified.

The required Medium D7 defect is tracked in
[#149](https://github.com/Kakrl/MakeShift/issues/149), with the bug label and
standard severity policy. Its fix is verified locally; issue closure follows
PR merge. No RCA is required under the standard Medium policy.
## Camera feed layout verification (issue #156)

Local execution on macOS, 2026-10-01, Node 26.8.1, Playwright bundled
Chromium 151.0.7922.34, production build served by `next start`.

- `npm run test:layout-browser` passed in 20 layouts: 1024x768, 1440x900,
  1920x1080, 2560x1080 and 390x844, each in the default state, after a
  recording finishes (Export and Delete visible), with the audio error alert,
  and with both. The feed stayed 16:9 within 1%, inside its wrapper and the
  viewport width; on `lg` it matched the calibration camera and about content
  box sizes within 1 px. The session status line stayed above the feed and the
  in-feed calibration message stayed inside the feed.
- Feed sizes, the same in every state: 681x383 (1024x768), 1066x600
  (1440x900), 1545x869 (1920x1080), 2185x1229 (2560x1080) and 358x201
  (390x844). At 2560x1080 the feed, like the calibration camera, extends below
  the viewport.
- Regression check: the earlier fit-to-height layout gave 963x542 at
  1920x1080, smaller than calibration's 1545x869, which this test rejects.
- The completed take is seeded through Home's React hooks and the error through
  Home's LiveSession, with guarded lookups like the MIDI export test. The test
  does not use a physical camera or printed sheet. CI does not run it.
- Source: [browser regression](frontend/cameraLayout.browser.mjs).

## PR #136 review verification

Local Windows execution on 2026-09-29, Node 22.20.0, Vitest 4.1.11,
branch `fix/87-calibration-result`, following review of issue #87 / PR #136.

- Frontend-configured `npx vitest run`: **174 tests passed across seven files**,
  including eleven recording-control integration cases. Five added cases cover
  immediate/ten-second marker cadence, free play across MIDI recording states,
  calibration loss, immediate frame-loss recovery, and stale audio initialization.
  Existing held-key resume and cancellation cases also pass. Audio dispatch is
  mocked; no hardware sound, FPS improvement or physical latency is measured.
- TypeScript, ESLint (five existing unused-variable warnings), all 18 contrast
  pairs and production build passed. Run commands from `frontend/`.
- An initial accidental repository-root Vitest invocation used an unconfigured
  runner and failed dependency/mock resolution; the configured frontend run above
  is the verification result. Its temporary root cache was removed.
- The ten-second cadence permits up to ten seconds before detecting sheet loss;
  frame loss still interrupts on the next animation frame. The earlier user
  manual report predates these edits; new physical/manual verification is pending.
- Vitest remains outside frontend CI (D3); Actions execution is pending.

## Deployment verification (issues #89 and #116)

Local macOS execution on 2026-09-30, Node 26.8.1, Playwright Chromium
151.0.7922.34, branch `feature/116-89-supabase-vercel`.

- `npx vitest run`: **178 tests passed across eight files**, including four
  `/api/health` database-check cases. TypeScript, ESLint (five existing
  warnings), 18 contrast pairs and production build passed.
- `npm run test:deployment` against `next start` passed: five runtime assets
  with expected types, five pages without uncaught errors, three
  enable/play/stop rounds with zero network requests, and camera denial,
  retry, track loss and recovery. With `infisical run --env=dev` and
  `EXPECT_DATABASE=ok`, `/api/health` returned `200 {"status":"ok"}`.
- Regression check: with the camera track-end handler removed, the test failed
  waiting for "Camera disconnected"; it passed again once restored.
- Review follow-up (PR #153): the test now requires the model as
  `application/octet-stream`, waits for MediaPipe (`/`) and both calibration
  detectors to report ready with no displayed alerts, checks fresh preview
  frames from the new stream after each camera retry, and accepts only
  `200 ok` or `503 unconfigured` from `/api/health`. It passed against
  `next start`; it failed with a broken model path (`data-hand-detection`
  reported `error`) and with the calibration preview kept on the old stream
  (timed out waiting for the new stream after the disconnect retry).
- `npm run test:audio-browser` passed with `AUDIO_BROWSER_CHANNEL=chromium`.
- After merging `main` (`0758dea`): 232 Vitest tests across ten files, lint,
  types, contrast, build and `npm run test:deployment` passed. The browser
  audio test, unchanged from `main`, passed 2 of 5 Chromium runs; failures hit
  the soft/loud RMS ratio check (`loud / soft` within 0.1 of 3).
- After merging `main` (`b81c86c`, which adds #148 and the Vitest step from
  #158): 235 Vitest tests passed and 5 expected failures (D21, #162) across 12
  files. Lint, types, contrast, build and `npm run test:deployment` passed on
  all five pages. The Vitest step and its D3 docs now come from #158; this PR
  no longer adds them.
- Vercel preview `make-shift-9t8g9p17h-jaddenkis-projects.vercel.app`
  (protected by Vercel Authentication, checked with `vercel curl`): pages,
  `/audio/*.js`, and the model returned 200 with expected types; the pinned
  jsDelivr WASM returned `application/wasm`; `/api/health` returned
  `200 {"status":"ok"}` using secrets synced from Infisical.
- After previews were made public, `MAKE_SHIFT_URL=https://make-shift-qmefia3is-jaddenkis-projects.vercel.app
  EXPECT_DATABASE=ok npm run test:deployment` passed against the deployed
  preview: all assets, pages, zero-request playing, camera recovery and
  `database: ok`.
- Not covered: real cameras, audible output, Firefox/Safari, backgrounding,
  and the home-page camera overlay (#112). These stay manual or pending.
- GitHub Actions (ubuntu-latest, Node 20, Chromium): [frontend job](https://github.com/Kakrl/MakeShift/actions/runs/36735042554/job/109954414324)
  passed Vitest, the deployment smoke test (without database secrets:
  `unconfigured`) and the browser audio smoke test on PR #153. The first run
  exposed a race in the audio test's navigation-cleanup check, fixed by
  waiting for the context to close.

## PR #138 review verification

Local Windows execution on 2026-09-30, Node 22.20.0, Vitest 4.1.11,
following merge of main at 4dc41ab (PR #136) into feature/24-session-gating.

- All 204 tests passed across eight files, including 25 readiness cases and
  15 page/coordinator/marker integration cases. Named note methods cover press
  pairing, obsolete identities, malformed values and readiness loss. Separate
  deadlines preserve ten-second marker checks and 500 ms hand-tracking expiry;
  continuing hand observations cannot conceal an expired marker observation.
- Combined page coverage preserves free play before recording, through count-in
  and Pause, and after Stop; held notes enter MIDI at capture boundaries without
  retriggering sound. Resume keeps the live session without reinitializing audio.
  Calibration/frame loss, startup cancellation and audio interruption still gate
  playback. Audio and camera hardware are mocked.
- TypeScript, ESLint (five existing unused-variable warnings), all 18 contrast
  pairs, production build and git diff --check passed.
- An accidental root-level Vitest run used an unconfigured runner and failed;
  only the frontend-configured run above is verification evidence. Its temporary
  cache was removed. The new deadline fixture initially advanced its fake clocks
  in the wrong order; corrected before the passing run.
- Inventory ID 2.1.7 preserves PR #136's playback regression coverage, which
  independently used the same 2.1.5 ID as this branch's readiness unit tests.
- The earlier manual pass predates these changes. Physical/manual verification
  of this merged behavior and Actions execution remain pending. Vitest remains
  outside frontend CI (D3); no FPS, detection accuracy or physical latency claim.

## PR #138 follow-up review verification

Local Windows execution on 2026-09-30, `feature/24-session-gating`, working
changes based on `0fecdb5` (Node 22, Vitest 4.1.11):

- All 205 Vitest tests passed across eight files, including 26 live-session
  cases and 15 simulated page/coordinator/marker integration cases.
- The new case preserves a playing session across an 11-second marker gap
  with fresh hand tracking, then verifies invalid calibration releases notes.
  Existing cases verify marker expiry, stale hands and token-paired releases.
- TypeScript and production build passed. Lint passed with five existing
  unused-variable warnings. All 18 contrast pairs passed.
- Readiness now comes from the session; marker geometry uses its returned
  compatibility decision. Both audio adapters share one press-token sink.
- Low-severity review cleanup: repaired UTF-8 mojibake in the inventory and
  removed unused pitch-based audio wrappers, which had no production callers.
- Two-second marker jitter slack is provisional. Hardware timing, physical
  camera/audio behavior and GitHub Actions execution remain unverified.

## PR 139 frontend CI merge repair

On 2026-09-30, restored the coordinator's accepted-event `activePitches`
prop and the missing `Delivery` type import on the PR branch based on
`e0a4a95`. Merge conflict resolution had retained obsolete note callback props
and removed an import still used by the MIDI observer subscription.

Local Windows verification: lint passed with four existing unused-variable
warnings in page.tsx; TypeScript passed; all 228 Vitest tests in nine files
passed; all 18 contrast pairs passed; production build passed.
No test cases changed. GitHub Actions execution for this repair is pending.

## Earlier PR 139 and PR 141 reconciliation evidence

- All 222 tests passed across nine files: 25 readiness cases, 17 page integration
  cases and 16 piano integration cases. Retained both branches' coverage and
  updated feedback expectations for independent recording Stop.
- Added a recording-boundary regression: deferred pre-capture history is drained,
  released notes are excluded, held same-pitch identities and velocities survive
  start/resume, and capture does not retrigger audio. Existing immediate Stop,
  pause/resume, tracking interruption and stale producer cases also pass.
- TypeScript, ESLint (five existing unused-variable warnings), all 18 contrast
  pairs and the Next.js 16.2.3 production build passed. `git diff --check` passed.
  An initial repository-root `npx tsc` invocation did not run the project compiler;
  the passing TypeScript check used the frontend working directory.
- Tests use simulated camera/audio inputs and production offline DSP. No new
  hardware/manual verification, physical latency or detection accuracy claim.
  Earlier manual passes predate this merge. Vitest remains outside CI (D3);
  Actions results are separate.
- Reconciliation keeps #138's named note methods, independent playback and
  marker cadence, #139's timestamped shared consumers, and #137's cleanup.
  The previous squash-transplant instruction is obsolete; #138 remains a
  dependency until merged.

## PR #141 merge reconciliation

Local Windows execution on 2026-09-30, Node 22.20.0, Vitest 4.1.11,
merging PR #139 head `b136e6a` into PR #141 head `b5245ea`.

- Preserved both branches' verification records and the MIDI runtime/type split.
- All 222 tests passed across nine files. TypeScript, all 18 contrast pairs,
  production build and whitespace checks passed. ESLint passed with five
  existing unused-variable warnings in Home.
- The production export regression initially rejected the changed Home hook
  layout. Updated its guarded fixture for the consumer ref added by #139;
  no production change was needed. Lint passed again after the fixture edit.
- `npm run test:midi-browser` passed in Edge 154.0.4258.37 against the new
  production build: two downloads, exact MIDI bytes, dialog closure and no
  page errors. Inventory 4.2.3 retains the seeded-take limitation; no new
  physical recording, camera, audio or latency verification is claimed.
- Vitest and the browser runner remain outside CI; Actions evidence is pending.
  PR #139 remains a dependency until merged. This reconciliation supersedes
  the old instruction to transplant only commits after `025588e`.

## PR #150 merge reconciliation

Local Windows execution on 2026-09-30, Node 22.20.0, Vitest 4.1.11,
merging PR #141 head `045255f` into PR #150 head `b0e8177`.

- Preserved both verification histories and the updated session/recording
  behavior from #141 together with #150's opt-in instrumentation.
- All 237 tests passed across eleven files. TypeScript, all 18 contrast pairs,
  production build and whitespace checks passed. ESLint passed with five
  existing unused-variable warnings in Home.
- Production Edge 154.0.4258.37: MIDI export passed with two downloads, exact
  MIDI bytes and dialog closure. Diagnostics passed three audio/CV/navigation
  cycles with GPU hand models, closed audio contexts and no page errors.
  Final model, detector, audio-context and worklet counts were zero; the shared
  camera provider retained one track. Worker count remains unavailable.
- The profiling fixture uses a synthetic camera without calibration. These
  checks do not establish physical latency, detection accuracy or a memory-leak
  verdict. Earlier manual reports predate this integration; no new hardware or
  Actions result is claimed. Vitest and browser runners remain outside CI (D3).
- This reconciliation supersedes the older squash-transplant instructions.
  PR #141 remains a dependency until merged; its updated branch includes main
  at `4dc41ab`. No test implementations or coverage were added by this resolution.

## PR 141 reconciliation with final PR 139 head

On 2026-09-30, merged PR #139 head `277491a` into the MIDI export fix.
Preserved both verification histories while resolving the README conflict;
retained the export runtime/type split and #139's corrected coordinator types.
Current `origin/main` (`46ed0c7`) is already an ancestor. Merge #139 first;
this branch includes its current contents and is compatible with that order.

Local Windows verification on merge commit `386b3e7`: all 228 Vitest tests
across nine files passed; TypeScript, 18 contrast pairs and production build
passed. Lint passed with four existing Home warnings. The production browser
regression passed in Edge 154.0.4258.37: two downloads with exact MIDI bytes,
dialog closure and no page errors. It uses a seeded take, not physical capture.
No tests changed. GitHub Actions execution for this reconciliation is pending.

## PR 150 reconciliation with updated PR 141

On 2026-09-30, merged PR #141 head `1642bdf` (including PR #139 head
`277491a`) into PR #150 at merge commit `a4de88b`. Preserved both verification
records in the README conflict. Current main `46ed0c7` is already an ancestor.
Merge #139, then #141, then #150; the branch includes these dependency heads.
This supersedes the original dependency transplant instructions.

Local Windows verification: all 243 Vitest cases in eleven files passed;
TypeScript, 18 contrast pairs, production build and whitespace checks passed.
Lint passed with four existing Home warnings. Edge 154.0.4258.37 production
regressions passed: two exact-byte MIDI downloads with dialog closure, profile
JSON export, three audio/CV navigation cycles with closed AudioContexts, and
paired diagnostics off/on trials. No page errors occurred. Final ownership
counts were one shared camera track, zero audio contexts/nodes/hand models/marker
detectors; worker count remained unavailable. Reports are generated under
frontend/test-results/performance/. The synthetic camera and seeded MIDI take
do not verify physical recording, contact accuracy or press-to-sound latency.
No test cases changed. GitHub Actions execution for this reconciliation is pending.

## PR #150 merge verification (2026-10-01)

Merged main at 47400c7 into the diagnostics branch. Preserved main's live
contact pipeline, handedness observations and optional visual debugging.
Detection timing now covers synchronous contact processing and shadow submission;
asynchronous shadow execution, transfer timing and worker counts remain unavailable.

Windows / Node 22.20.0: lint, TypeScript and all 18 contrast pairs passed.
Vitest: 228 passed and 23 failed in 13 files. An isolated checkout of main
47400c7 reproduced the same 23 failures: six calibration workflow cases lack
canvas clearRect in their mock, and 17 recording-control cases lack the
getComputedStyle global. These inherited test-harness failures are outside
this merge-resolution change; no complete suite pass is claimed.
Production build passed. Headless Edge 154 with a synthetic camera passed the
production diagnostics check: three navigation/audio/CV cleanup cycles, JSON
report export and paired off/on overhead trials, with no page errors.
The fixture now profiles a returning visit to accommodate main's onboarding.
Physical camera/audio checks were not run.

## PR #150 review and main reconciliation (2026-10-02)

Merged main `380bc80` into the PR head `6628e25`, preserving deployment/CI,
camera layout, disconnected-camera handling and the existing CV debug defaults.
Kept the profiling script, bounded metrics and idempotent resource accounting.
Shared instrumentation moved from CV to `frontend/src/diagnostics/`; developer
switches now live in `frontend/src/debugFlags.ts`. The panel is hidden unless
`NEXT_PUBLIC_PIPELINE_DIAGNOSTICS=1` is set at build time. Home/calibration
explicitly register their video; initial panel status is idle.

Windows / Node 22.20.0: lint, TypeScript, 18 contrast pairs and production builds
with diagnostics enabled and disabled passed. Vitest: 252 passed across 14 files,
plus main's five expected calibration failures (#162), not five fixed defects.
Two added tests cover explicit video selection/stale cleanup and idle/callback
cancellation; provider mocks now include getVideoTracks and browser userAgent.
The initial panel fixture lacked userAgent; corrected before the passing run.
Default-build browser checks found no panel on Home, Audio or Calibration.
Enabled-build profiling passed in Edge 154.0.4258.48: three audio/CV/navigation
cycles, real JSON export, paired off/on trials and no page errors. All owned
audio contexts/nodes/hand models/marker detectors ended at zero; one shared
camera track remained, workers unavailable. Synthetic camera, no calibrated
keyboard/contact; no physical accuracy, latency or memory-leak claim.
Vitest is now invoked by frontend CI; Actions evidence for this update is pending.
The browser profiling runner remains local-only. Older stacked rebase instructions
are obsolete; current main is integrated directly.


## Recordings library operations verification (issue #124)

Partial non-UI delivery on feature/124-local-recordings-library, Windows,
2026-10-03, Node 22.17.0, Vitest 4.1.11:

- Lint, TypeScript, production build and all 18 contrast pairs passed.
- Full Vitest: 279 passed and five existing expected failures in 16 files.
  Twelve library cases and one filename case were added. The library cases
  use injected in-memory storage, not a real browser restart.
- Chromium 151.0.7922.34: two production MIDI downloads passed, with named
  filenames, exact bytes and dialog closure. The export fixture now skips
  the unrelated first-visit welcome overlay, which blocked the initial run.
- Chromium audio smoke passed; audible hardware was not measured.
- Deployment smoke stalled and was stopped after 45 seconds; no pass claimed.
- Actions execution evidence is pending. Inventory 4.2.1/4.2.2 remain partial:
  home-page integration, library UI, visible quota errors and restart verification
  are not delivered by these operations. See docs/recordings_library.md.


## Recordings library UI verification (issue #124)

Supersedes the partial-delivery status above. Home now loads the library and
saves completed takes on Stop/session interruption. Bare-bones controls replace
export/delete dialogs and the placeholder path field.

- Windows, 2026-10-03: lint, TypeScript, build and all 18 contrast pairs passed.
- Vitest: 281 passed and five existing expected failures across 16 files. Home
  tests cover saved-list rename/delete/remount and Stop with quota failure/retry.
  Existing recording-controls expectations now target the library download action.
- Chromium 151.0.7922.34: seeded production takes survive reload, rename/delete
  persist, two named MIDI downloads have exact expected bytes. The fixture was
  corrected to seed only missing storage, rather than overwrite rename on reload.
- Browser audio smoke passed; physical audible output not measured.
- Full browser restart, Listen and cross-browser behavior remain unverified.
  Deployment check and visual inspection results follow. Actions evidence pending.

- Deployment smoke was stopped at the 45-second limit; no pass claimed.
- Desktop (1280x720) and mobile (390x844) screenshots inspected: plain list,
  rename/download/delete controls readable; no redesign introduced.

### Recordings library component extraction (2026-10-05)

PR #167 review follow-up: moved library UI/state into
`frontend/src/app/midi/RecordingsLibraryPanel.tsx`; the page forwards completed
takes and receives loaded/availability status. On Windows, lint, TypeScript,
Vitest (281 passed, five existing expected failures), all 18 contrast checks,
and production build passed. Production Chromium 151 library reload, rename,
delete, two named downloads/exact MIDI bytes, and audio smoke passed. The build
needed network access for existing Google Fonts. Deployment smoke was retried with network access but stalled in the camera
workflow and was stopped without a pass; no physical camera/audio verification
is claimed.

### Browser-only library initialization (2026-10-05)

PR #167: removed the library initialization effect and zero-delay timer. The
browser-only panel initializes its controller and list directly. Updated
`next/dynamic` test mocks to render the real panel. Lint, TypeScript, Vitest
(281 passed, five existing expected failures), 18 contrast checks, production
build, Chromium 151 library/download checks, and audio smoke passed. The wider
deployment camera smoke remains incomplete as recorded in the extraction
verification above. Physical camera/audio measurements remain unverified.
## Tempo and metronome verification (issue #123)

Local execution on Windows, 2026-10-02, Node 22.17.0, Vitest 4.1.11,
branch `feature/123-persist-tempo-metronome`:

- Frontend lint and TypeScript passed.
- Full Vitest suite: 280 passed and five existing expected failures across
  15 files. Fourteen new cases in `frontend/homePage.test.ts` cover defaults,
  restore-before-save, changes retained across remounts, invalid saved values,
  valid range boundaries and usable controls with blocked reads/quota errors.
- All 18 contrast pairs passed. Production build passed with network access
  for existing Google Fonts.
- Production Chromium 151.0.7922.34 check: changed to 175 BPM/metronome off,
  reloaded and observed both retained; seeded invalid 999 BPM, reloaded and
  observed 120 BPM/metronome on. This was a one-off scripted browser check,
  not a committed browser regression or full browser restart test.
- Production Chromium audio smoke passed (worklet load, rendered amplitude,
  suspension recovery and navigation cleanup). Audible hardware not measured.
- Deployment smoke did not complete: two runs stalled waiting for fresh fake-
  camera frames in `expectLivePreview` on `/calibration` and were stopped.
  The diagnostic run reached that wait after asset/page/offline audio/health
  checks. No deployment smoke pass is claimed; camera recovery remains unverified
  in this environment.
- Actions execution evidence for these changes is pending; existing frontend
  CI invokes the Vitest tests.

### PR #166 review follow-up

2026-10-03, Windows: settings restoration now shares the existing calibration/
welcome mount timeout, retaining the restore-before-save guard. Final newlines
added to this guide and the inventory. Lint, TypeScript, all 18 contrast pairs
and production build passed. Vitest: 280 passed and five existing expected
failures across 15 files. No new test cases; browser checks were not repeated
for this consolidation.

### Device profile verification (issue #125, 2026-10-10)

Windows, production Chromium 151.0.7922.34: new browser ID, trimmed saved
display name, reload persistence, and name changes preserving the ID passed
using the real home sidebar and localStorage. Vitest: 488 tests passed across
24 files, including seven profile cases. Lint, TypeScript, all 37 contrast
checks, production build, and browser audio smoke passed. Home/recording test
dynamic-import fixtures now render the real profile panel. Browser restart,
cross-browser profile behavior, and physical camera/audio remain unverified.
Initial deployment browser check stalled; diagnosed 2026-10-11 below.
Actions evidence pending.

### Local deployment camera diagnosis (2026-10-11)

On Windows with Chromium 151.0.7922.34, the default fake-camera preview did not
advance: video readiness was 4 but currentTime stayed zero. A standalone video
on /audio reproduced the failure without CV processing. Adding `--disable-gpu`
to a temporary copy of the deployment runner restored 60 frame callbacks over
three seconds. All original deployment assertions then passed on a fresh
production server at port 3001: five assets, five pages, three local audio rounds
with zero note requests, unconfigured database, and camera denial/retry/loss/
recovery. The temporary runner was removed; the committed default runner was
not changed. This verifies software capture with GPU disabled, not physical
camera behavior or hardware GPU correctness. A pre-existing server at port
3000 separately timed out during home MediaPipe initialization.

### Device profile review fixes (2026-10-14)

PR #189: profile saves reread storage, preserve an existing saved ID, return the
reconciled profile, and update panel state from that result. The empty-ID
fixture uses the actual direct storage shape and asserts a generated replacement.
Windows: lint, TypeScript, 489 Vitest tests in 24 files, 37 contrast checks and
production build passed. Chromium 151.0.7922.34 against production port 3189
passed the actual two-tab initial-quota-failure/retry sequence and reload,
keyboard layout and audio smoke. All deployment assertions passed with the
previously diagnosed local --disable-gpu workaround in a removed temporary
runner; the committed runner is unchanged. Physical hardware was not measured.
Actions execution for this follow-up is unverified.

## Continuous metronome (#206)

The initial timer-based implementation at 107b417 passed automated checks, but
Harry's camera-device test exposed absent live accompaniment and unstable timing
during other actions. Those results supersede any inference that the earlier
automation established correct physical behavior. The [manual report](manual/2026-10-25_MET-04.md)
records the failures and missing environment details; physical retest is pending.

The revised implementation uses an AudioWorklet for sample-frame click timing
and synthesis. Home integration uses the real controller and processor with a
simulated audio transport, rather than a separate mock metronome clock. Tempo
edits now commit on Enter/blur (shared behavior with #204); typing alone leaves
the active/persisted BPM unchanged. The earlier tested revision used 120 BPM; the subsequent upstream merge
preserves #204's merged 60 BPM default.

Local revision verification, 2026-10-25, Windows, revision following 107b417 on
`feature/206-continuous-metronome`: lint, TypeScript, full Vitest
(546 passed, one existing skip), all 37 contrast pairs and production build
passed. Build required network access for the configured Google Fonts.
MET-01 includes nine processor/controller cases. Existing Home and recording
regressions pass; MET-02 includes real MIDI parsing to exclude metronome notes.

Against the production server on port 3206, Chromium 151.0.7922.34 passed
MET-03: live RMS 0.14495; three consecutive beat notifications during a deliberate
1.8-second main-thread stall had sample-frame spacing within one sample of
500 ms. Pause/toggle silence, resume/muted count-in and close/reprepare passed.
This verifies generated graph timing, not acoustic output or live-CV behavior;
UI notifications and recorder reactions can still be delayed by UI stalls.
Existing browser audio and keyboard-layout regressions also passed.
Deployment smoke passed using a temporary runner copy with `--disable-gpu`
for the known local simulated-camera stall: five assets/pages, three play/stop
rounds without per-note requests, and camera denial/recovery. The committed
runner is unchanged; database was unconfigured. The temporary copy was removed.

Run MET-03 from frontend with a production server running:
`MAKE_SHIFT_URL=http://127.0.0.1:3000 AUDIO_BROWSER_CHANNEL=chromium node ../tests/frontend/metronome.browser.mjs`
(PowerShell: set environment variables separately.) The harness loads the actual
controller/worklet and stubs diagnostic accounting only. GitHub Actions execution
and camera-device retest remain pending. No physical latency claim is made.

### Metronome default-off follow-up (#206)

User-requested behavior: metronome starts off on every page load, independent
of any legacy stored toggle. Valid saved tempo is retained; subsequent settings
writes contain tempo only. PREF-01/PREF-02 and MET-02 cover remount, legacy
true/false/invalid toggle fields, storage failures and explicitly enabled live
accompaniment. Local 2026-10-25 verification passed: lint, TypeScript, 548 Vitest cases
(one existing skip), 37 contrast pairs and production build. Metronome, keyboard-layout and audio browser checks passed in Chromium
151.0.7922.34. Deployment smoke passed with the existing temporary local
GPU workaround; the committed runner is unchanged. Actions execution remains
pending. The reported physical
live-accompaniment failure is still unresolved; this preference change does not
claim to fix it.

### Independent metronome follow-up (#206)

The toggle now starts its own click context without piano Enable audio or
calibration; tempo/meter unlock after preference restoration. Recording/piano
readiness remains unchanged. Recording pause silences clicks, Resume counts in,
and Stop returns to enabled standalone clicks. Piano tracking interruption
closes any take/cancels count-in without stopping standalone accompaniment.
Backgrounding turns the toggle off and cancels pending startup; returning does
not restart it. Audio failure uses a plain alert. The off-on-load/no-persistence
policy remains in place.

MET-02 now runs the real controller and processor through simulated transport
for no-calibration playback, pending-toggle cancellation and backgrounding.
MET-03 additionally exercises real Home with camera denial, asserting audible
graph output without clicking piano Enable audio and silence after toggle-off.
Local 2026-10-25: lint, TypeScript, 551 Vitest tests (one existing skip),
37 contrast pairs and production build passed. Chromium 151.0.7922.34 passed
the real Home camera-denied toggle test (click RMS 0.14496, toggle-off silence),
worklet timing under a 1.8-second page stall, keyboard-layout and browser-audio
regressions. Deployment smoke passed with the established temporary local
GPU workaround; the runner is unchanged and the temporary copy removed.
GitHub Actions and physical listening remain unverified.

### MET-04 manual retest, 2026-10-25

Harry confirmed all seven behavior checks passed: off after reload, standalone
toggle, Enter/blur tempo edits, qualitative steadiness under other actions,
record/pause/resume/Stop, MIDI exclusion and background/navigation cleanup.
Environment is the same Windows 11 ROG Flow X13/Chrome/webcam/speaker setup as
the earlier MIDI test; this run used localhost with npm run dev. The [manual
report](manual/2026-10-25_MET-04.md) records the user-reported pass and earlier
failures. The tester confirmed device commit 2cf30d0. No quantitative physical timing claim.

### Countdown synchronization observation (#206)

Harry reported noticing visual countdown/audio beat mismatch during manual
testing of 2cf30d0. Audio is timed in the worklet; visual updates and the recorder
reaction to completion run after main-thread message delivery. The observed
offset/frequency and recording-start alignment were not measured. Retain this
as a known limitation for later investigation; the functional manual pass does
not establish visual/audio synchronization. See the MET-04 report.

## Tempo input editing verification (issue #204, 2026-10-17)

Windows, Chromium 151.0.7922.34, production port 3204: default 60 BPM, real
per-digit editing/clearing without saved changes, Enter and blur commits,
invalid entry preserving 120 BPM, plain error, Escape restoration, and 90 BPM
reload persistence passed with no uncaught page errors. Developer mode enabled
the settings for this UI-only check; no camera/detection pass is inferred.

Lint, TypeScript, 537 Vitest tests across 27 files (one existing skipped
recordingControls frame-loss case), all 37 contrast checks and build passed.
Seven new home-page cases cover draft/persisted separation, invalid values,
Escape and valid boundary commits. Existing default/fallback, storage failure,
remount and 60 BPM count-in fixtures were updated. Recording-controls fixtures
explicitly restore 120 BPM to retain existing lifecycle timing assertions.
Keyboard-layout and audio browser checks passed. All deployment assertions
passed using the previously documented local --disable-gpu workaround in a
removed temporary runner; committed deployment configuration is unchanged.
GitHub Actions execution for this change remains unverified. No physical audio
or metronome scheduling accuracy is claimed.

### Tempo invalid-entry display follow-up (2026-10-17)

Invalid Enter/blur submissions now restore the active BPM in the field and
announce that tempo is unchanged. Free typing remains unrestricted until
submission. Focused home-page regression: 38 cases passed, including invalid
blur values and invalid Enter after applying a non-default 90 BPM. This
follow-up adds one regression (eight new #204 cases total). Changed-file lint, TypeScript and production build passed. Production Chromium
verified invalid Enter and blur restoring applied 90 BPM, unchanged stored
90 BPM, error feedback and Escape cancellation. Earlier complete-suite/browser
results above predate this one-line display follow-up.
## Live pedal verification (#176)

2026-10-23 local Vitest, lint, TypeScript, contrast and production build evidence
is recorded in [PD-03](manual/2026-10-23_PD-03.md). New tests are in
pedals.test.ts and pedalControls.test.tsx; browserAudioLifecycle.test.ts adds
ordered pedal transport and overload recovery. Carl Xu manually tested the
localhost pedal branch on 2026-10-23 and confirmed all pedals behave as intended
and can be programmed. This is a reported functional pass; automated browser
checks, specific device/environment details, detailed edge-case verification,
live-CV profiling and physical latency evidence remain pending.

Issue #205 user follow-up (2026-10-27): Carl Xu tested the localhost build at 4ea7a38 and confirmed it works as intended. See the CI-04 report's user confirmation; detailed hardware/scenario and physical measurement evidence remains pending.

## Playing recovery and alignment (issue #220)

Local verification on 2026-10-29, Windows, Node 22.20.0, branch
`feature/220-playing-recovery-alignment` (working tree based on `99bd9fd`):

- `npm run lint` and `npx tsc --noEmit` passed.
- `npx vitest run`: **710 passed, one existing frame-loss test skipped**, 37 files.
  Added structured reason precedence/copy and realignment/stale-session cases in
  liveSession; nine sheetAlignment component cases; three Home/coordinator/marker
  integration cases for displacement/miss/realignment, audio/camera and tracking
  recovery. Existing count-in audio failure retains its distinct message.
- `npm run test:contrast`: all 37 existing token pairs passed. Legend uses
  ink/surface (16.67:1); comparison strokes white/dark (19.91:1) and
  accent-light/dark (9.87:1) with a dark backing stroke. Video-pixel contrast is
  not a measured guarantee; solid/dashed shapes provide non-color cues.
- `npm run build` passed. The sandbox's initial font downloads failed;
  rerunning with network access succeeded without source/config changes.
- Production server, `MAKE_SHIFT_URL=http://127.0.0.1:3001`, Edge
  **156.0.4314.50**: deployment, keyboard-layout and browser-audio runners passed.
  Deployment loaded eight assets and five routes, exercised three local audio
  rounds without note requests, and camera denial/retry/loss/recovery. Database
  was unconfigured. Browser audio decoded 19 samples at 48 kHz, reported
  111,179,616 decoded bytes and 0.5716 ten-voice peak; offline registers,
  suspension recovery and navigation cleanup passed. This is graph output,
  not physical audibility or latency.
- `BROWSER_CHANNEL=msedge node ../tests/frontend/recovery.browser.mjs`
  passed: 320/390/1440px legend/page bounds, saved outline with missing current
  geometry, one primary resolution-mismatch status, non-live legend, Tab/Enter
  calibration navigation. Fake camera, no physical sheet/hand verification.
- Chromium checks were attempted with the installed browser path but could not
  spawn (`spawn UNKNOWN`); Edge supplied the browser evidence. The sandboxed
  server was unreachable from the external browser; an external production
  server resolved it. Vitest initially hit temporary-file rename permissions;
  the complete reported run used the external execution environment.

No new Actions execution is claimed. No real screen-reader, physical camera,
listening, usability or latency pass is claimed. The dated human procedure and
pending environment/step results are in [REC-04](manual/2026-10-29_REC-04.md).
Existing thresholds and contact/session safety remain unchanged. Source tests
run in existing frontend CI; the new recovery browser runner is manually invoked.

PR #238 also addresses defect [#226](https://github.com/Kakrl/MakeShift/issues/226) through the same readiness messages and saved/current sheet-reference comparison. Marker detection is distinguished from compatible calibration, and restoration requires a matching complete scan plus explicit Enable audio. Standalone metronome behavior is outside this change. No additional execution is claimed by this documentation/linkage update; physical recovery with knuckles enabled and recalibration at the new pose remain pending in REC-04.

### Visible alignment timing guidance (PR #238 follow-up)

2026-10-29: the alignment legend now visibly says, "After realigning, allow about 10 seconds for checking. Once ready, select Enable audio." This replaces screen-reader-only timing text; scan cadence and readiness gates are unchanged. REC-02 checks that the guidance is not marked sr-only. REC-05 verifies actual visible dimensions and that the complete guidance fits inside the camera at 320/390/1440px, alongside existing keyboard/status checks.

Full Vitest rerun: 710 passed, one existing skip, 37 files. Lint, TypeScript, 37 contrast pairs and production build passed. Edge 156.0.4314.50 recovery, deployment, keyboard-layout and audio browser checks passed against the final port 3001 build with fake media. Prior Chromium spawn limitation remains; database unconfigured, no physical camera/audio or real screen-reader execution claimed.

## PR #238 review verification (2026-11-02)

Windows, Node 22.20.0: 718 Vitest tests passed across 37 files, with the
existing frame-loss skip. TypeScript, lint, all 37 contrast pairs, the standard
Turbopack production build and whitespace checks passed. Eight added REC-02
cases cover hiding the guide outside alignment recovery, missing-marker display,
restored-readiness hiding and a decorative SVG swatch. Existing camera-space,
scan expiry and geometry tests remain in place.

Edge 156.0.4314.58 passed deployment, keyboard-layout, production audio and
recovery browser runners against the production server on port 3238. Recovery
checked 320/390/1440px bounds, visible wait guidance, missing-current-scan
outline, camera mismatch and keyboard calibration navigation. Audio checked
real decoded samples, output, interruption recovery and cleanup. Fake media and
digital output do not establish physical camera, acoustic or screen-reader
results. Chromium launch failed with `spawn UNKNOWN`; database unconfigured;
new Actions evidence pending.

The initial sandbox test attempt was blocked by temporary-file rename permissions.
The successful suite ran outside that sandbox. A dependency junction prevented
Turbopack's first build attempt; a clean local dependency install allowed the
standard build to pass. An interim Webpack attempt failed on the existing
OpenCV `fs` import; no build configuration was changed.

### Upstream integration before PR (#206)

Merged upstream main at cba7323, retaining #204/PR #218's 60 BPM default and
step=1 input, the pedal clear action on recording Stop (#176/PR #221), CV changes
and all added upstream tests. Local 2026-10-25: lint, TypeScript, 596 Vitest
cases (one existing skip), 37 contrast pairs and production build passed.
Manual MET-04 remains evidence for the confirmed tested commit 2cf30d0; this
upstream integration was verified automatically, not claimed as a second
physical-camera run. Chromium 151.0.7922.34 passed MET-03 including real Home camera-denied
playback/mute (RMS 0.14496), audio-thread timing under a 1.8-second UI stall,
and keyboard-layout/audio regressions. Deployment smoke passed with the
established temporary local GPU workaround; committed runner unchanged,
temporary copy removed, database unconfigured. Actions execution pending.

## Metronome failure isolation (PR #223 review comment 1)

Local verification 2026-10-31: Enable audio prepares piano audio independently.
Failed count-in preparation leaves new recordings stopped or existing takes
paused, with a separate retry error. Click interruption cancels a pending
count-in without interrupting piano playback or an already active recording.
Four added simulated Home regressions cover these paths; recordingControls
passed 37 cases with one existing skip. The full Vitest suite passed 600 cases
with one existing skip across 33 files. Lint, TypeScript, all 37 contrast pairs
and the production build passed (font downloads required network access).
Production Chromium 151.0.7922.34 keyboard-layout and audio browser checks
passed. Deployment smoke first failed on sandbox CDN access; the network-enabled
retry stalled without a result and was stopped, so deployment smoke is unverified.
Physical camera/audio testing and new CI execution remain pending.
Count-in timestamp alignment and failed-context cleanup are separate review
comments and are not changed by this follow-up.

## Metronome preparation cleanup (PR #223 review comment 3)

Local verification 2026-10-31: unsuccessful preparation now releases its owned
context, callbacks, partial node and message port. Shared close logic preserves
ownership checks so a late failure from a retired attempt cannot close a newer
context. Resume is called inside the guarded preparation path, still directly
from the gesture before awaiting module loading.

Five new controller regressions cover synchronous resume exceptions, rejected
resume, module loading failure, connection failure, fresh-context retries and a
late rejected module after close/reprepare. All 14 metronome cases passed; the
full suite passed 605 cases with one existing skip across 33 files. Lint,
TypeScript, all 37 contrast pairs and the production build passed. Production
Chromium 151.0.7922.34 audio and keyboard-layout browser checks passed.
Deployment smoke was not repeated after the earlier stalled run documented
above; physical camera/audio testing and new CI evidence remain pending.
Recording-clock synchronization remains follow-up issue #225.

## Audible recording count-off (#227)

Local verification 2026-11-01 on feature/227-audible-count-off, based on PR #223
commit 88f0fa1: Start/Resume count-offs are audible independently of continuous
accompaniment. The toggle remains unchanged and defaults off. With it off, the
completion boundary adds no click and recording proceeds silently. Stop cancels
remaining count-off beats. Existing tempo and meter interpretation are retained.

The production processor cases cover 3/4/6-beat count-offs, silent completion,
toggle-off during a click, cancellation, pause and enabled accompaniment. Home
integration covers toggle-off Start/Resume, cancellation of both, unchanged
toggle, and parsing real exported MIDI to find only one piano note-on/off pair.
The simulated transport now observes count-off clicks even with accompaniment
off. All 18 metronome tests passed; recordingControls passed 40 with one existing
frame-loss skip. Full Vitest: 612 passed, one existing skip across 33 files.
Lint, TypeScript, all 37 contrast pairs and the production build passed.

Production Chromium 151.0.7922.34 metronome checks passed, including audible
toggle-off count-off, silent completion/accompaniment, pause, standalone Home
without camera permission, close/reprepare, and sample spacing through a busy
UI thread. Production audio and keyboard-layout browser checks also passed.
These are automated graph/simulated-CV results, not a physical listening pass.
Deployment smoke again stalled without a result and was stopped; it remains
unverified. Manual count-off listening and new CI execution remain pending.
No manual report is claimed. Synchronization work remains issue #225.
### PR #248 review verification (2026-11-13)

Based on merged revision `8727b749a82d1ac37d1e6e29c844d7da1bc3b3ae`,
added a 6/8 case with accompaniment off. At 120 BPM and 48 kHz it verifies
six audible clicks spaced 12000 frames (250 ms) apart, completion at frame
72000 (1.5 seconds), and silence afterward. All 25 metronome tests and the
TypeScript check passed locally. This new case has not yet run in Actions.

The unmodified merged revision passed
[frontend CI](https://github.com/Kakrl/MakeShift/actions/runs/43522599208/job/132220338681):
853 tests passed, one skipped across 47 files, with lint, types, contrast,
build and the configured browser checks passing. Its separate local production
build and `metronome.browser.mjs` rerun passed in Chromium 151.0.7922.34:
live output, busy-thread spacing within one sample of 500 ms, pause silence,
resume, audible toggle-off count-off then silence, standalone Home toggle/mute
with camera denied, and cleanup/reuse. No acoustic listening measurement.

## PR #238 main merge (2026-11-02)

Merged main at b1700ee after #233/#235 landed. The Home conflict retains the
production metronome controller and count-in input gate from main, using the
recovery session's parameter-free interruption API. Both verification histories
and all recovery overlay changes are preserved.

Windows / Node 22.20.0: 746 tests passed across 38 files, one existing frame-loss
skip. Lint, TypeScript, all 37 contrast pairs, the standard production build and
whitespace checks passed. Edge 156.0.4314.58 passed deployment, keyboard-layout,
audio, recovery, count-in gate and metronome browser runners on port 3238.
Count-in output was exactly zero while gated; independent clicks continued.
Metronome checks included camera-denied Home playback and audio-clock spacing
under a busy UI thread. Recovery checked 320/390/1440px and keyboard navigation.
Database unconfigured; fake media/digital output only, no physical sensing,
acoustic or screen-reader pass. New Actions execution remains pending.

## PR dependency review workflow (#197, first part)

Local 2026-11-06 on chore/197-dependency-review. Added a PR workflow for frontend
manifest/lockfile changes and edits to the workflow itself. Official dependency
review action v5.0.0 is pinned to a1d282b36b6f3519aa1f3fc636f609c47dddb294,
verified against its release tag/commit. The check fails on introduced known
high/critical findings with read-only contents access, vulnerability checking
enabled, license policy disabled, and no PR comments. No project package is
installed or executed by this workflow. Existing package versions and the
lockfile are unchanged. Branch protection is untouched. On 2026-11-07, Harry
reported administrator confirmation that Dependabot alerts are enabled and
malware alerts were also enabled. Alert triage ownership and the human review
procedure are documented in docs/dev_process.md. No settings were changed by
this workflow or independently verified by the agent.

Actionlint 1.7.12 passed for .github/workflows/dependency-review.yml. Its official
Windows archive was downloaded to a temporary directory and verified against
the release SHA-256 checksum; no binary or dependency was added to the repo.
On 2026-11-07, the clean comparison passed on PR #269 at revision
`b103a9f2329e43292631597e711a21778a7746f3`
([job log](https://github.com/Kakrl/MakeShift/actions/runs/42398149038/job/128479890167)).
The logs show a dependency comparison and no introduced high/critical findings.
This confirms workflow execution and dependency-review API access, superseding
the earlier inconclusive API probes. Harry elected to skip the controlled
known-vulnerable update test at this checkpoint; blocking behavior was then
unverified. This was superseded by the [completed DEP-01 negative control](#dependency-review-rejection-verification-dep-01-2026-12-05). See the retained verification
procedure in docs/dev_process.md and inventory entry DEP-01.

### PR #269 dependency scopes review fix (2026-11-14)

Explicitly set `fail-on-scopes: runtime, development, unknown` so the action
also rejects introduced high/critical findings in development dependencies and
dependencies without a classified scope. The earlier clean runs used the
action's default runtime scope; they do not verify this expanded configuration.
The controlled vulnerable-update rejection test remains skipped by author
decision, as recorded above. Actionlint 1.7.12 and `git diff --check` passed;
the scope input and its values were checked against the pinned action's
`action.yml`. The expanded-scope clean check passed at `6994a1e` on
2026-11-14 ([job](https://github.com/Kakrl/MakeShift/actions/runs/43597152952/job/132453993053)); logs confirm runtime, development
and unknown scopes. Vulnerable-update rejection was unverified at this checkpoint; see the completed [DEP-01 rejection verification](#dependency-review-rejection-verification-dep-01-2026-12-05).

## Count-in synchronization diagnostics (#225)

Local 2026-11-05 on fix/225-count-in-sync, based on upstream 3ff061b.
In the initial test-only phase, application behavior was unchanged. An optional simulated-transport delivery hook
queues worklet notifications while the real processor clock and simulated fresh
camera observations continue. This isolates message delay from tracking expiry;
it is not a full simulation of a blocked browser or camera hardware.

Command from frontend: npx vitest run ../tests/frontend/recordingControls.test.tsx
-t "#225 diagnostic". Three prospective regression assertions fail, and one
cancellation control passes. At that phase these tests were intentionally left failing until the behavior
fix. The subsequent implementation results are recorded below; the original
failures remain evidence of discovery.

- At 300 BPM, deliver the first queued beat at 650 ms: the real Home DOM shows
  1 instead of the current audio beat 4 (which began at 600 ms).
- Deliver Start completion 200 ms late: the next captured note starts at 0 ms
  instead of 200 ms relative to the actual count-in completion boundary.
- Deliver Resume completion 200 ms late: the next note starts at 100 ms instead
  of 300 ms after including the preceding 100 ms of active recording.
- Stop before delivering the delayed completion: no take starts and recording
  controls return to stopped. The stale generation is rejected.

The visual result establishes a stale DOM update after notification handling,
not that a user necessarily sees every queued number painted. React/browser
batching and actual paint cadence remain to be measured. Real browser timing,
physical camera load, animation perception, acoustic latency and CI execution
are unverified. The 220 ms animation exceeds a 200 ms beat at 300 BPM in 4/4,
but its contribution to the reported lag is not established.

Full-suite diagnostic run: 772 passed, three #225 assertions failed, one
existing skip across 40 files. Lint and TypeScript passed. git diff --check
passed. No production build or browser test was run for this test-only phase.

## Count-in synchronization verification (#225)

### PR #266 merged-main verification (2026-11-13)

Merged upstream main `4a8d2b4c3f460735a37317823689ab2f22478784` after review
fix commit `9f62996`. The only textual conflict was the known-defects table:
kept main's newer #224 non-reproduction status and this PR's #225 verification
status. Product code and tests merged automatically and were verified together.

Merged local checks passed: lint, TypeScript, 860 Vitest cases with one existing
skip across 47 files, all 37 contrast pairs, production build and whitespace.
Production Chromium 151.0.7922.34 passed `metronome.browser.mjs`, including the
same-task pre-beat-4 stall and no stale callbacks; completion carried a boundary
approximately 209.1 ms before callback receipt. Other browser suites and
physical-device checks were not rerun for this merge. New Actions execution is
pending; this local merge has not been pushed.

### PR #266 first-beat review fix (2026-11-13)

The controller now waits for the output clock to reach the scheduled first
beat before reporting a countdown number. Home uses zero as a pending count-in
state, retaining the overlay, disabled Record/settings and available Stop while
withholding the animated number. Start and Resume both use this state.

A controller regression simulates buffered output before the first beat,
checks first-beat notification at the boundary and cancels a queued visual
callback on Stop. Two Home integration cases cover pending Start/Resume,
first notification and Stop while waiting. Existing meter and storage tests
now wait for simulated beat delivery before expecting an animated number.
Local Windows verification: 785 tests passed, one existing skip across 40
files; lint, TypeScript, all 37 contrast pairs, production build and
`git diff --check` passed. Browser and physical-device checks have not been
rerun for this follow-up; no new Actions execution is claimed. The two other
review requests about delayed callback and browser-stall fixtures were still
open at the end of this first-fix verification.

### PR #266 delayed completion review fix (2026-11-13)

The simulated audio transport now has an optional animation-callback delivery
hook alongside worklet-message delivery. The Start/Resume timestamp regression
holds both paths from 600 ms until 1000 ms, past the 800 ms count-in boundary.
Before releasing callbacks it checks the actual recorder remains stopped or
paused, the overlay is present, and both callback queues are nonempty. After
release it checks the recorder is recording and retains the existing note
offset assertions (200 ms for Start, 300 ms for Resume).

All 63 recording-controls tests passed with one existing skip. A controlled
mutation temporarily removed Home's scheduled Start/Resume timestamp arguments:
both regressions failed at their note-offset assertions (0 instead of 200 ms,
100 instead of 300 ms). The source was restored immediately. This demonstrates
the updated cases detect callback-time timestamps. After restoration, the full
suite passed (785 tests, one existing skip across 40 files), along with lint
and TypeScript. New Actions evidence remains pending.

### PR #266 browser-stall review fix (2026-11-13)

The production browser probe now detects its 550 ms output-clock threshold,
asserts beat 3 was the last displayed beat and that beat 4 has not started,
then blocks for 450 ms in that same browser task. There is no intervening
Playwright round trip. It retains assertions that completion is the only
post-stall notification and carries an earlier scheduled audio boundary.

Chromium 151.0.7922.34 passed the updated probe against the local production
build containing the first-beat fix: idle callbacks were ordered at 300 BPM,
no stale beat followed the stall, and the completion boundary preceded callback
receipt by approximately 211.6 ms. Existing busy-thread click spacing remained
within one sample of 500 ms; pause/mute, resume, standalone Home with camera
denied, and cleanup/reuse also passed. Targeted browser-test lint and
`git diff --check` passed. These are digital audio/controller checks; no new
physical listening or camera validation, other-browser result or Actions
execution is claimed.

Local implementation verification 2026-11-05. The processor reports sample-frame
count-in metadata; the controller derives current progress from audio output
position, samples on animation frames and emits only changed current beats.
Start/Resume take a converted scheduled completion timestamp. Visual effects
last at most half the denominator-note interval, capped at 120 ms. Settings,
#205 input gating, cancellation, pause exclusion and live click timing remain
in force. Count-off audibility is still separate #227 / PR #248 work.

All four MET-05 regression cases now pass, including the three original failing
assertions. The cancellation control now defers all messages (including the
initial timeline), ensuring Stop occurs before any start authorization; once a
timeline has arrived, its completion no longer needs a completion notification.
MET-01 adds 20/120/300 BPM clock-only progress, late-duplicate suppression and
boundary conversion. Recorder tests cover explicit timestamps and rejection of
negative/nonfinite values without changing stopped/paused state.

Full Vitest run: 782 passed, one existing skip across 40 files. Lint, TypeScript,
all 37 contrast pairs and production build passed. Production Chromium
151.0.7922.34 metronome, piano audio and keyboard-layout browser checks passed.
The metronome probe verifies ordered idle callbacks at 300 BPM, then stalls the
main thread for 450 ms across completion. It emits completion without replaying
an obsolete beat and reports the scheduled boundary about 209.8 ms before callback
receipt. This probe exercises the real controller/output clock, not full Home
camera rendering or physical acoustics; Home/recorder integration uses simulated
CV and transport. Existing 1.8-second busy-thread click spacing remains within
one sample of the expected 500 ms interval. Production sampled-piano register,
suspension/recovery and navigation checks passed. New Actions evidence pending.

A blocked main thread can still freeze the display and delay release of the
count-in input gate. Missed/suppressed notes are not reconstructed. These automated results alone
do not establish physical camera/listening behavior, an absolute visual/audio
offset or compatibility in other browsers. A later user-operated device test
is recorded below. Deployment smoke is recorded separately below.

Deployment smoke on this revision again stalled without a result and was
stopped. It remains unverified; no camera readiness or physical listening pass
is inferred from the other checks. git diff --check passed.

### User-operated synchronization retest (MET-06)

Harry confirmed the complete Start/Resume, 120/300 BPM in 4/4 and count-in Stop
checklist worked well on 2026-11-05 at 5022324, using localhost/npm run dev and
the unchanged Windows/Chrome/camera setup from MET-04. The
[dated report](manual/2026-11-05_MET-06.md) records qualitative results and
explicit limits: no offset measurement, new recording evidence, MIDI export
check, deliberate stress, other browser, or #227 toggle-off count-off test.
Review sign-off remains pending. This does not replace the stalled deployment
smoke result or establish production-hosted behavior.

## PR #266 conflict resolution (2026-11-16)

Merged main at `56c46a8`. The simulated metronome keeps delayed notification
and frame delivery alongside audible count-offs with the continuous metronome
disabled. Both behaviors passed together in the real Chromium worklet.

Lint, TypeScript, 877 Vitest tests (one existing skip, 48 files), all 37 contrast
pairs and the production build passed on Windows. Chromium 151.0.7922.34 passed
the metronome, deployment, keyboard-layout and audio checks with the local
production server. The stalled countdown retained a boundary about 208 ms
before callback receipt. Database and physical audio were outside this run.
The build temporarily expanded the Turbopack root for the dependency junction.

## Piano sheet download verification (issue #236)

On 2026-11-08, two runs of the pinned generator produced identical ZIPs.
The archive passed CRC checks and contained exactly the starter and extension
PDFs, each byte-identical to the checked-in print file.

Lint, TypeScript, contrast and the production build passed. Vitest passed
771 tests across 40 files with one skip. Edge 157.0.4341.42 passed the
deployment, keyboard layout and audio browser suites against the production
build. The deployment suite downloaded the same archive from Home and
Tutorial at 320px, confirmed neither click navigated away, and verified the
ZIP response content type. The Playwright Chromium executable failed to
launch on this Windows host. Actions execution is pending.

On 2026-11-16, merged main at `9c901d3` and made the ZIP download label
visible on Home. Lint, TypeScript, 877 Vitest tests (one existing skip),
all 37 contrast pairs and the production build passed. Chromium 151.0.7922.34
passed deployment, keyboard-layout and audio checks on the local production
server. At 320px, both links displayed the download label before activation,
served the expected ZIP and left the page open. Both archived PDFs matched
the checked-in originals by SHA-256. The database was unconfigured.

## Qualifying replays verification (issue #290)

Added `replayPlayer.test.tsx`, `replays.browser.mjs` and the disposable
`database/recording_replays.sql` regression. Extended `playbackTimeline`,
`recordingsApi`, `shareQuery` and `songsDialogFind` suites. Inventory
REPLAY-01 through REPLAY-05 distinguish simulated, embedded SQL and production
browser coverage. Existing PB, API and SF rows retain historical evidence and
record this regression rerun.

Local execution on Windows, Node 22.17.0, 2026-11-19:

- `cd frontend && npx vitest run`: 943 passed, one existing skipped test,
  50 files passed. The five affected Vitest suites alone passed 132 cases.
- `npm run lint`, `npx tsc --noEmit` and `npm run test:contrast`: passed
  (37 contrast pairs). A first lint run found unused arguments in new mocks;
  those were corrected before the passing run.
- `npm run build`: passed with network access. The first restricted run
  could not fetch the application's existing Google Fonts.
- Production server: `npm start -- -p 3290`. With
  `MAKE_SHIFT_URL=http://127.0.0.1:3290`, run
  `node ../tests/frontend/replays.browser.mjs`: passed in Chromium
  151.0.7922.34. It checks real playback and client HTTP requests with
  intercepted API responses, not the hosted database. No calibration or
  physical camera is required. The replay browser test is not added to CI.
- `npm run test:keyboard-layout-browser`, `npm run test:ui-selenium` and
  `AUDIO_BROWSER_CHANNEL=chromium npm run test:audio-browser`: passed.
  Selenium required network access to obtain its driver. Audio smoke checks
  rendered output and lifecycle; it is not a physical listening test.
- `npm run test:deployment`: the first restricted run failed to reach its
  existing MediaPipe CDN URL. The network-enabled rerun did not finish and
  was stopped; no pass is claimed for the general deployment smoke runner.
- SQL regression passed in temporary PGlite 0.5.17, installed outside the
  repository (not a product dependency). A local Node harness created the
  Supabase roles (service_role with BYPASSRLS), expanded the script's psql
  relative includes and executed the complete transaction. It exercises real
  PostgreSQL SQL, thresholds, legacy note preservation, counts/timestamps,
  role grants and view ranking. Run the committed script with psql against
  a disposable empty PostgreSQL database containing Supabase roles:

  ```sh
  psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f tests/database/recording_replays.sql
  ```

Hosted migration, PostgREST access, deployment round trip, concurrent-request
stress and physical listening remain unverified. GitHub Actions evidence for
this change remains pending. The metric intentionally has no retries or
server-enforced deduplication; see [the contract](../docs/supabase.md#qualifying-replays-and-recommendations-290).

## Inactive recording cleanup verification (issue #289)

Added the disposable `database/recording_retention.sql` regression and
`frontend/sharedRetention.test.tsx`, and extended `sharedSongLink.test.tsx`.
Inventory RETAIN-01 and RETAIN-02 cover the database cleanup and the user
notice. [The contract](../docs/supabase.md#inactive-recording-cleanup-289)
describes the rule, schedule and deployment.

Local execution on macOS (Darwin 27.0.0, Apple silicon), 2026-12-08:

- SQL: `recording_retention.sql` and the existing `recording_replays.sql`
  passed on real PostgreSQL 17.12 from the `embedded-postgres`
  17.12.0-beta.19 npm package, installed in a temporary directory outside the
  repository (not a product dependency). A local Node harness created the
  Supabase roles (`service_role` with BYPASSRLS), expanded the scripts' psql
  relative includes and ran each in a fresh database. The retention script
  covers never-replayed and replayed rows on both sides of the 30-day boundary
  (exactly 30 days kept, 30 days plus 1 ms deleted), legacy rows getting a
  full window, hidden rows, a replay before cleanup, a replay after deletion,
  a rerun deleting nothing, the run log, role privileges and refused windows.
  The harness printed the expected notice that pg_cron is unavailable.
- Mutation check: changing the rule to `<=` failed with "Expected 3
  deletions, got 5"; backdating `retention_started_at` for existing rows
  failed the full-window assertion. Both were reverted.
- Concurrency: the same harness ran two real sessions against the committed
  migrations. An uncommitted replay kept its row while cleanup ran (cleanup
  skipped the locked row without waiting); a replay waiting on an uncommitted
  cleanup returned false once cleanup committed; a committed replay kept an
  expired row; a rolled-back replay left the row for the next run. This
  harness is not in the repository because it needs a second connection and
  the `pg` package; the committed SQL script covers the single-session cases.
- Frontend under Node 24.21.0 (CI uses Node 20): `npm run lint`,
  `npx tsc --noEmit`, `npx vitest run` (1000 passed, 53 files),
  `npm run test:contrast` and `npm run build` passed. Under the machine's
  default Node 25.9.0, `volume.test.tsx` and `pedalControls.test.tsx` fail
  with `localStorage.clear is not a function` because Node's built-in
  `localStorage` shadows jsdom's; this is unrelated to #289.
- Production server on port 3289: `npm run test:my-recordings-browser`,
  `npm run test:ui-selenium` and `npm run test:a11y-selenium` passed.

Hosted migration, pg_cron scheduling, a scheduled run on Supabase and GitHub
Actions evidence remain pending. No SQL check runs in CI.

## PR #302 Play again review fix (2026-12-01)

Review [comment 1](https://github.com/Kakrl/MakeShift/pull/302#discussion_r4743447381)
identified stale listening credit during asynchronous audio initialization.
The player clears its submission flag on Play again, so the timeline must reset
position and listening credit synchronously before entering loading. The reset
now happens before awaiting audio initialization; pause/resume still preserves
credit because the position is not at the end.

Added `Play again waits for new listening before submitting another replay`
in [replayPlayer.test.tsx](frontend/replayPlayer.test.tsx). It completes a
10-second song, delays the second audio initialization for 10 seconds, and
asserts no additional submission on click, while loading, on initialization
completion or at 4,999 ms of new playback. A second submission is allowed only
after five seconds of new listening. Inventory REPLAY-01 covers this regression.

Execution against PR head 40a0061 plus this uncommitted fix:

- Before changing the timeline, the new regression failed immediately after
  Play again: two submissions were observed instead of one.
- After the fix, player/timeline suites passed all 47 tests; the full Vitest
  run passed all 941 tests across 51 files.
- Lint, TypeScript, all 37 contrast pairs and production build passed.
- GitHub Actions execution for this follow-up is pending; no physical audio,
  camera or hosted-database verification is claimed. Browser runners were not
  rerun for this reset change.
- The fractional-duration review comment is separate and is not addressed here.

## PR #302 fractional-duration review fix (2026-12-01)

Review [comment 2](https://github.com/Kakrl/MakeShift/pull/302#discussion_r4743452557)
identified different thresholds for raw note durations and the whole-millisecond
duration stored by uploads. The shared threshold helper now rounds duration
with Math.round, matching upload storage. The player rounds listening time to
whole milliseconds before comparison/submission, so a 29,999.6 ms performance
can report 30,000 ms at completion rather than submit early or never qualify.
The existing positive-duration guard now uses the rounded duration as well.
No SQL or database configuration changed.

Four parameterized player regressions use explicit expected thresholds:
29,999.4 ms requires 15,000 ms; 29,999.5, 29,999.6 and 30,000.4 ms each require
30,000 ms. They assert no early submission, one submission after qualification,
and a submitted listening total meeting the expected threshold. Before the fix,
the .5 and .6 cases failed with 15,000 instead of 30,000 ms. REPLAY-01 maps
this coverage alongside the first review fix.

Local execution on 2026-12-01, PR head 40a0061 plus both review fixes:

- Player, timeline and shared-query suites: 68 tests passed.
- Full Vitest: 945 passed across 51 files.
- Lint, TypeScript and production build passed. The 37 contrast pairs passed
  during the first review fix; this follow-up changes no colors or styles.
- New GitHub Actions execution, browser reruns, physical audio and hosted
  database round trips remain unverified for these unpushed changes.
## Rectangular contact target verification (issue #322)

The final target depths are 32 mm for white keys and 22.4 mm for black keys,
20% shorter than the initial rectangles. PDF and Vision geometry checks use
these dimensions.

2026-12-02, Windows, production build based on `c444c7a`. Lint, TypeScript,
963 Vitest cases, all 42 contrast pairs, the production build and 33 Python
tests passed. Ruff and mypy passed. Poppler renders of both vector PDFs were
inspected. PDF tests verified regenerated bytes, diagonal hatching, physical
target dimensions, marker quiet zones, assembled two- and three-octave seams,
and ZIP contents.

Chromium 151.0.7922.34 passed live calibration, Vision and audio worklet
delivery, whole-key blue fill, yellow contact point, release and camera loss.
The deployment, keyboard-layout and browser-audio checks passed. The run
used the native fixture's synthetic pixels generated with Python OpenCV and a
seekable VP8 encode supplied with `VISION_FIXTURE_DIR` and
`VISION_REPLAY_FILE`. The browser-recorded WebM did not seek reliably in the
local Chromium build.

The paired replay scored the same 17 frames in both modes. The rectangle
caught the labeled F3 press and release, with zero extra events and zero
frames of onset error. The previous square missed both transitions and
produced no extra events. This fixture intentionally presses above the
smaller square. It supports the geometry regression. Real-camera labeled
clips, printed-sheet alignment, and physical latency remain pending in
TIP-02 and TIP-03.

### PR #323 review verification

2026-12-04, Windows / Node 22.20.0: lint, TypeScript, 964 Vitest tests across
52 files, all 42 contrast pairs and the production build passed. TIP-01 now
checks both dimensions of the original 16 mm white and 10 mm black replay
squares, as well as the 2 mm key-tip inset.

Edge 158.0.4370.45 passed deployment, keyboard layout, audio and the production
Vision check using the existing synthetic RGBA fixture and seekable replay.
The paired replay still detected the labeled press and release in rectangle
mode and missed both in legacy square mode. Real-camera comparison and
physical latency remain pending.

After merging main at `8ecaab3`, lint, TypeScript, 967 Vitest tests, all 42
contrast checks and the production build passed. Edge passed deployment,
keyboard layout, Vision replay, audio and VOL-03 volume checks.

## Key-tip contact verification (issue #278)

Before merging Vision from main, local Windows checks on 2026-11-17 covered synthetic square dimensions and
angled projection for every white and black target across one to three
octaves. Mocked landmarks exercise center hits, gap and black-body rejection,
edge jitter, sustained exits, fresh evidence on target changes, chords and
black-key pitch dispatch. State and worker tests also reject predicted or stale
shadow onsets after a target exit. The recording suite uses simulated contact
evidence to check the audio and MIDI paths.

Both regenerated Letter PDFs were rendered and visually inspected. Eight
optional PDF tests passed, including byte-identical generation, ZIP contents,
actual-size target borders, ArUco orientation and quiet zones, and rasterized
seam overlap. All 33 Python tests passed. Node 22.20.0 passed lint, TypeScript,
913 Vitest cases (one existing skip), all 39 contrast pairs and production
build. Chromium 151.0.7922.34 passed deployment, keyboard layout and audio
checks. A synthetic marker-only starter clip completed in both replay modes
with marker acquisition and zero transitions. It contained no hands and
submitted no shadow samples.

The 2026-11-30 merge ports the squares to Vision's confirmed anchors.
Windows / Node 22.20.0 passed lint, TypeScript, 908 Vitest tests,
40 contrast pairs, and the production build. The geometry suite exercises
each chromatic offset against its own target, an incorrect offset and an
outside point. The camera transport test checks a white/black chord and
rejects an off-target anchor before dispatch.

### Live key velocity (PR #295)

Historical verification of the 2026-11-30 slider, which was superseded by
automatic velocity on 2026-12-01.

The 45% default and a change to 70% reached audio and recording in the
mocked Vision integration test. Changing the setting while holding a note
preserved its original velocity and did not trigger an extra note-on.
Windows / Node 22.20.0 passed lint, TypeScript, all 908 Vitest tests,
40 contrast pairs and the production build. Edge 158 verified keyboard
adjustment and persistence across reload at a 320 px viewport, fallback
from an invalid stored value and independent Piano volume. Physical
loudness was not measured.

### Finger-speed velocity (PR #295)

On 2026-12-01, Windows / Node 22.20.0 passed lint, TypeScript, all 916
Vitest tests, 40 contrast pairs and the production build. Tests covered
faster and slower motion, ambiguous and stale tracking, target-confirmed
camera-time dispatch and the audio/MIDI onset latch.

Edge 158 passed deployment, keyboard layout and audio checks. In a separate
smoke test, synthetic RGBA input at the camera readback boundary used a
30 fps media clock and the same target and contact frame for both trials.
The production Vision worker and AudioWorklet received MIDI pitch 53 with
velocities 0.30 and 0.95 after 1-pixel and 21-pixel approach displacements,
respectively. This verifies the software signal path. Physical soft/fast
separation, real webcam exposure and cadence, and acoustic dynamic range
still require measurement.

Physical printing, camera alignment,
paired false/missed/wrong-note counts and onset timing remain pending. The
[paired verification procedure](../docs/cv_video_tests.md#compare-contact-targets)
records the required conditions and measurement limits.

## Seeded recording lifecycle verification (4.1.1, 2026-12-02)

For [#319](https://github.com/Kakrl/MakeShift/issues/319), extended the existing
[real-writer export suite](frontend/recordingExport.test.ts) with
`exports seeded random notes across pause and resume`. Seed 42 produces eight
repeatable pitches, velocities and durations around a fixed Start/Pause/Resume/
Stop sequence. Expected events are calculated from accepted generated durations,
independently of recorder helpers; the existing parser reads actual MIDI bytes.
The assertion compares all note-on/off ticks, pitches and converted velocities,
excluding a five-second pause and attempted notes during pause and after Stop.
Existing fixed cases retain chord, held-note closure and same-tick ordering
coverage. No production code, dependencies or workflows changed.

Local Windows / Node 22.17.0 / Vitest 4.1.11 execution, based on main c444c7a:

- MIDI utility plus export suites: 28 passed, including the new seeded case
  (25 utility and three export cases). Repeated after adding the full stopped
  note-on/off attempt; all 28 passed.
- Full Vitest suite: 963 passed across 52 files.
- Lint, TypeScript, all 40 contrast pairs and production build passed.
- [Existing main CI job](https://github.com/Kakrl/MakeShift/actions/runs/46803764629/job/143196490065)
  already passed the 25 MIDI utility, 69 recording-control and two original
  export cases; it does not include this new case. The new test is discovered
  by the existing Vitest CI command, but its Actions execution remains pending
  until these changes are pushed.

The original RVTM's 4.1.1 automated MIDI-stream gap is addressed locally.
Issue #319 also explicitly requests a real-camera pause/resume check, including
held-key suppression through resume and a fresh press after count-in. Historical
manual reports do not establish that full scenario on current main. Keep the
inventory's physical portion pending until a dated report records it. No new
browser, camera, physical audio or MIDI-importer run was performed here.

## Browser restart persistence verification (4.2.1, 2026-12-02)

Extended [midiExport.browser.mjs](frontend/midiExport.browser.mjs) to use a
unique temporary persistent browser profile. The first process seeds a saved
fixture, downloads it twice with exact MIDI byte assertions, renames it and
verifies reload. The runner snapshots its stored library, fully closes that
browser (asserting disconnection), then launches another process on the same
disk profile. The second process has no storage-seeding init script: it checks
unchanged stored data, finds the renamed take and downloads a third MIDI file
whose bytes exactly equal the original. Existing deletion, reload and page-error
checks remain. The runner closes its browser and removes only its own temporary
profile in finally cleanup.

Local execution, Windows / Chromium 151.0.7922.34, production build from c444c7a:

- `npm start -- -p 3319`, then from frontend:
  `MAKE_SHIFT_URL=http://127.0.0.1:3319 MIDI_BROWSER_CHANNEL=chromium npm run test:midi-browser`.
  Both the initial run and the final explicit-browser-disconnection run passed:
  reload, full restart without reseeding, rename/delete and three exact downloads.
  In PowerShell set these environment variables with `$env:NAME='value'` first.
- Full lint and TypeScript passed; targeted lint of the final browser runner and
  `git diff --check` also passed. The workflow YAML parsed successfully and
  its new step invokes the existing runner with Chromium.
- Added `MIDI export and browser restart persistence` to frontend-ci.yml after
  its production server starts. This runner was previously local-only. No new
  package or application behavior changed. Updated inventory 4.2.1, 4.2.3 and
  LIB-04 and the AGENTS check table. GitHub Actions execution of this new step
  remains pending until the changes are pushed; no passing CI result is claimed.

Scope: seeded saved recording, Chromium disk-profile restart and actual export.
This does not verify recording from a physical camera, a fresh capture/save
session, acoustic playback, every browser or every OS. The physical recording/
save scenario requested by #319 remains part of the later batched manual run.
Existing historical evidence is retained separately.

## Hosted transport verification (5.2.1-5.2.3, 2026-12-03)

[Manual/inspection report](manual/2026-12-03_5.2_transport.md) with linked
sanitized TLS, redirect and browser-network JSON. Both the documented official
chi hostname and user-reported seven hostname passed trusted TLS 1.2/1.3 and
HTTP 308 checks for root/API paths. Final Chromium capture observed 41/47 unique
request metadata entries, no insecure traffic and no uncaught page errors in
five page flows plus audio initialization and Shared list access. Unknown
deployed revisions and unexercised write/physical flows are explicit limits.

The old missing-deployment/API blockers in 5.2.1-5.2.3 are obsolete. Certificate
checks are executed; redirect/frontend-network repository automation and CI are
still pending. #307/#318 are closed; the separate chi list 502 observation
remains undiagnosed even though both health checks now pass and seven lists
successfully. No hosted writes, configuration changes or new issue updates
were performed. These checks do not claim complete application compatibility.

## Transport automation verification (5.2.2/5.2.3, 2026-12-03)

For #319, added [httpsRedirect.mjs](frontend/httpsRedirect.mjs) and a frontend CI
step selecting the documented public chi hostname. It checks HTTP root and an
API query, requires a redirect preserving host/path/query, then validates the
HTTPS destination connection. It reports, but does not classify as a TLS
failure, a 502 from an otherwise secure API. Actual public run:
[redirect-runner.json](manual/evidence/2026-12-03_5.2_transport/redirect-runner.json).
The public check runs against the deployment, not branch-specific Vercel settings.

Added five parameterized [API client cases](frontend/recordingsApi.test.ts)
covering list/read/upload/delete/replay, expected methods/paths and same-origin
HTTPS resolution. Fetch is intercepted: no data is uploaded, deleted or counted.
The [deployment runner](frontend/deployment.browser.mjs) now observes requests
and WebSockets across its page/audio and camera-recovery contexts, rejecting
HTTP/ws except requests to its exact local loopback host/port when the base
itself is HTTP. HTTPS deployments have no loopback exception. This assertion
covers exercised flows only; live writes and physical states remain separate.

Local Windows / Node 22.17.0 verification:

- Public redirect runner passed: HTTP 308 on root and API query; HTTPS root
  200, API 502 recorded separately. Certificate validation remained enabled.
- All 66 recordings API tests passed, including the five new HTTPS operation
  cases. Full Vitest: 968 passed across 52 files. Lint and TypeScript passed.
- Workflow YAML parsed; new hosted step invokes the Node runner. The existing
  deployment smoke step invokes the browser guard; no new dependency added.
- Default local deployment smoke stalled and was stopped. A temporary diagnostic
  used --disable-gpu without modifying committed launch options and passed all
  production smoke scenarios in Chromium 151.0.7922.34: sheets, ten assets,
  five pages, three audio rounds, camera denial/retry/loss/recovery and transport.
- A second temporary diagnostic injected an HTTP request to localhost:3319 while
  the permitted local origin was 127.0.0.1:3319. The guard rejected it with the
  expected insecure-request assertion. No runner source remained modified by
  these diagnostics. Default launch and new checks still need GitHub Actions
  execution; no CI pass or Linux/physical-device compatibility is claimed here.

The earlier [hosted inspection report](manual/2026-12-03_5.2_transport.md)
remains the observed-public-traffic evidence. These follow-up implementations
supersede its earlier note that no repeatable transport runner existed. Actual
hosted upload/delete/replay, deployed revision identity and physical calibration/
playing are not established by intercepted URL tests or the local smoke run.

## Hosted recording round-trip runner (#319, 2026-12-03)

Added [recordingsHosted.mjs](frontend/recordingsHosted.mjs), mapped by API-08.
It requires an explicitly supplied HTTPS MAKE_SHIFT_URL. The sequence checks
health, uploads one synthetic ten-second 7/8 take, reads and compares metadata
and notes, rejects 4,999 ms listening credit, accepts 5,000 ms and reads a count
of one. Finally it deletes only the returned fixture ID using the returned
delete token, then verifies the recording is missing. Tokens remain in memory
and are not printed or written. There is no automatic retry.

The script reports listening credit directly to verify the real API contract;
it does not prove actual browser listening time or acoustic playback. It does
not verify migration history/backfill, list sorting/pagination, rate-limit
boundaries or all of #319. Those remain separate checks.

Implementation verification, Windows/Node 22.17.0:

- `node --check tests/frontend/recordingsHosted.mjs` and targeted ESLint passed.
- A temporary intercepted-fetch harness ran all nine expected requests without
  network access and verified cleanup. A second dry run returned an incorrect
  BPM, triggered the expected assertion and verified finally cleanup still ran.
  These are runner checks, not evidence of a real database round trip.
- The target deployment has not been selected and this runner has not been run
  against a hosted site. API-08 stays In Progress; no CI or hosted pass claimed.
- It is not wired into normal PR CI because it creates public data and consumes
  an upload slot. Explicitly controlled execution/CI wiring remains pending.

To run after target approval, set MAKE_SHIFT_URL to that HTTPS origin and run
`node tests/frontend/recordingsHosted.mjs` from the repository root. Uploads
must be enabled and the deployed API/schema compatible. One upload consumes a
rate-limit slot even after deletion. If upload responses are lost or cleanup
fails, investigate that fixture before rerunning; cleanup is best effort.

## Hosted recording execution (API-08, 2026-12-03)

Harry selected https://make-shift-chi.vercel.app after approving the mutating
fixture test. One run of recordingsHosted.mjs passed health and upload creation
(201), then failed at the first recording read (502). Finally cleanup completed
without an error; independent removal confirmation and all replay/meter assertions
were blocked by the read service. No second upload was attempted.

[Full execution report](manual/2026-12-03_API-08.md), including the synthetic ID,
sanitized failure, read-only follow-up and limits. The health check only selects
id, so its success does not establish schema/query compatibility. Logs and hosted
migration state are not available here; a missing/incompatible schema field is
only a possibility. API-08 stays Blocked until the deployment is repaired and the
run repeated. No GitHub defect status, deployment or database schema was changed.

## Hosted search/filter runner extension (#319, 2026-12-04)

Extended [recordingsHosted.mjs](frontend/recordingsHosted.mjs), using the same
single disposable upload. The ten-second fixture now has C4 and C#5 notes,
requiring two octaves. Read-back asserts two notes/two octaves. Six list queries
check case-insensitive title search, exclusion/inclusion for one/two octaves,
literal percent/underscore nonmatches and an explicitly empty ID filter. Each
query is restricted to the fixture ID (or an empty ID list), and cleanup still
deletes only that fixture. No other takes are intentionally listed or changed.

Verification: Node syntax and targeted ESLint passed. A temporary intercepted
fetch harness exercised all 15 requests, including six list queries, and
verified cleanup. A second harness deliberately treated percent as a wildcard;
the new assertion failed with the expected unexpected ID and cleanup still ran.
This validates runner behavior only; no hosted traffic or writes were performed
for this extension. The earlier failed single-note chi run remains historical
evidence; it did not execute these new checks. API-08/SF-07 remain pending live
verification. Pagination, ordering, migration/backfill and UI favorites are not
covered by this single-fixture extension.

## Hosted pagination runner (#319, 2026-12-05)

`tests/frontend/recordingsPagination.mjs` performs eight read-only requests:
two pages for each of newest, oldest, longest and most-replays. Supply
`MAKE_SHIFT_URL` as an HTTPS deployment and `RECORDING_IDS` as seven distinct,
visible recording UUIDs, separated by commas. Run
`node tests/frontend/recordingsPagination.mjs` from the repository root.
The recordings must remain visible and unchanged throughout the run.

Each sort must return six entries, a next cursor, then one entry and no
further cursor. The combined IDs must match the selected set without
duplicates. Most-replays also checks that eligible recordings precede short
recordings and eligible replay counts descend, including across pages. It
also checks primary newest, oldest and longest order across pages.
Equal-value tie-breakers remain unchecked. It
creates no fixtures and consumes no upload slots. Fewer than seven suitable
recordings blocks execution; do not interpret that as a pagination failure.

Local verification: Node syntax check passed. An intercepted-response harness
passed all eight requests and checked ID scoping and cursor forwarding. A
duplicate across pages caused the expected assertion failure. These are
runner checks only; no hosted pagination pass or CI integration is claimed.
Recommendation checks additionally passed intercepted data with a high-count
9999 ms recording after eligible recordings. Negative controls rejected a
short recording before an eligible one and increasing eligible replay counts
across the page boundary. Meaningful hosted ranking coverage requires mixed
eligibility and different replay counts; ties remain unverified. Primary ordering checks for newest, oldest and
longest also passed intercepted responses; each rejected a deliberately
out-of-order pair spanning the page boundary.

## Hosted upload rate-limit runner (#319, 2026-12-05)

Run `node tests/frontend/recordingsRateLimit.mjs` from the repository root with
an explicitly selected HTTPS `MAKE_SHIFT_URL`. This is a mutating manual runner,
not a default CI step. Coordinate a quiet network and wait at least ten minutes
after its last upload before running: uploads behind the same NAT share a limit.
Do not run alongside the hosted recording round-trip runner.

The test expects five accepted uploads, then a sixth response of 429 with a
positive integer Retry-After no greater than 600 seconds. Returned IDs and
delete tokens stay in memory. Cleanup attempts every created fixture, including
an unexpectedly accepted sixth recording; cleanup failures and the original
assertion failure are reported together. Deleting recordings does not restore
upload slots. Lost upload responses or missing credentials can require manual
cleanup; do not retry writes automatically.

Syntax and lint passed. Intercepted-response checks verified the successful
sequence, early rate limiting, a missing Retry-After header, and an unexpectedly
accepted sixth upload. All failure scenarios attempted cleanup of every known
fixture. No hosted writes were made and no hosted rate-limit pass is claimed.
This does not verify window expiry, another client's independence, migration
installation or SQL rollback under insert failure.


## Dependency review rejection verification (DEP-01, 2026-12-05)

Disposable [PR #332](https://github.com/Kakrl/MakeShift/pull/332) introduced
exact development dependency lodash@4.17.20 in manifest/lockfile metadata only.
The [Dependency Review job](https://github.com/Kakrl/MakeShift/actions/runs/47610279112/job/145958129882)
failed on High-severity GHSA-35jh-r3h4-6jhm and GHSA-r5fr-rjxr-66jc, with
"Dependency review detected vulnerable packages." The draft was closed without
merging and its remote branch deleted. The [execution report](manual/2026-12-05_DEP-01.md)
records exact revisions, cleanup and limits. The earlier expanded-scope clean
comparison [passed](https://github.com/Kakrl/MakeShift/actions/runs/43597152952/job/132453993053).
Together these satisfy the clean and known-vulnerable rejection demonstration;
they do not establish detection of unknown malicious releases. No fixture
dependency was added to main or to this verification branch.

## Verification branch reconciliation (#319, 2026-12-06)

Reconciled `test/319-midi-verification` with upstream main
`65c6e17569ea0b7e62a902d25aa61b2044256468` and reapplied the uncommitted
verification changes. Retained upstream changes to the audio, pitch controls,
contact targets, release packaging and shared test rows. Two inventory conflict
blocks were resolved by preserving the upstream rows and applying only the
changed #319 rows. A pre-reconciliation safety stash is retained locally.

Windows, Node 22.17.0, MakeShift 0.7.2; local production server at
`http://127.0.0.1:3319`, database unconfigured. This is local execution evidence,
not a GitHub Actions result or a physical compatibility claim.

| Check | Actual result |
| :--- | :--- |
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npx vitest run` | PASS: 973 tests in 51 files |
| `npm run test:contrast` | PASS: 42 token pairs |
| `npm run build` | PASS; verified Vision assets prepared |
| MIDI browser, `MIDI_BROWSER_CHANNEL=chromium` | PASS: full browser restart without reseeding, rename/delete and three exact MIDI downloads; Chromium 151.0.7922.34 |
| Keyboard-layout browser, Chromium | PASS: pitch/octave/paper controls, persistence, warning/override, calibration invalidation and MIDI bounds with fake camera |
| Selenium navigation | PASS: visibility and tab positioning at 1024x768, 1440x900, 1920x1080; calibration navigation at 1440x900 |
| Browser audio, Chromium | PASS: production sampled output, range, output bounds, Stop, suspension recovery and navigation cleanup; no physical audibility measurement |
| Deployment browser, default launch | Stalled without output and was interrupted; no pass claimed for this configuration |
| Deployment diagnostic, temporary `--disable-gpu` | PASS: ten assets, five pages, matching sheet downloads, three audio rounds with no note requests, fake camera denial/retry/loss/recovery, secure-traffic guard; committed launch options unchanged |
| `node tests/frontend/httpsRedirect.mjs` | PASS: HTTP 308 to exact HTTPS root/API destinations; HTTPS root 200, recordings API 502 |
| Four new runner syntax checks | PASS: HTTPS redirect, hosted round trip, pagination and rate-limit scripts |
| Frontend workflow YAML parsing | PASS: js-yaml parsed workflow and both added steps were present; actionlint not available locally, not claimed |
| `git diff --check` | PASS |

The browser-audio range check reported no tuning or transition failures. Its
measurements are digital graph/main-thread observations and do not establish
speaker quality, physical latency or real-time worklet deadlines. No new
hosted upload, deletion or replay increment was performed during this run.
The public recordings API still returned 502 in the read-only transport check.
Harry separately observed health status ok while listing failed; a basic
health pass does not verify the full recordings query or schema. Root cause
remains unconfirmed pending deployment-owner investigation.

### Manual report follow-up

- [Recording, pedals and physical MIDI export](manual/2026-12-06_319-recording.md).
- [Actual take saved across a full browser restart](manual/2026-12-06_319-persistence.md).
- [Fresh-profile Chrome, Firefox and Safari compatibility](manual/2026-12-06_5.1.1-compatibility.md).

The procedures were subsequently filled with Harry's December 6 observations,
supplied MIDI and REAPER screenshots. They document partial coverage and
remaining gaps, not unconditional passes. Team review remains pending.


## Submission evidence and remaining gaps (#319, 2026-12-06)

Harry confirmed the test date and unchanged Windows 11 / ROG Flow X13 setup.
Fresh Chrome 155.0.8059.84 and Firefox 161.0.1 on chi completed calibration,
playing/chords, recording and export. MIDI files parse at 60 BPM and 4/4; the
Chrome chord export contains overlapping C3/E3/G3 and was imported in REAPER.
Sustain worked and was retained in playback. Soft and sostenuto were tried but
not audibly distinguished. The exact deployed commit is unknown; About showed
v0.7.2. Browser-restart persistence was reported separately, without an exact
before/after physical-take MIDI comparison.

Safari is blocked by unavailable hardware/access. Hosted DB round trips remain
blocked by the recordings API error. No teammate has accepted a Safari handoff
or due date in the supplied evidence; no deployment repair date is agreed.
These dates/owners must be coordinated, not invented for the assignment. #319
remains open. The PR references it but does not claim complete closure.

The source MIDI and screenshots are retained under
`tests/manual/evidence/2026-12-06_319-midi-and-browsers/`. Original filenames
were renamed for stable links; contents were not edited.

## Final pre-PR checks (#319, 2026-12-06)

After bringing upstream `1df8a26` into the verification branch, lint, TypeScript,
973 Vitest tests in 51 files, 42 contrast checks, production build and the
Chromium MIDI browser-restart/download runner passed. The first standalone
type check found stale generated Next route types for the upstream-deleted
Documentation page; the production build regenerated them and the subsequent
type check passed. No application-source fix was needed for that stale output.
No full browser-suite rerun is claimed at this final base; the earlier browser
runs remain tied to the reconciliation record above; subsequent CI is recorded below.
All five copied user evidence files matched their originals byte-for-byte;
`sha256.json` preserves their hashes. Report links and whitespace checks passed.


## PR #339 CI execution evidence (2026-12-06 local / 2026-12-07 UTC)

[Full frontend job](https://github.com/Kakrl/MakeShift/actions/runs/47725814367/job/146323723684) passed at tested code commit
`3e63e75d6b44ca8e9efd8090782a1b604167cb25`. It ran lint, TypeScript,
973 Vitest tests in 51 files, 42 contrast checks, the production build, public
HTTP-to-HTTPS redirects, normal deployment smoke, keyboard layout, MIDI restart
persistence, Selenium navigation/contrast/keyboard checks, meter editing, playing
recovery, My recordings/profile checks and browser audio smoke. The MIDI runner
reported a full browser restart without reseeding and three exact downloads.

The committed deployment runner passed on Linux CI without the local Windows
GPU diagnostic. This is branch execution evidence, not evidence of a main-branch
merge, physical audio quality or successful hosted database round trips. Vercel
preview deployment separately requires maintainer authorization. The manual
reports and remaining gaps above are unchanged.
## Standalone release layout regression (2026-12-06)

The #320 repo-wide Turbopack root produces
`.next/standalone/frontend/server.js`. The release workflow assumed a flat
standalone layout, so its extracted archive lacked the root entry point (D34).
Packaging now retains traced dependencies and the nested frontend server,
places public assets and `.next/static` beside that server, and writes a root
`server.js` launcher. The documented `node server.js` command stays valid.

Local verification on macOS arm64 / Apple M2, Node 24.2.0:

- `MAKESHIFT_STANDALONE=1 npm run build` passed with network access for existing
  Google Fonts. The first restricted attempt could not fetch those fonts.
- actionlint 1.7.7 passed `.github/workflows/release.yml`.
- Executed the exact updated workflow packaging block with temporary tag/archive
  variables: copied assets, wrote metadata and launcher, archived/extracted to
  a fresh temporary directory, started the extracted root `server.js`, checked
  the expected About version and fetched the Vision WASM successfully (exit 0).
  The restricted smoke attempt could not connect to its local server; the
  network-enabled rerun passed. An initial curl retry before server startup is
  expected and did not fail the completed check.

This is local macOS packaging evidence; Linux x64 Actions execution, uploaded
artifact review and release attachment verification remain pending for the fix.
No frontend application source or CV detection behavior changed.

## Interactive CV replay inspector 2026-12-06

Under the existing #320 recorded-input work, the replay page now offers
pause/resume, single-frame advance, cancellation/restart, detection overlays,
and same-frame native shadow classification/heatmap panels. Save picture writes
three grouped PNGs to a browser-selected project folder's `images_test_cases/`
child directory. See [interactive usage](../docs/cv_video_tests.md).

Local macOS arm64 / Chrome verification against the production app at
`http://127.0.0.1:3107`, using the supplied `one_octave_1.mov` and compact labels:

- `npm run test:cv-video`: passed stable pause, exact one-frame stepping,
  overlay pixel changes, bounded native diagnostic panel dimensions and matching
  source-frame IDs, three PNG signatures/names, chosen child-directory writes,
  cancel and restart; all 379 frames completed. The OS directory picker and
  file writer were stubbed; no native folder permission dialog or disk write
  through that dialog is claimed. This tests inspection plumbing, not detector
  accuracy. The clip's existing accuracy target remains failed.
- `npx vitest run --maxWorkers=2`: 994 tests passed across 53 files. This includes
  the two new shadow-display tests and the additional replay diagnostic contract
  case. After the display-loop allocation cleanup, the two directly affected
  test files passed again (12 cases).
- `npm run lint`, TypeScript (production build), `npm run build` and all
  42 `npm run test:contrast` pairs passed. No palette tokens were introduced.
- Local outputs (ignored): `frontend/test-results/replay-controls.log` and
  `frontend/test-results/replay-controls.json`. Browser regression suite results
  are recorded separately below. New CI execution remains pending.

Required browser regression follow-up on the same production server: deployment,
keyboard layout, Selenium UI navigation, Selenium accessibility, Selenium keyboard
accessibility, meter, recovery, and My recordings all passed. Playwright tests
used installed Chrome; deployment reported database `unconfigured`, so no live
database coverage is claimed. `AUDIO_BROWSER_CHANNEL=chromium` could not launch
because its Playwright executable was absent; the installed-Chrome audio fallback
passed (offline register controls, suspension recovery and navigation cleanup;
audible hardware not measured). Logs and the eight-pass/one-unavailable initial
summary are in `frontend/test-results/replay-test-*.log`,
`replay-browser-summary.json` and `replay-audio-chrome.log`. Standalone
`npx tsc --noEmit` also passed. No new CI result is claimed.

## Plain printed contact areas (issue #340)

Local verification, 2026-12-08: regenerated both PDFs and the download ZIP
with plain white-key contact interiors, horizontal white-key top guides and
white black-key contact patches retaining 1 mm side rails and 2 mm bottom
strips. Both published PDFs match the user-approved preview bytes exactly.

`python -m pytest tests/python/test_piano_sheets.py -q -rs` reported **1 passed,
7 skipped** because Poppler `pdftoppm` is unavailable. A separate local check
rendered both PDFs at 254 dpi using PyMuPDF 1.28.2 and called all eight existing
case assertions with those raster images: **all passed**. This verified plain
contact interiors and guides, canonical OpenCV marker detection, bounds and
quiet zones, key spacing, two-/three-octave overlap and ZIP contents. It also
checked deterministic regeneration and single-page Letter dimensions. This
supplemental check does not exercise the Poppler pytest fixture.

Ruff passed for the generator and sheet test file. No browser code changed.
Physical printing, shadow-detection improvements, latency and new CI execution
remain unverified.

## Uniform white-space Vision processing (2026-12-08)

Vision now applies the existing white-space rules across the whole frame,
including black-key white patches and printed rails. Removed the geometric
black-region processing mask, reverse-brightening finger seeds, percentage
shadow normalization, lower black reference floor and side inset. Chromatic
lookup, contact rules, refinement and press retention keep their existing
behavior. The native viewer legend and diagnostic documentation use luma-drop
units for all keys. The matching tracked WASM bundle was rebuilt.

The updated pipeline regression first failed against the old detector on
black-region brightening recovery. Current cases check uniform absolute drops
including former inset edges, small and negative drops, shared reference/alpha
validity, no brightening seeds, 1–3 octave pipeline mask/score behavior and
invalid-geometry replacement preservation. Existing chromatic tests still cover
all white/black pitches and priority across 1–3 octaves. Inventory
CV-NATIVE-PIPELINE-01 and CV-WASM-UNIT-01 describe the revised coverage.

Local verification on macOS arm64, Node 24.2.0:

- Native Vision Release build and CTest: 9/9 passed; camera CLI help passed.
- Pinned Emscripten 4.0.20/OpenCV 4.12 build and WASM CTest: 3/3 passed.
- Native/WASM Node parity and Chrome 158.0.8127.108 module-worker parity:
  both passed 24 frames, four pressed snapshots and 17,203,200 plane samples.
  Browser parity required permission for its localhost listener. Every tracked
  source/artifact hash matched the current files after the final rebuild.
- clang-format 17.0.6 dry-run passed on all changed C++ files; git diff whitespace
  check passed. The formatter was installed in a temporary directory.
- Frontend lint, TypeScript, all 994 Vitest tests across 53 files, all 42 contrast
  pairs and the production build passed. Existing uncommitted replay inspector
  work was present; these results describe the combined working tree.
- Root C++ configure/build/CTest completed: 12 passed and two explicit
  audio-device skips (stream start/stop and repeated cycles).

Production checks against localhost:3118 passed in Chrome 158.0.8127.108:
Vision worker/audio integration and encoded replay, deployment, keyboard layout,
Selenium navigation, contrast/accessibility, keyboard accessibility, meter,
recovery and My recordings. The final audio browser suite was interrupted at the
user's request; no pass is claimed. Deployment reported database unconfigured.
Logs are in `/private/tmp/makeshift-uniform-test-*.log`. The temporary server was
stopped. The user clarified that backend-only work does not require frontend
regressions; follow that scope for subsequent changes in this session.

Physical contact accuracy with the new print, physical latency and GitHub Actions
execution remain pending. GitHub workflow is being handled by the user.


## Selectable pinch-contact experiment (2026-12-08)

At the time, `pinchContactEnabled = true` in `Constants.hpp` selected the
experimental pinch onset rule while the dark/light/mid implementation remained
available. The experiment kept automatic anchor retention and release behavior.
See the [current pinch contact rule](../docs/cv_pipeline.md#pinch-contact-rule).

The test fixture's former flat light-shadow strips were replaced with neutral
widening shadows so lifecycle/reference/parity checks continue to establish
real detected onsets under the selected rule. Shared fixture code lives in
`cv/pinch_fixture.hpp`. This run also included direct dark/light/mid unit checks.
`cv/test_pinch_contact.cpp` adds independent onset/hover/unknown/routing cases;
CV-PINCH-01 inventories the behavior, and CV-WASM-UNIT-01 includes it under
Emscripten. No new CI execution is claimed.

Local macOS arm64 verification:

- Native Release build and all ten CTest entries passed. This includes immediate,
  gradual, angled and either-side opening; an opposite forward branch; strict
  faint cutoff; parallel/delayed/far-behind/detached/forward/tiny-kink rejection;
  invalid/nonfinite/neighbor-finger barriers; incomplete geometry; production
  selection without a light fallback and the existing keyboard gate.
- clang-format 17.0.6 and git diff whitespace checks passed.
- Pinned WASM build and all four Emscripten CTest entries passed. Native/WASM
  Node parity and Chrome 158.0.8127.108 backend module-worker parity each passed
  24 frames, four pressed snapshots and 17,203,200 compared plane samples.
  These are backend portability checks, not frontend UI regressions or physical
  latency measurements. The browser runner required localhost permission.
- The final source/artifact hashes matched; `node frontend/scripts/prepare-vision.mjs`
  verified and copied the rebuilt bundle into the browser's public assets.
  Reload the replay page to instantiate the updated worker.

A temporary native harness also applied the new detector directly to saved
class rasters for 013, 021, 023 and 031. Palette classes were decoded to scores
inside each bin, preserving the >20/>40/>60 threshold masks; saved fingertip
coordinates and finger masks were used without a new frame-processing pass.
The ring candidates in 021 (337,182) and 023 (222,189) were Released; the index
candidate in 031 (319,194) was Pressed. The middle candidate in 031 was also
Pressed and was not independently labeled in this check. No candidate in 013
was accepted; a side-pinch location alone is insufficient. Local details are
in ignored `backend/test-results/pinch-contact-experiment/saved-class-study.json`.

An initial fixed widening-slope threshold missed 031's index. Requiring
continued separation in the second half of the trace instead accepts that
case while retaining the two ring-hover rejections. A gradual-wedge synthetic
regression covers this distinction. This is development tuning on selected
examples, not independent accuracy verification or a full video replay.

Frontend regressions were omitted per the user's backend-only scope. Physical
accuracy, hardware latency, general recorded-video scoring and Actions remain
pending. GitHub workflow is handled by the user.


## Paper and recent-press refresh guards (2026-12-08)

Reference refresh now rejects any detected fingertip within either the accepted
or newly scanned full paper envelope, including non-playable margins. The
projected bounds conservatively include the untrimmed Letter sheet's side
margins and extend by the octave pitch for assemblies. Both automatic and
requested refreshes also require at least three monotonic seconds since the
last frame containing a pressed contact or retained anchor. First capture still
requires the user's empty-paper confirmation because detection needs a reference.
Reset/layout/size invalidation clears the recent-press timestamp. Blocked refresh
preserves reference/geometry and the existing ten-second automatic cadence.
Offline replay uses processing wall time for these guards, not video timestamps.

`tests/cv/test_reference_policy.cpp` now covers paper-margin rejection for
requested/automatic refresh, outside-paper acceptance, perspective paper bounds
for 1–3 octaves, automatic recent-press rejection after release, held-frame
history, 2999ms requested rejection, exact 3000ms requested/automatic acceptance,
one-shot blocked requests and reset of recent-press history. Existing marker,
atomic replacement, lifecycle and native-resolution checks remain.

Local macOS arm64 verification: native Release CTest 10/10 passed; pinned WASM
build and Emscripten CTest 4/4 passed. Node and Chrome 158.0.8127.108 module-worker
parity each passed 24 frames, four pressed snapshots and 18,432,000 compared
plane samples. `prepare-vision.mjs` verified/copied the rebuilt bundle. Reload
the replay page to replace an existing worker instance. These are synthetic
policy/portability checks; physical accuracy, latency and new Actions evidence
remain pending. Frontend source was unchanged in this follow-up.


### Saved pinch-class inspection (066, 097, 099, 107)

A temporary native diagnostic decoded the saved replay class PNGs in
`images_test_cases/images_test_cases/` into interior-bin scores and the exact
finger/valid masks. It re-extracted fingertips and called the current pinch
rule independently, without press-anchor retention. This preserves the
cumulative >20/>40/>60 masks but does not replay reference history, original
continuous scores or frontend contact-target gates. Observations are tuning
evidence, not an accuracy measurement:

- 066: ring (232,201) and index (292,200) both reject. Yellow side traces gain
  about three pixels of shortest-distance separation, but stop short of the
  six-pixel minimum trace length. The local simplified contour can also step
  off threshold pixels, ending the trace before acceptance.
- 097: ring (244,194) accepts a green trace from (248,192) to (254,193).
  A short sideways branch suffices despite the rest of the shadow extending
  forward. Retention is not needed to reproduce this acceptance.
- 099: ring (257,200) accepts a yellow diagonal trace from (259,200) to
  approximately (263.67,204.67). Equal sideways and forward displacement is
  allowed by the present test; there is no whole-band forward veto.
- 107: middle (310,236) returns Unknown before contour evaluation: its finger
  mask is absent at (310,232), the exact tip-column cross-section seed required
  by `distalGeometry`. No shadow trace is evaluated for that tip. The printed
  outline is not the immediate rejection gate in this reconstructed mask.

No pinch thresholds, geometry acceptance or retention rules were changed by
this inspection. The paper/recent-press refresh change above is independent.


## Same-row pinch opening (2026-12-08)

The selected pinch mode now measures horizontal distance to the same-row finger
edge, or horizontal distance to the tip column below the tip. Two adjacent
contour rows with at least one integer pixel of increasing gap suffice; a flat
front line instead needs two consecutive horizontal steps away from the tip.
The former six-pixel travel minimum, three-pixel separation gain, opening-travel
deadline, second-half growth requirement and sideways/forward comparison are
removed. Raw pixel contours replace polygon simplification/resampling.

A separate initial tolerance rejects a connected threshold band extending more
than two analysis pixels forward of the tip inside the local neighborhood.
Exactly two is allowed. The neighborhood has radius twice the tip width plus
three pixels; evidence remains in the existing near-tip row window. Each strict
>20/>40/>60 threshold is independent; a disconnected forward component or rejected
weaker threshold cannot veto a qualifying stronger band. See the complete
[rule list](../docs/cv_pipeline.md#pinch-contact-rule), including geometry,
mask availability, window bounds, row-edge selection and retained-anchor bypass.
No printed-line masking or late-opening extrapolation is added.

The updated `cv/test_pinch_contact.cpp` covers minimal two-row growth, one-point
and equal-gap rejection, small-corner acceptance, flat front opening, two/three
pixel forward boundary, diagonal and vertical-only front rejection, independent
components/thresholds, constant-gap angled fingers, growth after a formerly
expired travel deadline, and the unchanged missing geometry seed. The old
neighbor fixture needed three pixels of separation: under the requested new
rule, a two-pixel corridor intentionally qualifies when its gap grows from one
to two. Tests now cover that acceptance and rejection when a neighbor leaves
only a constant one-pixel corridor. All prior unrelated lifecycle/reference
fixtures remain unchanged.

Reapplying the detector to reconstructed saved class masks (same limitations as
the preceding inspection) accepts 066 ring (232,201) and index (292,200), and
rejects 097 ring (244,194) and 099 ring (257,200). Frame 107 middle (310,236)
remains Unknown because its existing distal-geometry seed at (310,232) is absent.
These are direct onset decisions without retention, keyboard target filtering
or full video history; they do not establish an accuracy rate or fix all cases.

Local macOS arm64 execution: native Release CTest 10/10 and Emscripten CTest
4/4 passed. Node and Chrome 158.0.8127.108 module-worker parity each passed
24 frames, four pressed snapshots and 18,432,000 compared plane samples.
Pinned WASM build, clang-format 17 checks, whitespace checks and
`node frontend/scripts/prepare-vision.mjs` passed; the verified frontend assets
now contain the revised pinch rule. Node fixture evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-fwItdY`;
browser fixture evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-2QuHsl`.
Reload an existing replay tab to replace its worker. These backend portability
checks do not establish frontend UI regressions, full-video/physical contact
accuracy or physical latency. Frontend source was unchanged in this revision;
no new CI execution is claimed.


## Reference-ink recovery and geometry fallback (2026-12-08)

Distal geometry now tries the existing four-row cross-section, then a seven-row
cross-section when the first is unusable. Saved frame 107's middle tip at
(310,236) has no mask pixel at (310,232), but does at (310,229). Direct saved-class
onset inspection now produces a complete geometry and Pressed for that tip.
Missing both seeds still returns Unknown. RGB segmentation is unchanged.

Shadow measurements identify candidate printed ink from the accepted reference:
reference luma below 40, or below 65% of the brightest reference pixel within
radius 3 (7×7). Effective ink scores are the arithmetic mean of original
non-ink, non-finger, alpha-valid reference-minus-current drops in that radius.
At least four donors and support on both left/right or both above/below are
required. Known finger targets, missing alpha and insufficient donor support
stay unavailable. Recovered pixels cannot donate recursively. Measured raw
planes remain unchanged, while effective score/valid planes include estimates.
This catches gray outlines above the previous floor as well as very dark ink.
All thresholds are development choices; mixed shadow/clear donors dilute scores
and broad black interiors can remain unknown. [Exact rules](../docs/cv_pipeline.md#printed-ink-shadow-recovery).

New native pipeline cases cover gray/dark line estimation with measured raw
preservation, unchanged ink, signed brightening, exclusion of finger donors and
finger targets, missing alpha, broad dark areas, nonrecursive recovery and mask
validation. The direct low-luma test was separated from local ink contrast so
uniformly dim paper remains directly measurable. Pinch cases cover the 4→7
fallback/both missing, and an ink-split forward shadow that accepts before
recovery and rejects after its forward tail is reconnected. Native/WASM parity
fixtures now include gray reference ink, shadow across it and return to clear.

The reported saved cases also expose a remaining onset-model limitation:
114 pinky (217,196) accepts green points (220,195)→(219,196), horizontal gaps
1→2; 118 ring (269,197) accepts yellow (274,196)→(274,197), gaps 2→3;
153 ring (308,199) accepts a flat yellow front segment; 172 pinky (237,204)
accepts green (242,202)→(242,203), gaps 1→3 as the finger edge recedes. These
are direct calls on reconstructed saved-class masks, with no retained anchors.
They show why the requested two-row/flat-front rule can accept a hover; they
are not proof that every case arises from printed ink. In particular, 172's
qualifying green component ends at y=203, so its forward veto does not fire.
No extra contour-acceptance restriction was introduced to tune away those cases.

A supplemental local native decode of one_octave_3.mov used frame zero as its
empty reference and a fixed monotonic clock (no timed refresh). Native decoder
and saved browser masks differ slightly; this is not a reproduction of the
exact browser history. The reported contact states at 107/114/118/153 were
unchanged after ink recovery in that run, including retained false presses.
Do not claim the correction fixes all reported examples or retrospectively
rechecks already retained notes. Fresh browser replay and labeled accuracy
remain pending.

Local macOS arm64 verification: native Release CTest 10/10 and Emscripten
CTest 4/4 passed. Node 24.2.0 and Chrome 158.0.8127.108 module-worker parity
each passed 27 frames, four pressed snapshots and 20,889,600 compared plane
samples, including the added printed-ink phases. Node fixture evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-15OS1F`;
browser fixture evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-WkTRgd`.
Coarse maximum fixture `processFrame` times were 36ms in Node and 54ms in Chrome;
these are portability-run observations, not physical latency or a latency-target
pass. A first implementation scanned every donor neighborhood; the final version
uses bounded summed-area tables for the same frozen-donor arithmetic means.
clang-format 17, whitespace checks, pinned build and verified frontend asset
preparation passed. Reload an existing replay tab for the new worker. New CI,
full labeled replay accuracy and physical accuracy/latency remain pending.

The subsequent discussion of delaying opening by two/three rows from the tip
was not implemented. The existing two-row and flat-front acceptance conditions
remain unchanged, including the reported hover counterexamples. No inferred
starting-y rule was silently introduced.


## Bounded contour projection (2026-12-09)

Pinch onset now searches up to 15 analysis rows behind the tip for a touching
outline that opens outward. Each side gets at most two distinct outlines,
ordered from the tip upward. Identical pixel outlines repeated across brightness
thresholds count once; differently shaped threshold outlines count separately.
The first opening per outline is evaluated. A failed second outline exhausts
that side even if a third might pass. Left and right budgets are independent.
Side opening is evaluated while moving upward along the finger. Openings at the
tip or one row behind it remain direct, as does the pre-existing flat-front test.
Delayed side openings use a least-squares x(y) fit over two through four distinct
rows. Its x at tip.y must lie within the inclusive distal arc's min/max x, without
an extra margin. The forward band veto still allows at most two pixels ahead of
the tip and consumes an attempt when it rejects a candidate. Band connectivity
and all fitting are clipped at the 15-row upper limit. Full rules and tie-breaks
are in [the detector documentation](../docs/cv_pipeline.md#pinch-contact-rule).
Optional native diagnostics report each attempted side/floor/touch/opening,
projection and decision without changing the worker protocol.

The paused alternate directional ink-reconstruction experiment was removed from
the working implementation before this change. Constants, ShadowMeasurements.cpp
and ShadowMeasurements.hpp were restored and SHA-256 matched the last validated
box-averaging WASM source manifest. This also removes the unfinished experiment's
compile failure. The existing validated ink averaging, four/seven-row geometry
fallback, reference guards, pitch/target filtering and anchor retention remain.

The updated pinch suite exercises delayed projection, exact 15-row boundaries,
projection misses/edge inclusion, first-to-second fallback, identical-outline
threshold deduplication, third-candidate suppression and independent side budgets,
while retaining direct, forward, availability, routing and lifecycle regressions.
No test requires a new six-pixel length or minimum widening-angle heuristic.

Development input inspection reconstructed the three native class PNGs in
`backend/src/CV/cases/` as exact >20/>40/>60 masks and re-extracted fingertips.
All nine main fingertips in case_1796792625865834, case_1796792649612938 and
case_1796792655114481 accept as fresh onsets. These inputs are 640×360 analysis
images paired with 1280×720 camera images. The second capture middle tip and third
capture middle tip each reject a first forward-extending candidate, then accept
a second projected candidate. Ignored local evidence is in
`backend/test-results/contour-projection-2026-12-09/`, including input hashes and
per-tip attempts. These are palette-preserving diagnostic replays without camera
reference history, current geometry acquisition, browser targets or retained
anchors. They are not a labeled accuracy result or physical contact proof.

Previously saved browser-class inputs expose remaining limitations: 097/099 ring,
114 pinky and 118 ring reject; 107 middle accepts; 153 ring and 172 pinky still
accept the reported hovers. The 066 index now rejects after its first two outlines
on each side fail the forward veto, despite acceptance by the previous unlimited
outline search. Distinct brightness outlines of one physical artifact can consume
multiple attempts. The requested cap is preserved; no extra heuristic was added
to tune away these cases. Full-video and held-out accuracy remain pending.

Final macOS arm64 verification: native Release CTest 10/10, Emscripten CTest
4/4, and `sh backend/run_shadow_camera.sh --help` passed. Node 24.2.0 and Chrome
158.0.8127.108 module-worker parity each passed 27 frames, four pressed snapshots
and 20,889,600 compared plane samples. Final Node fixture evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-gURcLI`;
browser evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-SHABPC`.
Coarse fixture processFrame maxima were 50ms in Node and 31ms in Chrome; these
portability-run observations are not a physical latency or accuracy-target pass.
clang-format 17 and whitespace checks passed. The pinned WASM build and verified
frontend asset preparation passed. Both the native camera executable and frontend
WASM now use this rule; reload an existing replay tab to replace its worker.
Frontend source was unchanged in this revision; frontend UI suites were not run.
New Actions, labeled full-video accuracy and physical latency/accuracy remain
pending.


## Classified-mask cleanup (2026-12-09)

Historical broad cleanup pass, superseded by the regional revision below.

The production pipeline now cleans current classified masks after finger extraction
and shadow measurement, before final tip extraction, retained-anchor matching and
contact evaluation. Writes are restricted to the calibrated playable footprint
plus 16 analysis pixels. This does not use a saved print-location mask.

Small enclosed, eight-connected clear holes of at most nine pixels fill in finger
masks and each cumulative shadow class, only with valid finite measurements and
full containment in the cleanup region. Shadow filling requires shadow on the hole
boundary. Open and diagonally open gaps, larger holes and missing samples remain.
A single frozen-snapshot thickness check retains shadow pixels belonging to a
solid 2×2 patch of shadow/finger foreground. It removes one-pixel lines and tails
without using removals to peel subsequent edges. Finger pixels are never removed.
Unchanged shadow classes preserve exact scores; edited classes use their cutoff
bounds. Raw measurements and availability remain unchanged. Identical bands share
work. See [current rules and limitations](../docs/cv_pipeline.md#processing-regions-and-classified-mask-cleanup).

Local macOS arm64 Release verification:

- Native CTest: 11/11 passed, including the new `cv_mask_cleanup` suite. It checks
  broad edges and two-pixel strips at every classification boundary, attached and
  isolated thin lines, diagonal artifacts, enclosed holes and repaired small
  bodies, larger/open/diagonal gaps, region boundaries, unavailable/nonfinite
  samples, raw/valid preservation, input rejection and no finger deletion.
- Actual pinch-contact regression: a connected one-pixel forward tail vetoes the
  original shape, then cleanup permits onset; a broad forward shadow still vetoes.
- Pinned Emscripten 4.0.20 build and CTest: 5/5 passed. The tracked WASM bundle was
  rebuilt and verified frontend asset preparation passed.
- Node 24.2.0 parity: 30 frames, five pressed snapshots and 23,347,200 compared
  plane samples passed. Evidence:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-2x4ik7`.
- Chrome 158.0.8127.108 module-worker parity: the same 30 frames, five pressed
  snapshots and 23,347,200 plane samples passed. Evidence:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-erW0EL`.
  Added RGBA fixtures explicitly assert filled finger/shadow holes, removal of an
  attached thin forward tail, preserved raw drop and an accepted production onset.
- Frontend lint, TypeScript, all 994 Vitest cases and 42 contrast pairs passed.
  Production build passed after retrying with network access for Google Fonts.
- `git diff --check` and clang-format 20.1.7 dry-run passed on changed C++ files;
  the repository-required clang-format 17 was unavailable locally.

Coarse parity processFrame maxima were 75 ms in both Node and Chrome. These runs
include startup and were not controlled paired performance measurements; they do
not establish physical press-to-sound latency or a 50 ms pass. No representative
labeled-video accuracy result is claimed. A genuine isolated one-pixel shadow can
also disappear, and small enclosed clear islands deliberately fill. Existing
anchor retention can still retain false presses. Full-video, physical and new
Actions evidence remain pending. User-owned GitHub and video-fixture work was
left unchanged.


## Regional processing and print-edge cleanup (2026-12-09)

This supersedes the broad classified-mask pass above. Normal playing now processes
actual white/black press patches expanded by 20 analysis pixels on all image axes,
with a further three-pixel halo for frozen ink donors. Reference luma, ink flags,
projected regions and pixel-index lists are cached atomically at reference capture.
Normal RGB subtraction and component starts use only these sample indices; normal
shadow measurements use the press-context indices. Refined growth stays inside the
sample region, and a finger cut off at its boundary cannot become a fingertip.
Skipped shadow pixels remain unavailable (`valid=0`, `score=0`); raw drops outside
the sample halo are zero/unmeasured. Full-sized diagnostic storage and input resize
remain. Full-frame finger checks run separately on reference-refresh attempts to
preserve the entire-paper occupancy guard.

Cleanup now writes only within two analysis pixels of reference ink boundaries,
intersected with the press-context region. Broad black interiors and ordinary
paper are excluded. Bounded hole searches inspect at most ten background pixels
per seed instead of whole-frame connected-component passes. Finger holes can fill
observed ink gaps without inventing valid shadow measurements; missing alpha cannot
fill. Only changed finger masks require another fingertip extraction. Thin-shadow
support still reads a frozen mask once; removals never erode successive edges.
The two-pixel band tolerates small paper drift; larger movement needs recapture.

Verification on local macOS arm64:

- Native Release CTest: 11/11 passed. Updated pipeline expectations explicitly test
  uniform values in measured regions, unavailable skipped pixels, regional occlusion
  context and black diagnostic background. Reference-policy tests still check paper
  margins outside normal playing regions, moved sheets, recent presses and cadence.
- Expanded `test_mask_cleanup.cpp`: 1–3 octave press neighborhoods cover less than
  65% of the 640×480 fixture frame; regional RGB subtraction and cached luma/ink
  recovery match the full-frame oracle at every selected pixel; skipped validity,
  exact scores away from print, two-pixel print tolerance, broad-ink interior
  exclusion, cropped-tip rejection and observed-ink versus missing-alpha holes pass.
  Half-pixel raster ties are stable against tiny homography perturbations.
- Pinned WASM build and Emscripten CTest: 5/5 passed. Verified frontend asset
  preparation passed. Node parity passed 30 frames, five pressed snapshots and
  23,347,200 plane samples. Node evidence:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-t2rLBR`.
- Chrome 158.0.8127.108 worker parity passed the same 30 frames and 23,347,200 plane
  samples, including fresh onset, filled finger/shadow holes near reference print,
  thin-tail removal and preserved signed raw drop. Final Chrome evidence:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-F5SuzX/result.json`.
- Frontend lint, TypeScript, all 994 Vitest cases, 42 contrast checks and production
  build passed. Chrome production integration passed three-step calibration/version
  2 save, separate Home reference, real worker/worklet note delivery, hold/release,
  recapture, blocked reference, camera loss, encoded replay and sidecar rejection.
  Evidence: `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-vision-live-kSj2iG`.
- Whitespace checks and clang-format 20.1.7 dry-run passed; required version 17 was
  unavailable locally. No GitHub/Actions operations were performed. User-edited video
  and label fixtures were not changed by this work.

Paired worker benchmark: Apple M2, 16 GiB RAM, Darwin 22.6.0 arm64, headless Chrome
158.0.8127.108. Both builds received the same 30 preloaded RGBA frames per round
(including 1–3 octaves, resizes, presses and refreshes) in the same worker. Build
order alternated, with two warmup rounds followed by five measured rounds. Timings
bracket only synchronous `processFrame`, excluding fetch/decode, diagnostic copies,
camera exposure, worker transport and audio. Each build has 75 normal-playing and
60 capture/refresh observations. The separate capture/refresh phase includes cache
construction and full-paper occupancy checks; it is not a hot-frame measurement.

| Phase / metric | Previous broad pass | Regional pass |
| :--- | ---: | ---: |
| Normal playing mean | 31.10 ms | 2.38 ms |
| Normal playing p50 | 29.50 ms | 2.20 ms |
| Normal playing p95 | 40.80 ms | 3.90 ms |
| Normal playing maximum | 49.60 ms | 4.00 ms |
| Capture/refresh mean | 20.05 ms | 23.98 ms |
| Capture/refresh p50 | 7.50 ms | 28.00 ms |
| Capture/refresh p95 | 38.30 ms | 45.10 ms |
| Capture/refresh maximum | 38.60 ms | 45.50 ms |

The final parity's coarse startup-inclusive maximum was 94 ms in Chrome. The earlier
Node parity maximum was 214 ms while frontend checks ran concurrently. These are
not warmed distributions or physical latency claims. The paired benchmark above
is the same-fixture comparison. Initial captures and refreshes can still stall a
worker frame; camera-frame dropping and end-to-end physical latency need separate
measurement. Representative labeled-video accuracy, hover behavior and new Actions
evidence remain pending. Narrowing the sampled area can affect fingertip geometry;
these synthetic checks do not establish unchanged real-camera accuracy.

Reproduce the optional comparison while retaining the old bundle in a separate
directory:

```sh
node tests/cv/wasm_browser.mjs --baseline /path/to/old-vision-dist
```

The runner writes `result.json` alongside its fixture evidence, including hardware,
Chrome version, distributions and both WASM SHA-256 hashes. The saved comparison
used baseline `661ab25e68f66a6c17b9c189b7cf4e6c4552a13bfd8599bebe3d4946f95bb32a`
and current `fbfc67968df9debab7f5414411d0e10e85086474fe2004051903e75adc606112`.


## One-octave label timestamp conversion (2026-12-09)

Converted the user-authored seconds in `one_octave_1.json` and
`one_ocatve_2.json` to zero-based frame indexes using nearest-frame rounding at
their declared 30 fps, including reference frames and labeled ranges. The first
clip has reference 0, range [38, 515) and 33 intervals; the second has reference
59, range [68, 399) and 23 intervals. All intervals have positive lengths, both
edges inside the labeled range, and a released frame between repeated same-key
presses. JSON round-trip and whitespace checks passed. This verifies conversion
and structural bounds only; no video accuracy or latency rerun is claimed.


## Rebuilt one-octave accuracy and latency (2026-12-09)

Ran the production browser accuracy suite, then software-latency suite, sequentially
on the two user-rebuilt clips and their converted 30-fps labels. Selected only these
two fixtures because the other labels still reference missing videos. Labels were
snapshotted in a temporary fixture root; media files and repository labels were not
modified. Input hashes are saved beside each output. Runtime: dirty working tree
based on e816218, Vision WASM SHA-256
`fbfc67968df9debab7f5414411d0e10e85086474fe2004051903e75adc606112`, Apple M2,
Darwin 22.6.0 arm64, Chrome 158.0.8127.108. Both clips decoded at 1620×1080 / 30 fps;
AudioWorklet sample rate was 44,100 Hz.

| Clip | Expected transitions | Extra / missed | Combined error | Matched presses |
| :--- | ---: | :--- | ---: | ---: |
| one_octave_1 | 66 | 43 / 11 | 81.82% (FAIL) | 25/33 |
| one_octave_2 | 46 | 24 / 8 | 69.57% (FAIL) | 20/23 |
| Combined | 112 | 67 / 19 | 76.79% (FAIL) | 45/56 |

Accuracy uses one-frame edge tolerance and the strict below-3% target. Wrong pitches
can count as both extra and missed transitions. The clips produce detections; these
are not total detection failures. Because media and labels were replaced, these
results do not establish an optimization regression relative to older recordings.
No independent ground-truth or held-out-data claim is made.

| Clip | Matched timed notes | Software latency median / p95 / max | Processed / skipped source frames |
| :--- | ---: | :--- | :--- |
| one_octave_1 | 32 | 36.42 / 41.13 / 41.13 ms | 265 / 249 |
| one_octave_2 | 20 | 35.60 / 40.09 / 40.09 ms | 180 / 159 |

Both timing measurements completed with valid clocks, approximately 2.90 ms clock
uncertainty, and no missing render receipts. Clock drift was 1.72 / 2.54 ms for
clips 1 / 2. Timing matching uses the existing wider 30-frame window; unmatched
detected presses (11 / 8) are excluded from these matched-note distributions.
No matched sample reached 50 ms. This measures frame-available callback to the first
nonzero matched AudioWorklet voice contribution; it excludes camera exposure,
video decoding, device/output buffering and physical speaker response. Overall
latency `passed` remains null; this is not a physical latency pass.

### Vision-only processing

The worker's `processMs` brackets `model.processFrame`, including RGBA input copy,
native resizing/preprocessing and CV. It excludes canvas readback, worker message
transport, optional diagnostic copies and audio. All processed post-reference
frames are included, rather than only matched note onsets.

| Clip | Frames | Mean | Median | p95 | Maximum | Frames >=50 ms |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| one_octave_1 | 265 | 28.24 ms | 27.80 ms | 29.80 ms | 78.40 ms | 1 |
| one_octave_2 | 180 | 28.79 ms | 28.20 ms | 30.70 ms | 84.30 ms | 1 |

These real-clip timings should not be substituted with the earlier 2.2 ms synthetic
benchmark median: that benchmark used smaller fixture inputs and a different frame
population. They are software processing measurements, not physical latency.

Results:

- `frontend/test-results/cv-verification/2026-12-09-regional-accuracy/`
- `frontend/test-results/cv-verification/2026-12-09-regional-latency/`
- The latency directory includes `vision-timing-summary.json` derived from every
  recorded `stages[].processMs` sample. These ignored outputs are local evidence;
  new Actions evidence remains pending.


## Three-pixel print cleanup (2026-12-09)

Replaced nine-pixel enclosed-hole filling and frozen 2x2 thickness pruning with
centered vertical then horizontal three-pixel passes in the existing two-pixel
reference-print boundary band. Clear/no-shadow and unavailable measurements share
one category. Two classified neighbors repair a center using the average shadow
score; one finger plus one shadow uses the shadow score, and two fingers fill a
finger. Horizontal clear neighbors remove a shadow center. Existing fingers,
raw drops, missing-alpha samples and pixels outside the band are preserved.
Each pass reads a frozen snapshot; horizontal reads the completed vertical pass.

Local Release build and native CTest: 11/11 passed, including updated directional
and existing regional/reference/contact checks. Replayed original one_octave_1.mov
frames 0–63 with reference frame 0 and no automatic refresh before frame 63, using
both the prior native library and updated library. Preview files are in
`images_test_cases/cleanup-preview-frame63/`. This is a visual single-frame
comparison, not an accuracy measurement. Browser/WASM rebuild, formatting with
clang-format 17, representative video accuracy, physical latency and Actions
execution remain pending. GitHub is managed by the user.


## Single ink recovery and faint reference lines (2026-12-09)

Removed the earlier 7x7 donor averaging from both full-frame and cached regional
shadow measurement. Measured raw drops are retained, ordinary paper is classified
directly, and reference ink stays unavailable until the vertical/horizontal
three-pixel recovery. No enclosed-hole or thickness cleanup precedes it.

Reference ink identification still runs only on the accepted empty scene. The
local reference-contrast threshold changed from 65% to 97% with a minimum absolute
contrast of 8 luma units; pixels below luma 40 remain ink. The 7x7 local maximum
identifies reference ink only and does not recover shadow scores. This catches
thin/blurred back-page borders and dividers in the development clip. Noise and
illumination-ramp synthetic cases verify small changes stay ordinary paper;
representative physical precision/recall remains unmeasured.

Local native Release CTest: 11/11 passed. Updated tests explicitly assert faint
reference lines remain unclassified before recovery, unchanged paper measurements,
minimum contrast/noise and smooth-ramp rejection, alpha/mask validation, the sole
directional recovery reconnecting a forward-tail veto, and regional/full-frame
measurement equivalence. The parity fixture uses a one-pixel finger gap compatible
with the three-pixel rule instead of the former 2x2 hole-fill expectation.

Replayed one_octave_1.mov frames 0–79, using reference frame 0 and no automatic
refresh in this interval. Before images bypass all recovery; after images use only
the production directional pass. White combines clear and unavailable samples for
this diagnostic display; purple is finger. The black reference overlay traces
actual detected ink boundaries, not the expanded cleanup band. Images are in
`images_test_cases/single-recovery-frame63/` and
`images_test_cases/single-recovery-frame79/`, including before, vertical-only,
after, reference overlay and comparison images. Both frames retain one pressed
key in this native replay. Wider gaps remain; this is a development preview, not a
representative contact-accuracy result. The former preview directories are
historical and include the earlier averaging stage.

WASM/frontend verification: pending. Formatting used clang-format 20.1.7; required
version 17 is unavailable. GitHub operations are managed by the user; Actions,
representative full-video accuracy and physical latency remain pending.


## Preserved classification before recovery (2026-12-09)

Corrected the intermediate faint-line change: the ink mask must not clear any
pre-recovery classifications. Both full-frame and regional measurement paths now
use the original alpha/reference-floor validity and direct signed luma difference
at every measured pixel, including detected ink. The improved reference mask only
selects the subsequent directional recovery region. There is no 7x7 averaging or
blanket ink clearing before recovery.

Native Release build and all 11 CTest checks passed. Pipeline tests now explicitly
verify gray/faint ink retains its direct score, including a valid score-80 shadow;
reference-floor/alpha behavior stays intact. The forward-tail test verifies its
original score-5 line survives measurement and is repaired only afterward.
Corrected previews are in `images_test_cases/preserved-baseline-frame63/` and
`images_test_cases/preserved-baseline-frame79/` (`comparison.png`, direct before,
vertical-only, final recovery and reference-ink overlay). Both replayed frames
report one pressed key. Previous single-recovery previews used
blanket ink clearing and are superseded. WASM/browser work is held for user review;
the tracked bundle is from the preceding intermediate implementation and does not
yet include this correction. No new Actions or physical accuracy/latency claim.


## Historical shadow-classification comparison (2026-12-09)

Compared the original direct shadow classifier from revision `634408c` (before
7x7 ink recovery) against the current direct full-frame classifier and the actual
regional pre-recovery snapshot on one_octave_1 frames 63 and 79. Both paths receive
identical decoded RGBA analysis pixels and reference frame 0, with the same finger
mask held fixed for rendering. Each frame has 273,280 full-frame analysis pixels
and 25,133 selected regional measurement pixels. There are zero differences in
full-frame raw/score/valid arrays, regional raw/score/valid arrays, and rendered
pixels inside the common measurement region. Pixels outside the region are masked
identically for the display comparison. This does not compare the entire old
finger pipeline, historical camera/reference captures, or the post-recovery result.

Artifacts: `images_test_cases/classification-baseline-verification/`, including
`results.json`, hashed input provenance in `inputs.json`, original/current images,
and comparison images for both frames. The original source was extracted with
`git show 634408c:backend/src/CV/ShadowMeasurements.cpp`; only its symbol names and
references to the original constants (640, 40) were isolated for side-by-side native
execution. No production algorithm was changed by this comparison. Differences
from earlier historical screenshots remain unexplained; there is no evidence here
that their exact frame/reference/rendering conditions match these inputs. No WASM
or browser work was resumed.


## Corrected recovery WASM frontend handoff (2026-12-09)

Rebuilt the final preserved-classification pipeline with the pinned WASM toolchain
and copied the verified matching loader/binary bundle into `frontend/public/vision/`
with `node frontend/scripts/prepare-vision.mjs`. All source hashes match the current
native CV files, and every copied asset matches the tracked handoff bundle.
WASM SHA-256: `2d280af74f3eab84d1426e45093626d51b5cbbed37afc9f3d88d18cb5fd41d5d`.
This supersedes the earlier WASM hold/intermediate-bundle notes. Direct finger and
shadow classifications precede the sole vertical/horizontal recovery; the mask
only selects its region. There is no initial donor averaging or blanket ink clearing.

Final WASM CTest 5/5 passed. Node parity and Chrome 158.0.8127.108 module-worker
parity each passed 30 frames, five nonempty pressed snapshots and 23,347,200 plane
samples. Node evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-1efXZW`.
Chrome evidence:
`/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-HrHhzf/result.json`.
Native 11/11 and exact historical classifier comparisons are recorded above.
Earlier frontend lint, TypeScript, 994 Vitest tests, 42 contrast checks and the
production build passed during this work, before the final WASM-only recopy;
those are not new frontend integration executions on this final binary. No remote
deployment or GitHub operations were performed. Reload the frontend page to replace
an already-loaded worker. Full physical camera accuracy/latency and Actions remain
pending; the parity checks are synthetic software evidence.


## Two-octave first-clip label conversion (2026-12-09)

Converted user-authored seconds in `two_octaves_1.json` to zero-based frames at its
declared 30 FPS with nearest-frame rounding. Reference 0.867 s becomes frame 26;
labeled range [1.000, 13.998) s becomes [30, 420). All 27 key intervals retain their
pitches and ordering, have positive duration and both edges inside the range, with
released frames between repeated presses. Updated the video reference to the
existing `two_octave_1.mov`. The actual `parseVerificationClip` importer accepted
the converted fixture; JSON round-trip, media-path existence and whitespace checks
passed. No media, other labels, CV runtime or WASM assets were modified. No new
video accuracy/latency execution or independent FPS/ground-truth review is claimed.


### 3x3 closing experiment (2026-12-09)

Temporary local experiment at the existing post-classification `MaskCleanup`
stage: `morphologicalClosingEnabled=true` selects OpenCV rectangular 3×3 closing
(one dilation then erosion) separately for binary fingers and scalar shadow
scores. Existing print-edge write bounds, raw drops, observed/finite guards and
finger-change re-extraction remain. The previous directional recovery is retained
and exercised with the switch disabled. Closing preserves isolated shadows;
representative accuracy and physical latency have not been measured for this mode.

Local macOS arm64 / Apple M2 verification:

- Native Release build and CTest: 11/11 passed.
- WASM build and CTest after build completion: 5/5 passed. An initial overlapping
  build/test invocation saw mismatched JS/WASM artifacts; the completed-build
  rerun above passed all suites.
- Node and Chrome 158.0.8127.108 module-worker parity: each passed 30 frames,
  including 23,347,200 compared plane samples. Local output directories:
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-parity-Yo01bS`
  and `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-497T4A`.
- Verified bundle copied with `node frontend/scripts/prepare-vision.mjs`.
- Changed C++ files pass available clang-format 20.1.7 dry-run; required
  clang-format 17 is unavailable locally. Actions execution remains pending.

## First pinch outline per side and band (2026-12-09)

The pinch detector selects the closest touching outline independently on each
side in each strict cumulative shadow band. Outlines need at least three distinct
pixels. The search reaches ten rows behind the tip and traces up to ten contour
steps in either direction from the selected pinch. A forward veto, missing
opening, or failed projection ends that side and band's attempt. The existing
side widening, flat-front opening, projection and forward-limit checks govern
acceptance.

Replayed frames 0–68 of `one_octave_1.mov` with frame 0 as the reference in
Chrome 158.0.8127.108 on macOS arm64 (Apple M2). Both WASM builds received the same
decoded 1620×1080 pixels at 30 fps. The baseline held key offset 11 from frames
55–61, including the reported hover at frame 58. The updated build emitted no
keys on frames 55–61. Both builds treated the middle fingertip as Released when
frame 58 followed the reference directly. In the ordered baseline, frame 58
still used the anchor created at frame 55.

The Chrome frame-55 classification was also replayed directly through both
native pinch functions at the middle tip (251, 182). The baseline accepted a
yellow-band right outline whose pinch was seven rows behind the tip, with an
opening two rows ahead. The updated detector selected a closer pinch and rejected
the connected forward shadows on both sides in all three bands. The first
labeled chord starts at frame 65. The updated build reported A4/B4 at 66 and C5
at 67. The baseline reported A4/B4 at 64 and C5 at 67. This is a targeted
replay; representative press and release accuracy and physical latency remain
unverified. Local evidence is in `build/pinch-frame058/chrome-replay.json` and
`build/pinch-frame058/frame55.png`.

- Native Release CTest 11/11, camera viewer help, and WASM CTest 5/5 passed.
- Node and Chrome module-worker parity each passed 30 frames, with five pressed
  snapshots and 23,347,200 compared plane samples. Browser report and synthetic
  benchmark evidence are in
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-wasm-browser-D8okJf/result.json`.
  Playing p50/p95 were 4.6/6.3 ms for the baseline and 4.7/6.4 ms for the update
  (75 synthetic playing samples each). These timings cover software processing.
- The verified WASM bundle was prepared for the frontend. Whitespace and
  clang-format 20.1.7 checks passed. clang-format 17 and Actions evidence are
  pending.
- Frontend lint, TypeScript, 994 Vitest tests, contrast and production build
  passed. The Chrome production Home suite passed with the shipped Vision
  worker and AudioWorklet, including hold/release and encoded replay. Its local
  fixture directory was
  `/var/folders/kq/8n8k7x6x4c160nx6p6f9hp0c0000gn/T/makeshift-vision-live-VQQgEe`.

## First-outline pinch accuracy and software latency (2026-12-09)

Ran the production browser accuracy suite and then the paced software-latency
suite with the first-outline pinch build. Chrome 158.0.8127.108 ran on an Apple
M2 (Darwin 22.6.0 arm64). Input clips were 1620×1080 at a nominal 30 fps, and
the AudioWorklet ran at 44.1 kHz. The runner used a snapshot of the three
available supported label/video pairs during the user's manual review and
verified the served WASM SHA-256
`96db3e1f251117b0f0a39135a2d255da2a7bca391cd5ae28c26de2fccb012257`.
Other label files referenced absent media filenames or an unsupported octave
count. The snapshot stayed fixed for both suites.

| Clip | Extra / missed press edges | Extra / missed release edges | Combined errors |
| :--- | :--- | :--- | :--- |
| one_octave_1 | 10 / 5 | 9 / 4 | 28/66 (42.42%) |
| one_octave_2 | 5 / 4 | 6 / 5 | 20/46 (43.48%) |
| Combined | 15 / 9 | 15 / 9 | 48/112 (42.86%) |

Accuracy uses one-to-one edge matching with a one-frame tolerance. Neither clip
met the strictly under-3% target. Both clips ended with all keys released.
The earlier regional run on the same media and label hashes recorded 67 extra
and 19 missed edges. The earlier build also used different mask cleanup, so this
comparison covers the full build change.

| Clip | Matched voices | Frame-to-worklet p50 / p95 / max | At least 50 ms | Vision p50 / p95 / max | Processed / skipped |
| :--- | ---: | :--- | ---: | :--- | :--- |
| one_octave_1 | 31 | 38.32 / 55.34 / 68.39 ms | 2 | 29.10 / 31.30 / 78.20 ms | 266 / 247 |
| one_octave_2 | 21 | 41.07 / 44.29 / 62.23 ms | 1 | 29.00 / 33.60 / 88.70 ms | 173 / 165 |

The clocks were valid with 2.90 ms uncertainty and 3.23/1.94 ms drift. Both
runs returned every render receipt. The matched latency summaries exclude
4/3 unmatched detected presses. The separate Vision timing covers every
processed post-reference frame. Physical camera, output-device and speaker
delays remain unmeasured.

Both runners terminated at the two-octave fixture because reference frame 26
failed marker capture. A fresh capture scan covered every pre-label frame.
Frames 0–18 passed the marker check but show a hand over the printed sheet.
Frames 19–29 were rejected with `markers-missing-or-invalid`. The
tests require an empty reference before the labeled range (which starts at frame
30). The two-octave attempt therefore produced neither a score nor a latency
distribution. Repository media and labels were preserved.

Per-clip reports, the combined summary, input hashes, and the two-octave frame
scan are in `frontend/test-results/cv-verification/2026-12-09-first-pinch/`.

### Two-octave retry with frame 15 (2026-12-09)

At the user's request, both suites ran on `two_octave_1.mov` with frame 15
as the reference, with a hand visible over the printed sheet. This capture
passed marker detection. The reference frame was changed only in the run's
local copy of the sidecar. The labeled range [30, 420), note labels, media,
production WASM and Chrome version matched the original attempt.

Accuracy was 20 extra or missed edges out of 54 labeled transitions (37.04%).
Of the press edges, six were extra and ten were missed. Four release edges
were missed. All keys were released by the end of the labeled range.

The software-latency run matched 22 rendered notes with p50 40.41 ms and
p95/max 43.51 ms. There was one unmatched detected press, zero missing
render receipts and a valid clock with 2.90 ms uncertainty and 1.85 ms drift.
The worker processed 212 frames and skipped 191. Vision-only processing
p50/p95/max was 29.50/31.00/91.30 ms. These are software measurements with the
user-selected reference conditions. Local reports are in
`frontend/test-results/cv-verification/2026-12-09-first-pinch/two-octave-frame-15/`.

## Pinch widening before forward crossing (2026-12-09)

The ten-step trace measures horizontal gap growth from the selected pinch and
uses 25% of the estimated finger width. Each side and shadow band is independent.
A trace that reaches the forward limit first rejects that side and band. A point
beyond two pixels forward cannot count toward widening even when it would reach
the gap threshold. The code uses the earlier decisive step across both contour
directions for that side, with a forward crossing taking precedence on a tie.
The same-row side-edge reference is carried into the front for traces beginning
behind the tip.

Local native CTest passed 11/11 and Emscripten CTest passed 5/5. Node and Chrome
worker parity each passed 30 frames, including five pressed snapshots and
23,347,200 compared plane samples. The updated WASM was copied to the frontend
after hash verification. Its SHA-256 is
`0526b4dfe5a6d9ef0506b6193830c18767573ede077453215146b9f3f9ef7380`.

Paired ordered replay of `one_octave_1.mov` in Chrome 158.0.8127.108 on Apple M2
used the same reference frame 0 and decoded input for both builds. The updated
build includes C5 at frame 66 alongside A4/B4. The checkpoint first reports C5
at frame 67. The fresh frame-55 middle fingertip remains Released. The update
introduces an early B4 at frame 57, retained through frame 61, and a C5 at frames
60–62. Those onsets precede the labeled frame 65. In the saved frame-57 mask,
the B4 trace can move along the narrow distal finger–shadow seam to accrue six
pixels of gap without crossing forward.

The reported E4 hover at frame 172 still triggers. In the saved classification,
the left yellow trace crosses forward by three pixels after two steps. The
right yellow trace starts four rows behind the tip and reaches a five-pixel
gap increase nine steps later, while moving toward the hand. The rule accepts
that side. Chrome also emitted E4 from a fresh reference-to-frame-172 replay in
both builds. During ordered replay the update additionally reports F4 from
frame 169. These cases remain open. Local replay output and native traces are
in `build/pinch-expansion/`. No full labeled or physical-latency rerun was done
for this change.

## Forward probe at each pinch contour step (2026-12-09)

Probe straight ahead from the selected pinch and each traced contour pixel
before crediting any widening at that point. A continuous run in the same
shadow band that reaches three analysis pixels ahead of the tip rejects the
side and band. A gap, finger or missing sample ends the probe. Widening
established at an earlier step still qualifies.

The saved frame-57 mask gives the middle finger a tip at (253, 183). The
selected cyan, green and yellow pinches start at (253, 184). At that column the
shadow reaches row 186, so all three bands reject before a sideways contour
step can count. The earlier rule accepted six pixels of apparent widening as
it followed the seam beside the fingertip.

On matched ordered Chrome 158.0.8127.108 replay of `one_octave_1.mov` with
reference frame 0, the forward probe cleared the early B4/C5 at frames
57–62 and preserved A4/B4/C5 at frame 66. An A4 remains at frame 63 and E4
still triggers at frame 172. The full accuracy and physical latency suites
remain pending for this build. Baseline and updated replay snapshots are in
`build/pinch-forward/chrome-replay.json`.

Native Release CTest passed 11/11 and Emscripten CTest passed 5/5. Node and
Chrome module-worker parity each passed 30 frames and 23,347,200 plane samples.
The updated WASM and the copy under `frontend/public/vision` both have SHA-256
`4612d632457b94c6fb78c7a983a6a0ce00b4e3eadb26f6ff543359e7260a5cee`.

## Band-specific forward limits and 15-row contour rise (2026-12-09)

A continuous yellow-or-darker forward run rejects at two pixels ahead of
the fingertip, including when encountered on a lighter cumulative band
outline. Green and cyan reject at three pixels. The nearest pinch is searched
within ten rows, and widening must reach 25% of finger width in ten contour
steps. The same branch must also reach at least 15 rows above the tip. The
trace may use additional steps after widening to confirm the rise.

Paired Chrome 158.0.8127.108 replay of `one_octave_1.mov` used frame 0 as the
reference. Frames 57–65 reported no keys with the update, including the
previous early A4 at frame 63 and B4 at frames 64–65. Frame 66 reported A4
and C5, with B4 joining at frame 67. The reported rightmost hover is Released
at frame 172 in both ordered and fresh checks with the update. In the ordered
run E4 disappears at frame 172 and F4 remains held from an earlier frame.
A fresh detection still reports a raw E4 key from the middle fingertip at
(921, 521) in source coordinates. This is separate from the reported
rightmost hover at (985, 473). The full labeled accuracy and latency suites
remain pending for this build.

Native Release CTest passed 11/11 and Emscripten CTest passed 5/5. Node and
Chrome worker parity passed 30 frames and 23,347,200 plane samples. The
verified bundle and its frontend copy have SHA-256
`63e7f7a99144aa4da77a25104bbb45333c93b294b92ad9527ba62d0297440c86`.
The paired replay and native snapshots are in `build/pinch-rise/`.

### Checkpoint restored after the contour-rise experiment

The last experimental build was tested on the same three recorded inputs and
reference frames as the first-outline checkpoint, including the frame-15
hand-visible two-octave retry. Its accuracy run produced 118 extra or missed
transitions out of 166 (71.08%), compared with 68/166 (40.96%) for the
checkpoint. The latency run was stopped when the checkpoint was restored.
The earlier probe and rise entries above describe historical builds.

The native detector and the tracked and frontend WASM files were restored to
checkpoint `a3f0b56`. The experimental diff is saved at
`build/pinch-experiment-before-reset/experiment.patch`, and the recorded test
reports are in `frontend/test-results/cv-verification/2026-12-09-pinch-rise/`.

## Local forward check on the first-outline checkpoint

This experiment starts from `a3f0b56`. At the selected pinch and each
traced outline pixel before opening, a continuous same-band column reaching
three analysis pixels ahead of the tip stops the trace. The regression cases
cover a run at the pinch, a run at the opening pixel, and a connected tail
after opening. The checkpoint's opening and delayed projection rules still
apply.

- Native Vision CTest passed 11/11 and Emscripten CTest passed 5/5.
- Node and Chrome worker parity each passed 30 frames with five pressed
  snapshots and 23,347,200 compared plane samples. Chrome 158.0.8127.108
  ran on an Apple M2 with Darwin 22.6.0.
- The built bundle and the copy under `frontend/public/vision` share SHA-256
  `6e95deffdcdb8d343d8fb7663e9d47c99524d53e5502db084d16c406d2361b7d`.
- On the same three clips, the local forward rule scored 92/166 transition
  errors (55.42%), with 72 extra and 20 missed. The checkpoint scored 68/166
  (40.96%), with 36 extra and 32 missed. The two-octave run used the hand-visible
  frame-15 reference. No measured note reached 50 ms in 78 matched software
  samples. Reports are under `frontend/test-results/cv-verification/local-forward/`.
  Actions results are pending.

## Clearance for sideways opening in front of the fingertip

The native regression covers a hugging outline, a diagonal finger neighbor,
and two qualifying steps after a hugging segment. The existing forward-run
checks still apply during the walk.

The rebuilt native detector was replayed against the masks and shadow bands
reconstructed from the saved one-octave PNGs. The F4 fingertip at frame 169
and the G4 fingertip at frame 171 were both Released. An earlier saved
frame-66 classification still produced all three chord contacts. These were
isolated frame checks.

Native Vision CTest passed 11/11 and Emscripten CTest passed 5/5. Node and
Chrome worker parity each passed 30 frames with 23,347,200 compared plane
samples. The backend and frontend WASM SHA-256 is
`a064ebbdc02afbb7639577e880a55f754090c68cda7062f03d4e26d8017cd87a`.
The three-clip replay produced 84/166 errors (50.60%), with 54 extra and 30
missed transitions. All 76 matched frame-to-AudioWorklet samples were below
50 ms. The full replay omitted the frame-169 F4 and frame-171 G4 triggers, but
the A4 onset moved from frame 159 to 163. See `frontend/test-results/cv-verification/front-clearance/`.

## Eight-row contour trace from the pinch

The trace can move eight analysis rows in either vertical direction from the
pinch. A contour traversal ends after at most one circuit in each direction.
The regression covers openings after long horizontal walks and acceptance at
the eighth row with rejection at the ninth. The projection fit uses the same
row limit.

On the saved frame-160 mask, A4 now qualifies through a delayed left opening
in the darkest cumulative band. The earlier saved frame-171 mask stays
Released at the G4 fingertip, and the frame-66 chord still has three contacts.
Targeted Chrome replay on the same clip confirmed the A4 onset moved from
frame 163 back to frame 159. The G4 hover at frame 171 stayed Released, but
the F4 hover at frame 169 returned through a delayed right-side opening.
The frame-66 chord still produced A4, B4 and C5. The targeted replay report is
in `/tmp/makeshift-eight-row.crK9nC/chrome-replay.json`.

Native Vision CTest passed 11/11 and Emscripten CTest passed 5/5. Node and
Chrome worker parity each passed all 30 frames and 23,347,200 compared plane
samples. The backend and frontend WASM SHA-256 is
`e7ae06bb1eb7c5d7dfc8d2f508a1745b2e30b8e46731cdc31e3e8fafd9a2f7c0`.
The three-clip replay produced 82/166 errors (49.40%), with 56 extra and 26
missed transitions. Four of 78 matched frame-to-AudioWorklet samples reached
50 ms. All four came from the second one-octave clip. Reports are under
`frontend/test-results/cv-verification/row-steps/`.

### Restored the 40.96% checkpoint

The detector source and tracked WASM were restored to `a3f0b56`. The frontend
bundle was copied from the restored artifacts and verified at SHA-256
`96db3e1f251117b0f0a39135a2d255da2a7bca391cd5ae28c26de2fccb012257`.
The local-forward, clearance and eight-row reports above describe the earlier
experiments. The eight-row source and bundle diff is saved at
`build/pinch-row-steps-before-reset/experiment.patch`.

After restoring the checkpoint, native Vision CTest passed 11/11 and
Emscripten CTest passed 5/5. Node and Chrome worker parity each passed 30
frames using the restored bundle.

## Calibrated width cap for shadow calculations

Shadow rules use a width capped at 75% of a white key in the calibrated
image at the shaft row. The detector still reports the measured fingertip
and uses the detected mask and distal arc. The synthetic pinch regression
checks that a wide reported fingertip keeps its original width while the
smaller search excludes a distant connected forward tail.

Native Vision CTest passed 11/11 and Emscripten CTest passed 5/5. Node and
Chrome worker parity each passed 30 frames. The backend and frontend WASM
SHA-256 is `f60b624aff27ddded8588ab6311a551de48aa90ef299f36f3913de991e094aca`.
The four-clip recorded replay produced 86/206 transition errors (41.75%), with
44 extra and 42 missed. All 88 matched frame-to-AudioWorklet samples stayed
below 50 ms. Reports are under `frontend/test-results/cv-verification/final-ver-1/`.

## Pinch-only backend cleanup

Production contact detection now calls the pinch detector directly. The shared
distal finger geometry moved into `ContactGeometry.cpp`. The routing suite still
covers Pressed, Released and Unknown outcomes, keyboard eligibility and the
calibrated shadow-width cap.

Native Vision CTest passed 11/11 and Emscripten CTest passed 5/5. The rebuilt
WASM passed Node and Chrome worker parity across 30 frames and 23,347,200
compared plane samples. The pre-cleanup WASM also passed against the same
rebuilt native oracle. The frontend copy matches the rebuilt WASM SHA-256
`4afdd499cf1947181f44b8d8ed3d4fc88c91ddb1456684e1ce63ebaaa1059991`.

## REPLAY-03 test flake fix (PR #342, 2026-12-08)

`songsDialogFind.test.tsx` ("does not render a recording twice when rankings
change between pages", REPLAY-03) failed once in PR #342 CI with
`Unable to find an element with the text: Ranked c`. The test fired the stubbed
IntersectionObserver callback as soon as the first page rendered, but the
dialog creates its observer in an effect that can run later; the shared
callback variable could still hold an earlier test's observer. The test now
resets the callback before each test and waits for the current observer.
Locally the file passed 15 consecutive runs, and the full Vitest suite passed
1023 tests under Node 24.21.0.

## Safari 16.6 manual observation (5.1.1, reported 2026-12-09)

The tester used https://make-shift-chi.vercel.app in Safari
16.6 (18615.3.12.11.2). Non-recording checklist items were reported working.
The count-in was audible, but its gray screen stayed visible and recording
could not begin. Stop exited the screen and the app remained usable. The
tester reported no console output. See the [manual report](manual/2026-12-09_5.1.1-safari.md).

This is a failed recording workflow on Safari 16.6, below the documented
Safari 17+ target. Supported-browser impact and root cause remain unconfirmed;
track the observation under #319 pending triage. Safari hardware is now
available to the reporting tester, superseding the historical lack-of-access
notes above, but Safari 17+ coverage remains pending. Fresh-profile status,
app About version and deployed commit were not supplied. No source fix,
independent Safari reproduction or complete 5.1.1 pass is claimed.

Follow-up 2026-12-09: Jadden Picardal reported that the recording count-in
works on up-to-date Safari 27.0.1 (macOS 27.0.1). The stuck count-in screen
appears limited to unsupported Safari 16.6, so no defect is filed. The full
5.1.1 checklist on current Safari remains unrecorded.

## Tutorial front lighting (issue #279)

Local verification on 2026-12-09 in `enhancement/279-light-warning-tutorial`:

- Set up now shows “Check your lighting” after positioning the paper and before
  scanning, with `frontend/public/tutorial-lighting.png` and the requested message.
- Lint, TypeScript, all 53 Vitest files (1,058 tests), all 42 token contrast
  checks, and the production build passed.
- A focused production browser check using installed Chrome passed at 320x700
  and 1440x900: the lighting image decoded at its original width, the exact
  message appeared, the card stayed within the viewport, and Next reached Scan
  the keyboard. Screenshots were inspected locally; this was not a hardware test.
- The Selenium accessibility suite reported 24 passing page/viewport checks.
  The full UI navigation run and remaining browser suites were not completed.
  Deployment and keyboard-layout checks could not launch bundled Chromium;
  Playwright's installer rejects this host (`mac13-arm64`). Installed Chrome
  was used for the focused lighting check above. New Actions evidence is pending.
