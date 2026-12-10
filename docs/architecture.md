# MakeShift Browser Architecture

Direction established by [#85](https://github.com/Kakrl/MakeShift/issues/85).
This document specifies the target. The status table distinguishes existing
code from planned work; execution evidence belongs in the
[verification inventory](../tests/verification_test_inventory.md).

## Product and runtime boundaries

MakeShift turns a printed keyboard and webcam into a virtual piano. Accurate
intentional presses, releases and pitch, and low-latency sound take priority
over visual effects. Scope includes calibration, one to three octaves, starting
note selection, velocity-sensitive playback, feedback, and MIDI recording/export.

Vercel serves the application and assets. Camera capture, live CV, note detection,
synthesis, and MIDI generation execute on the user's device. A monorepo deployment
does not combine browser and server processes or give a server access to a
visitor's speakers. Future server APIs stay outside the per-note path. Live
playing requires no video upload, per-note HTTP request, or WebRTC connection.

```mermaid
flowchart TD
    V[Vercel: application and assets] --> U[Browser: camera and session]
    U --> W[CV worker: hands, sheet, calibrated contact detection]
    W --> E[Shared musical events]
    E --> A[AudioWorklet: synthesis and device output]
    E --> M[MIDI recording and export]
    E --> F[Visual key feedback]
```

## Current implementation versus target

| Area | Existing implementation | Planned delivery |
| :--- | :--- | :--- |
| UI/camera | Next.js/React camera, Home keyboard scan and keyboard settings UI | Validated session lifecycle (#24, #87) |
| CV | Home and replay: native Vision WASM module worker, manual empty reference, chromatic pressed-key snapshots | Physical contact accuracy and latency verification (#34/#39/#30), velocity estimation; bounded worker transport implemented |
| Calibration | Home Scan keyboard captures the live Vision reference; a complete live marker scan readies the sheet. The separate setup page and saved version 2 record were removed in #312 | Physical setup verification |
| Native audio | C++ PortAudio, nanobind, SPSC queue; ten 100 ms decaying sine hits at 44.1 kHz | Remains a native reference |
| Browser audio | JavaScript AudioWorklet, ten stereo sampled voices, 19 preloaded Salamander recordings, +6 dB bass balance, press/session identities, velocity and Audio check page ([details](browser_audio.md)); native engine preserved | Shared event adapter (#86) implemented; ADSR (#27) implemented with user-reported listening pass; live readiness/wiring (#24, #28) |
| MIDI | Instance-owned note-list recorder with pause/resume and on-demand midi-writer-js export (#108, #115); recording playback transport API (#130), with pause/seek/rate control independent of React ([contract](note_events.md#recording-playback-timeline-130)) | Complete lifecycle verification (#88), export verification (#107), persistence, playback UI (#131/#132), and real-browser playback timing verification |
| Browser audio | JavaScript AudioWorklet, ten stereo sampled voices, 19 preloaded Salamander recordings, +6 dB bass balance, press/session identities, velocity and Audio check page ([details](browser_audio.md)); native engine preserved | Shared event adapter (#86) implemented; ADSR (#27) implemented with user-reported listening pass; readiness gate (#24) implemented; one-octave shared-event consumers (#28) implemented ([scope](piano_integration.md)); intentional-contact and physical verification pending |
| MIDI | Instance-owned note-list recorder with pause/resume and on-demand midi-writer-js export (#108, #115); recorder/mocked export unit tests pass locally, browser verification pending | Local recordings library (#124) implemented with reload/rename/delete/download checks; complete lifecycle verification (#88), export verification (#107), full restart persistence and playback verification |
| Verification | Native audio/queue, MIDI, contrast, RCA suites; Python placeholder | Browser audio, labeled CV, physical latency and deployment tests (#39, #30, #89) |

See [known defects](../tests/README.md#known-defects). Native tests do not establish
browser correctness. This change does not remove the native engine or claim its
hit API supports note-off.

## Execution ownership and frame handling

| Context | Responsibility |
| :--- | :--- |
| Main thread/session controller | User activation, camera lifecycle, worker coordination, sheet scan/configuration revisions, UI |
| CV worker | Expensive inference, marker tracking, geometry, contact state and musical events |
| AudioWorklet | Fixed voice pool, envelope state, mixing; no network or blocking work |
| MIDI consumer | Recording timeline and file generation; cannot delay audio dispatch |
| Vercel | Application, worker/worklet modules, models and WASM assets; independently justified APIs (`/api/health` checks the Supabase recordings database, #116; see [deployment](deployment.md)) |

Schedule newly available frames and bound pending work. Prefer recent frames to
a backlog, count dropped frames, and evaluate missed brief presses. Document
frame transfer/copy costs and ownership; dispose of transferred resources.
Reuse detectors. Stop media tracks and close workers/models when sessions end.
Home setup uses the live Vision worker only; no still-image calibration is kept (#312).

The offline replay inspector can opt into same-frame native shadow diagnostic
planes, transferred alongside its compact result. It draws classification and
heatmap panels and saves user-selected frames through a browser-picked local
directory. Live camera and software-latency requests do not request those planes.
The inspector retains only the current frame and current diagnostic panels.

Use ordinary worker messaging and bounded application queues. The #86 shared
session contract interrupts and releases all notes on sequence gaps or overflow;
the worker frame scheduler still needs its own bounded producer policy (#37).
Audio delivery must not await a React render or MIDI serialization. Direct
message ports may be used where appropriate; shared memory requires profiling
evidence and documented deployment constraints.

## Native vision implementation

The [finger/shadow pipeline](cv_pipeline.md) provides the C++ core shared by the
browser Vision worker and a desktop live video and shadow-class viewer. It
uses uniform RGB finger segmentation and luma-drop scoring on all keys, with
per-frame subtraction and measurement restricted to press patches plus 20 analysis
pixels of context. Reference ink selects the print-edge cleanup region. Full-paper
finger checks run on refresh attempts. [Processing regions and cleanup](cv_pipeline.md#processing-regions-and-classified-mask-cleanup)

The pinch onset rule selects the nearest
touching outline per side and brightness band within ten analysis rows, then
traces up to ten steps. A forward-band veto and delayed-opening projection
govern acceptance. Fixed spatial press anchors retain
accepted presses while an eligible current tip remains within a quarter white-key
width; matched tips bypass shadow checks. Reference invalidation clears anchors.
Frame-local candidate IDs do not supply anatomical identity or browser musical
press identities, and keyboard eligibility is not chromatic pitch mapping.
The [WASM export](cv_wasm.md) now compiles the same core and has synthetic
native/WASM parity checks in Node and a browser module worker. Sharing one core
is the reason for WASM. The home page now hosts it in a module worker.
No physical accuracy/latency claim is established by the native checks.

Native Vision now accepts RGBA camera frames plus octaves and owns resizing,
marker scanning, explicit first reference capture and guarded 10-second refresh.
Checks reject active presses, presses observed in the preceding three seconds,
or detected tips anywhere within the accepted or newly scanned full paper
footprint, including printed margins;
blocked checks preserve old reference/geometry, success replaces both together.
This is native behavior, not browser integration or physical empty-scene proof.
The [JavaScript contract](../backend/cv_wasm_interface.md) now returns compact
fingertip/press/geometry snapshots with an optional diagnostic getter. Chromatic
lookup now lives in a separate native `ChromaticLookup.cpp` and Vision returns
sorted unique `pressedKeys` semitone offsets from fixed press anchors. Frontend
application integration uses these snapshots. The frontend owns starting MIDI pitch, session/event identities, worker scheduling
and audio dispatch.

## Calibration, geometry and contact

#312 removed the saved versioned calibration result. A live marker scan on Home
readies the sheet: `LiveSession.observeSheet` checks the camera signature,
marker-corner geometry and a usable layout on each Vision frame. Camera,
sheet or configuration changes need a new scan; a boolean cannot establish
continued validity. See [sheet setup](calibration.md).

Separate canonical keyboard geometry from camera-space projection. Cache stable
inputs, invalidate or reproject when inputs change, and make detection/drawing
use the same geometry revision. Map key IDs to configured MIDI pitches in browser
TypeScript; a backend spatial hash is not required.

Issue #36 implements a shared white-key layout for 1–3 octaves with C-root
starting pitches, actual-size starter/extension PDFs, declared paper coverage
and explicit override. Physical layout changes invalidate the sheet scan and release
notes synchronously. Geometry reflects assembled marker spacing and preserves
23.5 mm key pitch. #288 moves pitch selection to Home and retains the scanned
geometry. The producer latches each onset's pitch until release and rejects
frames captured before a pitch change.
See [sheet/layout semantics](piano_sheet.md). Black-key geometry, collision
priority, and chromatic pitch mapping use the existing browser event path;
automated and physical verification remain pending (see
[the black-key plan](black_keys_plan.md)).

In live play (#278, #322), the overlay draws full key outlines and the
diagonal-hatched white and black contact rectangles. The browser requires
Vision's confirmed anchor and a pressed fingertip within its 5.875 mm match
radius in the same printed target. The note releases if the matching tip
leaves that target. The overlay colors the visible key and marks the accepted
tip separately.

Polygon overlap alone does not prove contact. #34 defines the calibrated model,
finger/press identity, hover/press/hold/release transitions, velocity estimation,
occlusion and same-key multi-finger behavior. Relative hand-landmark depth is not
automatically a calibrated distance from the paper. #29 tunes confidence and
hysteresis against both accuracy and delay rather than assuming 25 ms debounce.

The home coordinator now uses [VisionCameraPipeline](../frontend/src/cv/visionCameraPipeline.ts).
A main-thread canvas reads unmirrored RGBA only when the worker is ready and no
frame is pending; its buffer is transferred to the module worker. New camera
frames are sampled after completion, with no queued backlog. Vision owns marker
scanning, reference/geometry, contact retention and chromatic lookup. The
Scan keyboard button requests capture on the next submitted frame. Since #312
this is the only setup capture, and nothing is saved between page loads.
Replay uses the same worker protocol with explicit reference-frame sidecars.
The legacy browser contact pipeline was removed. MediaPipe Hand Landmarker
returns as an optional source of velocity input (#346).

Frames carry the main observation timestamp and captured musical session ID.
Replies older than 500 ms, worker errors and camera/source changes fail closed;
reset epochs reject pending old results. Reference revisions clear the producer's
old key snapshot without restarting a valid empty-playing session. Main-thread
pitch conversion is `startingMidi + chromaticOffset`. After the shadow detector
confirms a press, the camera client matches it to a fingertip from the optional
MediaPipe worker and uses recent motion already available. The two workers share
the captured frame, with at most one request outstanding per worker. A late,
missing or ambiguous landmark estimate leaves the contact-frame Vision estimate
in place. When neither is usable, note-on uses a quiet 0.42 fallback.
Audio dispatch precedes React drawing,
MIDI and accepted-pitch feedback. Paper and keyboard octave counts must match
because Vision currently accepts only one octave parameter.

## Event and clock contract

The implemented [shared event contract](note_events.md) (#86) defines versioned
note-on, note-off and terminal release-all, MIDI pitch, normalized velocity,
monotonic observation time, ordered sequence, session identity and press identity.
`NoteSession` validates message data, dispatches audio before deferred observers,
and retires sessions on loss, invalid input or overload. Its BrowserAudio adapter
propagates audio interruption to all consumers. Coordinates remain CV inputs.
The configured white-key integration shares accepted events with MIDI and feedback after audio;
readiness is delivered by #24. Contact detection (#34/#29), worker delivery (#37)
and physical verification (#30/#39) remain pending. See [integration scope](piano_integration.md).

Vision worker replies invoke the chromatic event producer before React
updates its drawing snapshot. Musical transitions therefore do not depend on
a React commit; synchronous audio still precedes deferred MIDI and feedback.
Live contact evaluation runs inside the Vision worker; camera canvas readback
and event delivery remain on the main thread.

Specify ordering, malformed/duplicate events, repeated pitches and same-key
multi-finger policy. Match releases to presses; a late release for a stolen
voice must not stop its replacement. Reject old-session events and avoid mixing
old sheet geometry with a new geometry revision.

Name timestamp units and origins. Separate observation/event time from processing
and delivery time. Frame timestamps do not automatically measure physical contact
or sensor exposure. Explicitly convert worker/main clock origins and map them
to AudioContext time and MIDI recording time. Re-establish audio-clock mapping
after suspension/resume. Specify late-event handling without an unnecessary fixed
look-ahead delay. Test clock offsets, delayed messages, resets and pause/resume.

## Audio decision

The browser audio range is A0–C8 (MIDI 21–108) for accepted live and
recording-playback events. Audio check exercises this range without camera
input. The ten-voice pool and 1–3 octave printed layout have independent
limits. See [range verification](browser_audio.md#standard-piano-range-262).

Use JavaScript sample playback in an AudioWorklet. Issue #210 replaces the
procedural modal default with 19 locally hosted stereo Salamander recordings
and the user-selected +6 dB bass curve after RMS normalization. Decode/copy
happens before readiness; notes and render blocks never fetch or decode.
The bank is reused on resume/recovery and released on close. Procedural
`Synth` and legacy ADSR remain offline references. See
[playback, licensing, memory and limits](browser_audio.md#sampled-production-piano-and-register-balance-210).
Qualitative prototype listening is accepted at +6 dB; actual live-CV worklet
deadline stress, device distortion checks and physical latency remain pending.
Ten simple sine voices do
not alone justify WebAssembly complexity. Reconsider a port for measured
improvements or reusable complex C++ DSP; separate synthesis from PortAudio and
nanobind if selected. WebAssembly cannot remove camera or device buffering.

Request `latencyHint: "interactive"`, treating it as a hint rather than a
guarantee. Initialize/resume audio through user interaction. Use the actual
sample rate, up to ten preallocated voices, bounded finite output, velocity,
deterministic stealing, and smooth attack/release. #27 defines ADSR transitions;
envelopes alone do not provide realistic piano timbre. Avoid blocking calls,
network, per-buffer logging and avoidable allocations in rendering.
Offline samples and actual audible output require separate verification.

## Session and recording lifecycle

#24 gates detected-note playback on a valid live sheet scan, usable tracking and
ready audio. Define startup, playing, interruption, stopped and error states.
Stopping the live session, invalidation and unusable tracking release notes; recovery must not replay
old queued input. New sessions have new identities. #89 verifies denial/loss of
camera, backgrounding, navigation, audio suspension and restart. Errors provide
a recovery action.

#88 consumes the same musical lifecycle with explicit start/pause/resume/stop
policies, held-note handling and paused-time treatment. Stop closes recorded
notes and prevents later writes. Recordings have independent state and export
a MIDI file. Audio cannot await file generation.

## Tooling and delivery

| Area | Existing tools / planned additions |
| :--- | :--- |
| Application | Next.js, React, TypeScript, npm lockfile |
| CV | Home/replay: native Vision/OpenCV WASM module worker |
| Audio | Native PortAudio reference; browser count-in and AudioWorklet synthesis implemented (#35), ADSR implemented (#27), user-reported listening pass |
| MIDI | midi-writer-js; complete UI integration planned |
| Native reference | C++23, CMake, PortAudio, nanobind, Python 3.12 |
| Quality | Vitest, ESLint, TypeScript, contrast audit, build; GoogleTest/CTest, Ruff, mypy, clang-format for relevant areas |
| Browser/system | Selenium/fake-camera fixtures planned; real camera/audio checks still required |
| Performance | [Opt-in bounded stage/resource diagnostics](performance.md) (#38); physical harness (#30) planned |
| Delivery | GitHub Actions exists; Vercel runtime verification tracked by #89 |

Versions belong in manifests/lockfiles. Keep JS/WASM/model assets compatible and
avoid CDN `latest`. Verify production asset loading. Emscripten is pinned for native Vision WASM builds; frontend builds copy the verified tracked bundle.

Use [AGENTS.md checks](../AGENTS.md#checks-to-run) and
[test commands/layout](../tests/README.md#running-the-tests). Frontend tests,
helpers and fixtures go in `tests/frontend/`, runner configuration in
`frontend/`. A workflow's existence does not prove tests ran; `frontend-ci.yml`
runs Vitest (D3, #152), but each row needs its own Actions evidence. Hardware checks explicitly skip when unavailable.
Critical manual tests use the manual report template.

## Accuracy and latency verification

The [RVTM addendum](rvtm_browser_addendum.md) preserves requirement IDs and maps
the new architecture to tests. Under 50 ms physical-press-to-audible-output and
under 3% combined detection errors are targets, not achieved results.

Frames at 30 fps are about 33.3 ms apart; at 60 fps about 16.7 ms apart. Prefer
60 fps where supported, but measure delivered rate and image quality. Capture,
inference, confirmation, scheduling and device buffering all consume the budget.
Resolution, smoothing and frame-rate changes need joint accuracy/latency evidence.
Neither AudioWorklet nor WebAssembly guarantees compliance.

#38 measures stages and diagnostic overhead. #30 captures physical press reference
and output audio on a shared/calibrated timeline, validates onset analysis and
reports uncertainty. Software timestamps and a manual stopwatch cannot establish
sub-50 ms physical latency. Report sample count, p50/p95, maximum, proportion over
50 ms, browser, camera settings, hardware and output device. Separate startup
from warm playback and wired/built-in baseline from Bluetooth.

#39 defines event matching and the combined-error denominator before tuning.
Do not silently substitute another metric. Report wrong pitches, duplicate
triggers, missed releases, stuck notes and chord failures. Use labeled footage
across lighting, angles, hand sizes, speeds and occlusion, separating tuning
and held-out data. Define pass/fail rules in the verification plan and report
unmet requirements or unsupported configurations.

## Implementation boundaries

These links identify work ownership, not completion.

| Issues | Responsibility |
| :--- | :--- |
| [#85](https://github.com/Kakrl/MakeShift/issues/85) | Documentation direction |
| [#86](https://github.com/Kakrl/MakeShift/issues/86) | Event/session/clock contract |
| [#87](https://github.com/Kakrl/MakeShift/issues/87), [#8](https://github.com/Kakrl/MakeShift/issues/8) | Validated calibration; calibration feedback |
| [#36](https://github.com/Kakrl/MakeShift/issues/36), [#25](https://github.com/Kakrl/MakeShift/issues/25), [#76](https://github.com/Kakrl/MakeShift/issues/76) | Layout; pitch mapping; geometry cache |
| [#37](https://github.com/Kakrl/MakeShift/issues/37) | Worker/frame scheduling and resource lifecycle |
| [#34](https://github.com/Kakrl/MakeShift/issues/34), [#29](https://github.com/Kakrl/MakeShift/issues/29) | Contact state/velocity; jitter suppression |
| [#35](https://github.com/Kakrl/MakeShift/issues/35), [#27](https://github.com/Kakrl/MakeShift/issues/27) | Synthesizer; envelopes |
| [#24](https://github.com/Kakrl/MakeShift/issues/24) | Readiness and interruption policy |
| [#88](https://github.com/Kakrl/MakeShift/issues/88), [#65](https://github.com/Kakrl/MakeShift/issues/65) | MIDI lifecycle/export; type compatibility |
| [#28](https://github.com/Kakrl/MakeShift/issues/28) | Connect delivered subsystems and verify playing |
| [#39](https://github.com/Kakrl/MakeShift/issues/39), [#38](https://github.com/Kakrl/MakeShift/issues/38), [#30](https://github.com/Kakrl/MakeShift/issues/30) | Accuracy suite; stage/resource profiling; physical latency |
| [#89](https://github.com/Kakrl/MakeShift/issues/89) | Deployed compatibility/recovery and CI |

Contract fixtures allow independent consumer development. #28 does not absorb
each subsystem's implementation. Benchmark delivery does not mean the product
meets its benchmark. Cloud storage, remote collaboration, native-engine removal,
and a WebAssembly migration are outside this documentation change.

## Platform references

- [MediaPipe web hand tracking](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/web_js): synchronous inference, VIDEO mode and worker guidance.
- [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet): browser audio processing thread.
- [Vercel Python runtime](https://vercel.com/docs/functions/runtimes/python): server runtime remains distinct from the browser.

Shared opt-in instrumentation lives in `frontend/src/diagnostics/`, consumed by
CV, audio and events without importing instrumentation from the CV subsystem.
Developer visibility switches live in `frontend/src/debugFlags.ts`.
Outside production, `?dev=1` on the home page shows tracking debug, skips the
welcome screen and lets the tutorial skip its scan and sound waits. Playing
still needs a Vision reference with accepted marker geometry and fresh worker
results. The Calibration tab was removed in #312.

## Pedal controls (#176)

Implemented live binary piano pedals in the playing controls: PedalControls owns
binding capture/help; events/pedals.ts composes UI/toggle and held-key sources;
BrowserAudio sends versioned session controls directly to the existing worklet.
The ten-voice synth owns physical hold/capture/damping and strike timbre. MIDI
continues to receive ordinary physical note events, without pedal export/replay.
See [contract and lifecycle](browser_audio.md#live-binary-pedals-176),
[follow-up](pedal_recording_followup.md) and [manual functionality and remaining system verification](../tests/manual/2026-10-23_PD-03.md).
Carl Xu reported a manual functional pass for all pedals and programmable
bindings on 2026-10-23. Detailed device compatibility, live-CV profiling and
physical under-50 ms compliance remain unverified.

## Ordered recorded pedals (#222)

The MIDI owner records separately versioned effective pedal state and physical
note-edge ordering. Browser replay sends controls directly through the bounded
audio port; export and shared storage remain outside audio dispatch. Legacy
notes remain playable. [The control contract](pedal_recording_followup.md) defines
validation, multi-channel MIDI press identities, ten-voice stealing and deliberate
retirement of released tails across pause/seek. Local and shared snapshots carry
controls; deploy the optional-jsonb migration before the API. Automated evidence
is scoped in the inventory; hardware listening and live database checks remain
separate verification work.
