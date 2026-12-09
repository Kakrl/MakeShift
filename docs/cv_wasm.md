# Vision WASM build and handoff

This build exports the current native `Vision` implementation, including chromatic
lookup in `ChromaticLookup.cpp` using the existing frontend key dimensions and
black-key priority. The home page now integrates this bundle through a module
worker; the standalone build and parity harness remain independent of Next.js.

## Build

From the repository root, with Git, CMake, Python 3, Node and a C++ toolchain
available:

```sh
bash backend/build_vision_wasm.sh
```

The first run downloads the pinned SDK and OpenCV into ignored
`build/vision-wasm-deps/`, then cross-compiles the dependencies and Vision.
Subsequent runs reuse them. Source revisions and versions live in
[`toolchain.env`](../backend/src/CV/wasm/toolchain.env): Emscripten 4.0.20 and
OpenCV 4.12.0. The script checks checkout revisions and does not change shell
startup files or install dependencies globally. Native Conan builds are separate.

OpenCV modules: core, imgproc, objdetect and required calib3d/features2d/flann.
Desktop camera/window modules, OpenCV.js bindings, SIMD and threads are excluded.
C++ exceptions are enabled. The first build is single-threaded; a normal Web
Worker can host it without shared-memory thread deployment requirements.

Tracked handoff directory: `backend/src/CV/wasm/dist/`. Keep these files together:

| File | Purpose |
| :--- | :--- |
| `makeshift-vision.mjs` | Public JavaScript loader and instance lifecycle/validation |
| `makeshift-vision-core.mjs` | Generated Emscripten loader, used internally |
| `makeshift-vision-core.wasm` | Compiled Vision/OpenCV code |
| `makeshift-vision.d.mts` | TypeScript declarations for the public module |
| `toolchain.env` | Compiler/source version pins |
| `build-info.json` | Source/artifact SHA-256 hashes and base Git revision |

Commit this generated bundle with its matching source changes so consumers can
use it without installing the compiler. Compiler/dependency caches and the
intermediate bundle stay under ignored `build/`; the script copies the final
bundle into the tracked handoff directory and records hashes. Serve the
WASM binary as `application/wasm` and modules as JavaScript. Pass `wasmURL` if
hosting the binary somewhere else. Rebuild after changing native source, flags
or compiler versions; publish the matching loader and WASM together.

## Use

```js
import loadVision from './makeshift-vision.mjs';

const api = await loadVision();
const model = api.createVision();
model.setReference(); // First frame should show empty piano and all four markers.

const result = model.processFrame({
  rgba, width, height, octaves: 1,
});
// result.pressedKeys: sorted unique semitone offsets from the leftmost C.
// MIDI pitch = configured startingMidi + key; dispatch changes through the session.
// result.fingertips: optional drawing data, current camera points and contact states.
// result.geometry: accepted homography, marker centers and white-key polygons.
// result.pressRanges: fixed anchors and projected matching-radius outlines.

model.reset();
model.destroy();
```

Load once per worker/runtime, then reuse the instance and input storage. Input
is tightly packed RGBA8 (`Uint8Array` or `Uint8ClampedArray`), dimensions 1..4096
per side, octaves 1..3. Nonzero-offset typed-array views are supported. Malformed
inputs throw JavaScript errors before native state changes. Processing failures
require reset. Destruction is idempotent; other calls after destruction throw.

Inputs are copied into a reusable native buffer; outputs are JavaScript-owned
snapshots. Input arrays may be reused after return. Large mask/measurement arrays
are omitted from ordinary results; `model.getDiagnostics()` returns copied
analysis-resolution planes, or null for unready/capture frames. These support
parity and a future browser shadow-class view. No raw WASM heap views escape.

All ordinary result points use original input camera pixels. Apply display
scaling/mirroring consistently in the frontend. Fingertip IDs remain frame-local;
white-key polygon array indices are **white-strip indices**, not chromatic/MIDI
key IDs. `pressedKeys` uses chromatic offsets 0..12*octaves (C=0, C#=1),
including the final C. It maps fixed press anchors, so retained movement does not
change pitch, and merges multiple anchors on one key. Capture/unready/released
frames have an empty key snapshot. Starting pitch, velocity and musical events
remain caller responsibilities. Calibration now uses an explicit Vision setup capture (see #297 below).
The full reference/retention semantics are in the
[interface contract](../backend/cv_wasm_interface.md).

## Verify

Use clang-format 17 for C++ formatting, matching the lint workflow. That workflow
checks all C++ files under `backend/src/`, including the WASM bindings. Rebuild
the handoff bundle after formatting CV sources so its source hashes stay current.

Build the native oracle through the existing native viewer build:

```sh
sh backend/run_shadow_camera.sh --help
ctest --test-dir build/vision --output-on-failure
ctest --test-dir build/vision-wasm --output-on-failure
node tests/cv/wasm_parity.mjs
node tests/cv/wasm_browser.mjs
```

Native/WASM CTest runs the same chromatic lookup, pipeline and controlled-clock
reference-policy suites. Lookup covers every key across 1–3 octaves, perspective,
black priority/dimensions, bounds, invalid inputs and sorted/deduplicated snapshots.
Reference tests check pitch retention across a key boundary and release. The
Node/browser runners generate temporary native RGBA fixtures and oracle snapshots. Both run the real public loader; the browser runs a module
worker served locally, without camera access or app integration. Browser testing
uses the frontend's existing Playwright dependency and Chrome by default;
`VISION_BROWSER_CHANNEL=chromium` selects an installed Playwright Chromium.
`VISION_NATIVE_ORACLE` overrides the native exporter path if needed.

Comparisons cover complete mask/valid planes (exact), raw/score planes (absolute
tolerance 0.001), press states and anchor positions, resize, homography, reference
capture/blocked checks/timing, reset/layout/dimension invalidation, 1–3 octaves,
independent instances, input validation and snapshot ownership. Drawing vertices
allow one camera pixel for cross-platform rounding; homography/marker values
allow absolute 0.001; other result numbers allow 0.000001. A fake monotonic clock
in the test runtime makes the 9999/10000 ms boundary reproducible without sleeps;
it is not part of the production frame input API.

Timing printed by the harness is test-condition processing time, not physical
press-to-sound latency. Fixture results are development/synthetic parity, not
held-out physical contact or empty-paper accuracy. Execution status belongs in
[the testing guide](../tests/README.md#vision-wasm-export).

## Frontend worker integration

`npm run dev` and `npm run build` in `frontend/` run
`scripts/prepare-vision.mjs`, verify artifact hashes and copy the tracked bundle
into ignored `public/vision/` files. No native compiler is needed for a frontend
build. Keep the checked-in `public/vision/vision.worker.mjs` alongside those
assets. This is a plain browser module worker so the generated Emscripten loader
and binary retain their relative URLs. It requires no shared memory headers.

`CVOverlayCoordinator` replaces the home hand/marker/contact overlays with
`VisionCameraPipeline`. A canvas reads raw camera RGBA on the main thread and
transfers the buffer, with at most one frame in flight. Vision copies the bytes
into reusable native memory and downsamples internally; full-frame readback and
copy costs remain to profile. Results carry main-clock observation times and
captured session IDs. Stale results, camera changes and reset epochs cannot
supply new notes to a replacement session. Failure releases notes and offers
Reload tracker. Teardown terminates the worker, freeing its runtime/model memory.

Clear the piano, show all four markers, then press Scan keyboard. A blocked
request preserves the old reference and normal detections. Accepted empty
reference refreshes preserve playing/recording while clearing any old held-key
snapshot. Normal playing still requires compatible saved calibration; the
existing local/preview `?dev=1` bypass remains available. Matching paper/playable
octaves are required; unsupported mixed settings show a recovery message.

`createChromaticKeyProducer` differences complete snapshots into note-on/off,
adds starting MIDI pitch and uses per-key onset velocity when available.
It reuses LiveSession,
NoteSession, AudioWorklet, MIDI recording, count-in and accepted-pitch feedback.
Calibration and video replay use the same Vision worker. The optional
MediaPipe worker contributes onset velocity to live camera sessions (#346).

After dispatching an RGBA frame to Vision, the camera client offers an image
of the same unmirrored canvas to MediaPipe Hand Landmarker. The pinned
`@mediapipe/tasks-vision` runtime is copied from npm during dev/build and served
from `/vision/mediapipe/` alongside the restored `/models/hand_landmarker.task`
asset. See [MediaPipe attribution](../frontend/public/models/NOTICE.md). The model is warmed when the camera starts. Each worker keeps one frame
in flight and drops work when busy. The hand worker only takes motion samples
while there is a live session.

The estimator matches hands by wrist position across timestamped frames
and uses each anatomical fingertip for key association. For velocity it
uses the last finger joint before the tip (DIP, or IP for the thumb) and
checks its motion against the fingertip. It measures displacement relative
to that finger's base along the palm normal, using MediaPipe's 3D landmarks
and converting palm-relative movement to camera-equivalent pixels using
the measured palm span in the native camera image. This reduces the influence
of hand tilt and isolated landmark jumps. If the 3D geometry is unreliable or shows no
descent, the worker's tracked image joints can supply velocity relative
to the wrist. At shadow confirmation
it searches up to 250 ms for the most recent raised position,
then divides net downward displacement by the time to the last meaningful
movement. The initial lift, high hold and a brief settled interval at the
bottom do not dilute the average. The estimate uses completed frames at most
90 ms old. A downstroke that ended more than 90 ms before confirmation
supplies no speed. Bitmap input is reduced to at most 720 pixels on its
longest edge. Pixel speed still uses the original capture dimensions.

Vision matches fingertips in sheet coordinates and reprojects the previous
sheet position through the current camera geometry to measure native pixels.
It averages motion over the same 250 ms history. Both estimators use camera
timestamps, so uneven frame intervals contribute according to their duration.
A usable MediaPipe downstroke sets the velocity directly. When the result is
missing, late, ambiguous or stationary, Vision supplies the contact-frame
estimate. If neither estimate is available, the note plays immediately at
velocity 0.42. Audio and MIDI share the latched onset value. Session, camera
and reference changes discard history.

The camera response maps 1, 5, 10.5, 20 and 32 pixels of motion per 25 ms to
velocities 0.20, 0.40, 0.57, 0.88 and 1.00. It interpolates between these
anchors and clamps at the ends. The average divides by at least 25 ms to
limit spikes from very short intervals. Camera distance and resolution
affect the pixel scale.
To tune across devices, collect repeated strikes with an independent
contact and speed reference and compare the volume spread for each speed.

Local and preview runs can compare the Vision-only estimate at
`/?dev=1&velocity=vision`. Test both modes with repeated soft, medium and fast taps and
chords on the same camera and lighting setup. Compare velocity spread at the
same intended speed, correct slow-to-fast ordering, fallback rate and
physical press-to-sound latency. Recorded and synthetic checks cover worker
loading, motion ordering and fallback. Physical comparison remains pending.

## Frontend cleanup (#297)

Calibration uses the production camera worker for an explicit empty-keyboard
capture and saves version 2 setup metadata without landmarks. Home owns a new
worker after navigation and still needs Scan keyboard. Offline replay sends
ordered frames through `visionReplay.ts` to the same worker and requires version
2 chromatic sidecars with an explicit referenceFrame. At the time of #297, the old MediaPipe,
OpenCV.js and TypeScript contact/shadow stack has been removed. See
[calibration](calibration.md) and [replay](cv_video_tests.md).
