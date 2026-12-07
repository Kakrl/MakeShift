# Sheet, accuracy and software latency verification (#320)

Run `cd frontend && npm run test:cv-verification`. Inputs and examples live in
[`tests/frontend/fixtures/cv-verification`](../tests/frontend/fixtures/cv-verification/README.md).
Recorded images and labeled clips are now supplied. See
[CV measurements](cv_measurements.md) for the latest one-, two- and
three-octave attempts, averages and linked outputs. Empty directories produce
a pending result; examples do not count as executed tests.
GitHub issue, branch and PR operations are managed by the user for this work.

## Sheet discovery (1.1.1)

`cases.json` gives expected accept/reject labels and paper octave count. Each
image uses a new production worker and explicit reference request. Retained
geometry from an earlier image cannot establish acceptance. Accepted results
require captured reference, ready reference/homography and four finite centers
in their returned ID order. Production marker detection requires exactly one of
IDs 0–3; IDs are not independently exposed as raw detections by the worker.

In unmirrored image coordinates, x goes right and y down; 0,1,2,3 is clockwise
(top left, top right, bottom right, bottom left at the upright pose). The
assertion requires strictly positive cross products (>1e-6 px²) at every turn
and at least 400 px² area, matching the native detector's area floor. It rejects
crossings, duplicates, collinearity and reversed winding without sorting points.
Report unexpected accepts/rejects per image. This is detection and basic
geometry coverage, without precise overlay pixel alignment.

## Accuracy (2.1.1)

The compact key dictionary converts to the existing version 2 scorer. Existing
v2 labels remain accepted. Ordered paused replay processes every decoded frame
through the production worker and current target-contact matcher. Per-key,
per-edge one-to-one matching maximizes matches then minimizes frame error;
the tolerance is one frame outside the label uncertainty interval. At 30 FPS,
one frame is 33.33 ms. State this tolerance alongside every score.

The operational combined error rate is `(FP + FN) / labeled transitions`,
counting both presses and releases in the denominator. This is explicit rather
than an implied per-frame or true-negative denominator. A wrong pitch
contributes an extra edge and a missed expected edge; rates may exceed 100%.
The target is strictly below 3%. Aggregate counts across clips before division.
Silence-only clips have a null rate and separate negative-only pass/fail; they
cannot establish the percentage target. The runner exits unsuccessfully for
any failing accuracy clip or failing sheet case, preserving individual failures
even if pooled accuracy is under 3%.

Unmatched expected/predicted edges expose wrong pitches and duplicate triggers;
the report does not infer a causal subtype from proximity alone. It lists
missed releases and keys still held in the final observed frame. End-of-clip
cleanup is never scored as a detector release. Use held-out representative
footage before making an accuracy claim. Browser seeking must be verified
against the intended encoded frames; ordered replay is not live throughput.

## Latency (software only)

Every latency run initializes the real sampled-piano graph and automatically
collects render timing. No diagnostics environment flag or timing toggle is
required. The verification observer activates bounded timing in the same
production AudioWorklet; ordinary playback does not emit timing messages.
The recorded clip plays at normal speed. `requestVideoFrameCallback` offers the
latest decoded frame; busy workers skip frames rather than queueing a backlog.
Report nominal FPS, processed frames and skipped source frames. No camera
or physical-output capture is required or implemented by this suite.

Two different measurements are retained:

- **Source detection offset:** `(detected frame - labeled edge frame) * 1000 / fps`,
  independently for press and release, including negative offsets. For timing,
  one-to-one matching uses a one-second tolerance to expose slower results;
  accuracy retains its one-frame tolerance. Matches, tolerance and misses are
  reported so timing distributions cannot conceal unmatched events.
- **Frame-to-AudioWorklet:** callback entry on the detected onset frame, before
  drawing/readback, to the first nonzero contribution of that press in the
  renderer. It includes transfer, Vision, test event bridge, production
  BrowserAudio dispatch, worklet queue and rendering. The bridge uses production
  target-contact matching and release-before-onset ordering but bypasses Home's
  LiveSession/readiness/count-in, velocity estimation, React and MIDI. Velocity
  is fixed at 0.45. This is an integration measurement under recorded input,
  not a measurement of the full live Home path.

The endpoint uses the AudioWorklet's absolute render frame plus the first
nonzero sample offset of each individual voice. Prepared sample-bank offset,
remaining leading silence and attack are included. Unity volume (UI 50%) is
fixed for reproducibility; saved mute is ignored. Old stolen-voice tails do not
count as new-note output. This is a per-voice contribution before compressor,
not audible onset after mixing/device buffering; release tails do not delay
the source-frame release measurement. No per-sample messages or allocations
are introduced. At most ten onset receipts are sent per render block.

Session/press IDs from BrowserAudio plus source-frame/key IDs join trials to
receipts, including chords and repeated pitches. Stale/duplicate receipts are
ignored. Reset/invalidation, backgrounding, stale worker results (500 ms),
reference/homography loss or failed transport abort the run. Automatic reference
refresh is allowed while reference and homography remain ready. There is one
frame in flight and at most 64 pending onset receipts. A one-second final drain reports
missing receipts explicitly; it never substitutes acknowledgment arrival time.
Keep clips below 100,000 frames. Reference revisions may change during a run;
timing continues through refresh using the existing session/press identities.

Map audio frames to `performance.now()` using an `AudioContext.currentTime`
read bracketed by performance-clock reads. Report the bracket, sample rate,
render-block duration and end-anchor drift. The reported uncertainty is at
least one render quantum plus half the larger bracket; clocks must agree at
the endpoints within twice this allowance. Negative mapped intervals larger
than uncertainty fail the run; smaller signed values remain visible. This is
a browser-clock approximation, not a calibrated physical clock. End-anchor
agreement is a drift sanity check rather than proof of every intermediate
mapping. Acknowledgment receipt time is diagnostic only.

Matched onset populations report count, nearest-rank p50/p95/max and fraction
at or above 50 ms. The first detected onset is labeled startup; later onsets
are warm. Graph initialization duration is separate. Missing receipts or an
invalid clock mapping make the software measurement incomplete and the runner
fail. Software timing reports do not assert a 50 ms product pass. Inventory
2.3.1 and existing physical requirements are unchanged; no physical tests are
part of this implementation.

Reports include browser, OS/CPU, sample rate, video dimensions/rate, revision,
dirty-worktree status and execution timestamp. Source recording camera,
lighting, hand/session and codec details should accompany collected footage;
the browser cannot recover the original camera configuration from a video.
Normal-speed decoded replay does not establish live camera scheduling behavior.

## Implementation and checks

Fixtures, harnesses and regression tests stay in `tests/frontend/`. The two
browser entry pages import browser-safe test helpers directly; Turbopack's root
is the repository so those imports can be bundled. Helpers do not enter Home.
The pre-existing `frontend/src/cv/videoEvaluation.ts` remains the v2 scorer.

`npm run test:cv-verification:smoke` uses the built native fixture oracle and a
running production server (`MAKE_SHIFT_URL`) to generate synthetic PNG/WebM
inputs in a temporary directory. It exercises fresh valid/blank/valid captures,
compact accuracy replay and normal-speed production-worker/AudioWorklet timing.
Its expected labels verify software plumbing, not representative camera accuracy.
It requires installed Chrome by default (`CV_BROWSER_CHANNEL` overrides it).
Ordinary Vitest discovery includes `cvVerification.test.ts`; the browser runners
are explicitly invoked locally and are not added to CI.
