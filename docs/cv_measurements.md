# CV measurements

## Latest first-outline pinch measurements (2026-12-09)

The two one-octave clips had **48 extra or missed transitions over 112 labeled
transitions (42.86%)**, above the under-3% target. The earlier regional build
recorded 86/112 (76.79%) on the same footage and labels, verified by input hashes.
The builds also differ in mask cleanup.

| Clip | Extra / missed / labeled transitions | Error rate | Matched software latency p50 / p95 / max | Processed / skipped frames |
| :--- | :--- | :--- | :--- | :--- |
| one_octave_1 | 19 / 9 / 66 | 42.42% | 38.32 / 55.34 / 68.39 ms (31 notes) | 266 / 247 |
| one_octave_2 | 11 / 9 / 46 | 43.48% | 41.07 / 44.29 / 62.23 ms (21 notes) | 173 / 165 |
| two_octave_1 | Reference capture failed at frame 26 | — | — | — |
| two_octave_1, frame-15 retry with hand visible | 6 / 14 / 54 | 37.04% | 40.41 / 43.51 / 43.51 ms (22 notes) | 212 / 191 |

Accuracy matches press and release edges within one frame (33.33 ms at 30 fps).
The latency run measures the frame callback to a matched voice's first nonzero
AudioWorklet sample. Three of 52 matched notes reached 50 ms. Both clocks were
valid, and every render receipt arrived. Physical press-to-sound latency remains
unmeasured. At the user's request, the two-octave retry used frame 15 as a
reference with a hand visible. The temporary test copy kept the press and
release labels and used the same video and WASM. All 22 matched notes in this
retry were below 50 ms. The standard capture calls for an empty keyboard.

[Run details](../tests/README.md#first-outline-pinch-accuracy-and-software-latency-2026-12-09) ·
[Local report summary](../frontend/test-results/cv-verification/2026-12-09-first-pinch/measurement-summary.json)

## Earlier rebuilt one-octave measurements (2026-12-09)

The regional Vision build completed accuracy and software-latency runs on the two
new one-octave recordings. **Accuracy failed:** 86 extra/missed transitions out of
112 labeled transitions (76.79%). These are new footage and labels, so older
results below are not a controlled before/after optimization comparison.

| Clip | Extra / missed / labeled transitions | Error rate | Matched-note software latency median / p95 | Vision processing median / p95 / max |
| :--- | :--- | ---: | :--- | :--- |
| one_octave_1 | 43 / 11 / 66 | 81.82% | 36.42 / 41.13 ms (32 notes) | 27.80 / 29.80 / 78.40 ms (265 frames) |
| one_octave_2 | 24 / 8 / 46 | 69.57% | 35.60 / 40.09 ms (20 notes) | 28.20 / 30.70 / 84.30 ms (180 frames) |

Vision processing brackets `model.processFrame`, including RGBA input copy and
native resize/preprocessing of 1620×1080 input; canvas readback, messaging,
diagnostic copies and audio are excluded. The latency columns measure
frame-available callback to the matched voice's first nonzero AudioWorklet
contribution. Both timing runs had valid clocks and no missing receipts; physical
camera/device/speaker latency remains unverified. Accuracy uses one-frame edge
tolerance; timing uses the harness's wider 30-frame matching window. Timed frame
sampling skipped 249 / 159 source frames, respectively. None of the 52 matched
software-latency samples reached 50 ms, but that does not establish a product pass.

[Execution details, hardware and limitations](../tests/README.md#rebuilt-one-octave-accuracy-and-latency-2026-12-09).
Local accuracy outputs: [clip 1](../frontend/test-results/cv-verification/2026-12-09-regional-accuracy/accuracy-one_octave_1.json),
[clip 2](../frontend/test-results/cv-verification/2026-12-09-regional-accuracy/accuracy-one_ocatve_2.json).
Latency outputs: [clip 1](../frontend/test-results/cv-verification/2026-12-09-regional-latency/latency-one_octave_1.json),
[clip 2](../frontend/test-results/cv-verification/2026-12-09-regional-latency/latency-one_ocatve_2.json),
[Vision-only summary](../frontend/test-results/cv-verification/2026-12-09-regional-latency/vision-timing-summary.json).

## Historical measurements (2026-12-06)

Updated 2026-12-06 local (runs timestamped 2026-12-07 UTC) from a fresh
production-build rerun of the one-, two- and
three-octave recorded clips. **Average frame-to-AudioWorklet latency:
40.25 ms** across 100 rendered onsets. **Combined accuracy
error rate: 71.05%** (162/228 labeled transitions) across completed accuracy runs.
Three-octave attempts are recorded below, including failures; unavailable
measurements are excluded from averages and never counted as passes.

## Summary by octave count

| Octaves | Accuracy FP / FN / labeled transitions | Combined error rate | Latency onsets | Mean / median / p95 / max latency (ms) |
| :--- | :--- | ---: | ---: | :--- |
| 1 | 41 / 33 / 100 | 74.00% | 48 | 41.60 / 41.67 / 44.13 / 44.76 |
| 2 | 28 / 38 / 88 | 75.00% | 37 | 38.61 / 38.71 / 41.47 / 43.20 |
| 3 | 11 / 11 / 40 | 55.00% | 15 | 39.96 / 40.43 / 41.66 / 41.66 |
| All completed runs | 80 / 82 / 228 | 71.05% | 100 | 40.25 / 40.51 / 43.88 / 44.76 |

Combined error is `(false positives + false negatives) / labeled press and
release transitions`, pooled by transition count. A wrong pitch can contribute
both an extra and a missed edge; this metric can exceed 100%. The target is
strictly below 3%. Latency averages pool raw rendered-note trials by sample
count, including extra/unmatched detections; they do not average clip medians.
Pooled medians use the standard sample median; p95 uses nearest rank.

## Accuracy by clip

| Clip | Octaves | Labeled transitions | False positives | False negatives | Combined error | Result |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| one_octave_1.mov | 1 | 54 | 26 | 16 | 77.78% | Fail (<3% target) |
| one_octave_2.mov | 1 | 46 | 15 | 17 | 69.57% | Fail (<3% target) |
| two_octaves_1.mov | 2 | 42 | 19 | 19 | 90.48% | Fail (<3% target) |
| two_octaves_2.mov | 2 | 46 | 9 | 19 | 60.87% | Fail (<3% target) |
| three_octaves_1.mov | 3 | 40 | 11 | 11 | 55.00% | Fail (<3% target); reference frame 5 |
| three_octaves_2.mov | 3 | — | — | — | — | Initial reference capture failed |

Accuracy uses ordered, paused-frame Vision replay, target contact regions,
reference frame 0 for one/two octaves and frame 5 for three octaves and one-frame matching tolerance (33.33 ms at nominal 30 FPS).
Source frame alignment, actual CFR, labels and held-out status have not been
independently verified. These observations alone do not establish a causal
model or detector defect.

## Latency by clip

| Clip | Octaves | All rendered onsets | Mean | Median | p95 | Maximum | Samples ≥50 ms |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| one_octave_1.mov | 1 | 30 | 41.43 ms | 41.28 ms | 44.13 ms | 44.14 ms | 0/30 |
| one_octave_2.mov | 1 | 18 | 41.89 ms | 42.22 ms | 44.76 ms | 44.76 ms | 0/18 |
| two_octaves_1.mov | 2 | 21 | 38.18 ms | 38.10 ms | 41.45 ms | 41.47 ms | 0/21 |
| two_octaves_2.mov | 2 | 16 | 39.18 ms | 39.12 ms | 43.20 ms | 43.20 ms | 0/16 |
| three_octaves_1.mov | 3 | 15 | 39.96 ms | 40.43 ms | 41.66 ms | 41.66 ms | 0/15 |
| three_octaves_2.mov | 3 | — | — | — | — | — | Reference capture failed |

Timing starts at `requestVideoFrameCallback` entry before canvas readback and
ends at the voice's first nonzero contribution after sample offset and attack,
at unity volume, before the output compressor. It includes Vision processing,
production contact matching, BrowserAudio dispatch and worklet rendering via
a test bridge. It excludes camera capture, video decoding, Home readiness,
count-in, velocity estimation, React/MIDI, output buffering and speaker output.
These are software measurements; physical press-to-sound compliance remains
unverified. The reports' overall latency `passed` fields are null.

The harness's original matched-onset summaries are retained separately from
the all-rendered-onset averages above:

| Clip | Matched notes | Reported p50 / p95 / max (ms) | First onset (ms) | Warm matched notes / p50 (ms) | Initialization (ms) | Processed / skipped frames | Clock uncertainty / drift (ms) |
| :--- | ---: | :--- | ---: | :--- | ---: | :--- | :--- |
| one_octave_1.mov | 24 | 40.92 / 43.26 / 44.08 | 40.39 | 23 / 41.07 | 1376.2 | 198 / 179 | 2.90 / 2.20 |
| one_octave_2.mov | 14 | 42.13 / 44.76 / 44.76 | 42.73 | 13 / 42.13 | 857.3 | 143 / 130 | 2.90 / 1.91 |
| two_octaves_1.mov | 13 | 38.10 / 41.47 / 41.47 | 37.44 | 12 / 38.10 | 1039.6 | 222 / 203 | 2.90 / 1.65 |
| two_octaves_2.mov | 16 | 38.89 / 43.20 / 43.20 | 40.16 | 15 / 38.89 | 853.8 | 204 / 180 | 2.90 / 3.14 |

| three_octaves_1.mov | 14 | 40.41 / 41.66 / 41.66 | 40.41 | 13 / 40.43 | 819.4 | 192 / 180 | 2.90 / 3.17 |

All five completed latency reports have valid clock mappings, no missing
render acknowledgments and complete measurements. Unmatched detected presses
were 6, 4, 8, 0 and 1 respectively.

Startup means the first detected onset with an already loaded graph, rather
than graph initialization. Missing receipts, clock validity and unmatched
detections remain in the linked reports; measured notes do not prove complete
contact detection. Failed reference attempts supply no timing distribution.

Automatic reference refresh is now allowed during latency measurement while
reference and homography remain ready. Both three-octave fixtures use the
user-selected reference frame 5. `three_octaves_1` completed accuracy and
latency after that change; `three_octaves_2` still failed initial reference
capture in both suites. The prior refresh-abort attempt is superseded.

### three_octaves_2 reference-frame scan

Fresh production-worker captures rejected all candidate frames 1–33 with
`markers-missing-or-invalid`. The [frames 1–20 scan](../frontend/test-results/cv-measurements-three-octaves-2-frame-scan/scan.json)
and [frames 20–33 scan](../frontend/test-results/cv-measurements-three-octaves-2-frames20-33/scan.json)
retain each result. Frames were extracted using browser seeks at nominal
30 FPS and checked independently; these candidate scans are not manually
validated calibration pass/fail labels. No accepted reference was found.

## Result files

Each row links the original `frontend/test-results/` output. This directory is
ignored and may be absent in another checkout. Failed attempts link logs because the runner produces no result JSON when
reference capture or retention fails.

| Clip | Octaves | Accuracy output | Latency output |
| :--- | ---: | :--- | :--- |
| one_octave_1 | 1 | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/accuracy-one_octave_1/accuracy-one_octave_1.json) | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/latency-one_octave_1/latency-one_octave_1.json) |
| one_ocatve_2 | 1 | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/accuracy-one_ocatve_2/accuracy-one_ocatve_2.json) | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/latency-one_ocatve_2/latency-one_ocatve_2.json) |
| two_octaves_1 | 2 | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/accuracy-two_octaves_1/accuracy-two_octaves_1.json) | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/latency-two_octaves_1/latency-two_octaves_1.json) |
| two_octaves_2 | 2 | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/accuracy-two_octaves_2/accuracy-two_octaves_2.json) | [test-results](../frontend/test-results/cv-measurements-2026-12-06-rerun/latency-two_octaves_2/latency-two_octaves_2.json) |
| three_octaves_1 | 3 | [test-results](../frontend/test-results/cv-measurements-three-octaves-refresh-allowed/accuracy-three_octaves_1/accuracy-three_octaves_1.json) | [test-results](../frontend/test-results/cv-measurements-three-octaves-refresh-allowed/latency-three_octaves_1/latency-three_octaves_1.json) |
| three_octaves_2 | 3 | [test-results](../frontend/test-results/cv-measurements-three-octaves-refresh-allowed/accuracy-three_octaves_2.log) | [test-results](../frontend/test-results/cv-measurements-three-octaves-refresh-allowed/latency-three_octaves_2.log) |

The local [execution index](../frontend/test-results/cv-measurements-2026-12-06-rerun/run-index.json)
records the original attempts, exit codes and output paths. A separate
[three-octave retry index](../frontend/test-results/cv-measurements-three-octaves-refresh-allowed/run-index.json)
records both suites for both clips with refresh allowed. The
`one_ocatve_2` spelling in filenames is retained from the existing fixture.

## Conditions and reproduction

- Tested revision: `d1d991fa311325c9b4c5d4fecf5fa00c7e591a50` on
  `tests/320-cv-verification-tests`. Reports record their own dirty-worktree
  state and UTC timestamps. All eight completed reports record a clean working
  tree. The latest three-octave retries record a dirty working tree containing
  documentation edits, both user-selected frame-5 references and the harness
  change allowing automatic refresh. The one-/two-octave results predate that
  harness change and remain separately identified in their output links.
- Browser: 158.0.8127.108; hardware/OS: `darwin 22.6.0 arm64 Apple M2`.
- Recorded input: nominal 30 FPS. All completed latency runs used 1620×1080
  frames and 44,100 Hz audio. Original capture camera, lighting and audio device
  details are unspecified; the recordings do not measure physical output.
- Production build: `cd frontend && npm run build` passed. Server:
  `npm start -- --hostname 127.0.0.1 -p 3107`.
- Each clip/suite ran independently through the existing runner. A temporary
  `CV_VERIFICATION_DIR` linked exactly one original accuracy label file and its
  videos directory; its empty latency-label directory triggered automatic
  reuse of accuracy inputs. Four-octave fixtures were excluded as unsupported.

From `frontend/`, with that fixture directory prepared:

```sh
MAKE_SHIFT_URL=http://127.0.0.1:3107 CV_BROWSER_CHANNEL=chrome \
CV_VERIFICATION_DIR=/path/to/one-clip-fixtures \
CV_RESULT_DIR=/path/to/distinct-results \
npm run test:cv-verification -- --suite accuracy --require-fixtures
# Repeat with --suite latency, then the next clip.
```

Accuracy exit code 1 can mean a completed run failed the error-rate target;
check its JSON. A reference-capture error means no measurement was completed.
The latency harness now permits reference-revision changes, while retaining
reference/homography readiness checks. Key annotations and labeled ranges were
retained; both three-octave reference frames were selected by the user.
Lint, TypeScript, all 995 Vitest cases, 42 contrast checks and the production
build passed. The restricted build first failed to fetch Google Fonts; its
network-enabled rerun passed. See the
[measurement contract](cv_verification.md) and [fixtures](../tests/frontend/fixtures/cv-verification/README.md).
No new CI execution or physical latency result is claimed.
