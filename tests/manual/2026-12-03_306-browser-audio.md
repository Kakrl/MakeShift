# Manual Test Report — Browser audio and readiness, #306

## Summary

| Field | Value |
| :--- | :--- |
| Test cases | 5.3.1, SEC-02 and the browser audio, latency, dynamics and recovery cases from [#306](https://github.com/Kakrl/MakeShift/issues/306) |
| Requirements | 1.2, 1.3, 2.1–2.4, 3.2, 4.1, 5.3, SEC-1 |
| Level | Browser integration, system and process |
| Tester | Codex, local automated verification and public-address search |
| Date run | 2026-12-03 |
| Commit / branch tested | `c444c7a170240866d125a5ef3cee5cc34d936288`, `test/306-browser-audio-verification`, with the test-only changes in this branch |
| Overall result | PASS for local cold load and digital audio checks listed below. BLOCKED for the physical and team-owned steps. |
| Linked issues | [#306](https://github.com/Kakrl/MakeShift/issues/306), [demo rerun #317](https://github.com/Kakrl/MakeShift/issues/317), [MIDI #319](https://github.com/Kakrl/MakeShift/issues/319), [Vision #320](https://github.com/Kakrl/MakeShift/issues/320) |

## Objective

Verify cold browser readiness and sampled-piano signal delivery on the current
production build. Record the remaining measurements needed to evaluate the
physical playing requirements.

## Environment

| Item | Value |
| :--- | :--- |
| OS and browser | Windows build 10.0.26200, headless Playwright Chromium 151.0.7922.34 and Chrome 158.0.8127.89 for the synthetic Vision fixture |
| Hardware | Intel Core i9-14900K, approximately 64 GiB RAM |
| Camera, lighting and paper | Fresh Home navigation for worker readiness. Fake camera for deployment and layout checks. Physical setup unavailable for this run. |
| Audio output | Web Audio graph probes and rendered PCM, 48 kHz for the live browser checks. Physical device and loopback unavailable for this run. |
| Build | Next.js 16.2.3 production build, Node 22.20.0, local loopback origin, diagnostics off for cold readiness |
| Network | Chromium CDP profile at 10 Mbps down, 2 Mbps up and 40 ms request latency. Fresh context per navigation, HTTP cache disabled and service workers blocked. No CPU throttling. |

## Preconditions

- Build the app and start the local production server. Run the cold test on
  a fresh browser profile without saved calibration. Keep physical tests pending
  until a printed sheet, camera, output device and synchronized capture are ready.
- For physical runs, fix camera position, lighting and output settings before
  collecting trials. Keep the same software build and layout for each comparison.

## Test Data

The browser uses a soft A4 for first output and the existing “Canon in C” mock
recording for an uninterrupted phrase with overlapping notes. The sampled
Audio check suite exercises all 88 standard pitches and the existing chord,
register and recovery scenarios. The browser volume suite also runs 129
sampled chord cases through the production output helper.

## Steps and Results

| # | Action | Expected result | Actual result | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Open Home cold five times, observe Vision readiness, and measure Audio check in a separate cold context each time | Home load below 3000 ms each time. Vision and first digital output have independent timestamps. | Five Home loads below 417 ms. All five Vision initializations and audio starts produced timestamps. | PASS, local profile | [Runner](../frontend/coldReadiness.browser.mjs), measurements below |
| 2 | Start Canon playback in Songs. Set the slider to 200, then mute and restore it while playback continues. | Worklet expression moves 4 → 0 → 4. Output after gain and compression mutes and returns. | Observed 4 → 0 → 4 and graph peaks 0.000202 → 0 → 0.040754. The peaks are observations at different points in the phrase. | PASS, digital | [Volume runner](../frontend/volume.browser.mjs) |
| 3 | Run production audio and browser recovery checks. | Sampled notes, tuning, holds, silence and fresh output after recovery meet the graph assertions. | 88-pitch checks at 44.1, 48 and 96 kHz, offline note controls, Stop, suspension recovery and navigation cleanup passed. | PASS, digital | [Audio check runner](../frontend/browserAudio.browser.mjs) |
| 4 | Run browser count-in and component checks. | Sustain and sostenuto retained output becomes silent during the input gate and fresh play works afterward. Clicks retain independent timing. | Both pedal scenarios gave exactly zero piano graph output during the gate, with four reference helper clicks and no piano invalidations. The metronome runner passed stand-alone Home clicks with camera denied, simulated busy-thread click spacing, pause, resume and cleanup. Home recording integration passed in Vitest with simulated Vision and audio transport. | PASS, digital | [Gate runner](../frontend/countInGate.browser.mjs), [metronome runner](../frontend/metronome.browser.mjs), [Home tests](../frontend/recordingControls.test.tsx) |
| 5 | Check physical pitch, note release and feedback on the printed sheet and compare MIDI from the same take. | White and black keys and chords agree with same-take notes, durations and feedback. | Chrome synthetic Vision fixture passed calibration, note-on (MIDI 53), hold, release, recovery and replay. Physical recording and same-take MIDI comparison are pending. | PARTIAL | [Vision browser runner](../frontend/visionLive.browser.mjs), [TIP-03 procedure](../../docs/cv_video_tests.md#compare-key-tip-squares-with-full-keys), [MIDI follow-up](https://github.com/Kakrl/MakeShift/issues/319) |
| 6 | Capture physical press and sound on a calibrated timeline. | Report physical latency, uncertainty and the fraction at or above 50 ms. | No synchronized capture or per-trial data. | BLOCKED | [Browser RVTM](../../docs/rvtm_browser_addendum.md#measurement-rules) |
| 7 | Measure physical dynamics and listen through the production register, volume, pedal and replay cases. | Ten consecutive fast–slow differences above 5 dB and individual listening outcomes, with device details. | Fixed-pitch physical trials and structured listening pending. | BLOCKED | [Dynamics](2026-10-14_209-velocity.md), [range](2026-11-08_SP-03.md), [volume](2026-11-02_VOL-04.md), [pedals](2026-10-23_PD-03.md), [replay](2026-11-02_PR-05.md) |
| 8 | Run the current Home count-in and recovery steps with live camera, pedals and real sound. | Continuous audible clicks, gated piano/pedals, fresh post-count input and recovery without stale notes. | Physical count-in, lifecycle and MIDI import steps pending. | BLOCKED | [Meter](2026-10-27_METER-04.md), [count-in](2026-10-27_CI-04.md), [audio recovery](2026-10-29_REC-04.md) |
| 9 | Run the initial public lookalike search and confirm monitoring ownership. | Record avenues checked, findings, and agreement from the named owner and backup. | Search conducted. Hosting owner and backup agreement remain pending. | PARTIAL | SEC-02 below |

## Measurements

The initial load endpoint is the Home navigation start to Navigation Timing
`loadEventEnd`. First Contentful Paint and the browser-observed Vision
worker/model ready state use the same page clock. Vision ready means worker
initialization completed. The app still needs real camera input and calibration
before it can play on Home.

Audio readiness runs separately on local `/audio?dev=1`. The runner waits for
the key picker as a mount signal and clicks **Turn on sound**, then **Soft A4**
after the ready status. First output means the first animation-frame observation
with an absolute sample above 0.00005 after the production compressor.
The signal measurements include browser polling and the automated gestures.

| Trial | Home load (ms) | Home FCP (ms) | Vision ready (ms) | Enable click to audio ready (ms) | Note click to observed signal (ms) | Audio navigation to observed signal (ms) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 396.8 | 428 | 1316.4 | 1880.8 | 19.7 | 2404.0 |
| 2 | 413.0 | 252 | 1333.8 | 1853.1 | 14.2 | 2370.3 |
| 3 | 396.8 | 220 | 1307.7 | 1854.5 | 13.3 | 2385.0 |
| 4 | 416.6 | 248 | 1348.8 | 1861.4 | 18.4 | 2442.6 |
| 5 | 395.1 | 216 | 1324.2 | 1848.8 | 14.3 | 2365.7 |

Home elapsed median was 396.8 ms and maximum was 416.6 ms. Zero of five
trials reached 3000 ms. The local server was already running. This profile
excludes real network routing, TLS setup and deployed server cold starts.

### Runtime timing

The diagnostics-enabled production build used a fake 1920×1080 camera
at 20 FPS and no calibrated contact. Three Audio check chord cycles
alternated with Home Vision processing. Each Audio check context closed
on navigation to Home. At report export the worker and audio owner were
gone and the shared camera still had one track.

| Software boundary | Samples | p50 (ms) | p95 (ms) | Max (ms) |
| :--- | ---: | ---: | ---: | ---: |
| Submitted Vision frame interval | 185 | 49.0 | 62.2 | 73.0 |
| Browser video presentation interval | 156 | 49.8 | 66.7 | 72.3 |
| Browser presentation to diagnostics callback | 159 | 2.9 | 10.2 | 26.0 |
| Vision worker `processFrame` | 186 | 7.4 | 8.4 | 23.7 |

Transfer, standalone inference, marker detection and event delivery recorded
no samples in this workload. Four paired rAF probe runs had p95 intervals of
16.9, 16.7, 16.8 and 16.7 ms with diagnostics off/on/on/off, respectively.
Only the worker processing metric covers actual Vision compute.

The sampled-piano smoke test also measured two ten-voice chords on the
browser main thread at 48 kHz. Each of 300 measured batches per chord
averaged 64 synchronous 128-frame blocks. The per-block p99 of those batch
means was 0.0266 and 0.0250 ms. The legacy PT-02 profile covered procedural
sine and modal renderers. Songs replay and pedal gate passed digital graph
assertions, while concurrent live CV, device dropouts and worklet callback
deadlines still need dedicated measurement.

### Physical latency and dynamics capture

Use a high-speed contact reference plus a microphone or calibrated audio
loopback sharing its timebase. A two-channel interface can record contact and
output signals together. If using separate clocks, record alignment markers
and report synchronization error, onset threshold and sample/frame
resolution. Keep startup and warm trials separate and report Bluetooth in a
separate group if tested. Record build, camera height and angle, resolution,
FPS, lighting, output and instrument placement. For each trial retain layout,
expected notes, observed notes and releases, onset times, delay and onset
uncertainty. Report sample count, p50, p95, maximum and count/fraction with
delay at or above 50 ms. Retain missed events alongside matched latency
samples. Attach the feedback capture and same-take MIDI for Harry to compare.

For dynamics, keep a fixed pitch, app/system gain and microphone placement.
Use the same attack window and noise floor for slow, normal and fast
presses. Record the camera-derived MIDI velocity when available, all three
levels and the fast-minus-slow difference per trial. A trial qualifies when
the difference is strictly greater than 5 dB. Report whether ten consecutive
trials qualified, along with any aborted or invalid trials and their causes.

## Evidence

- The [live follow-up](2026-12-04_306-live-audio-followup.md) adds initial
  count-in gating, acoustic volume, pedal export, audible preview playback
  and fresh-note recovery evidence.
- The [physical pilot](2026-12-03_306-pilot-capture.md) adds same-take
  MIDI and representative acoustic pitch observations. Its timing and
  device verification remain partial. The [labeled timeline and coverage](2026-12-03_306-pilot-capture.md#inferred-timeline)
  describe which checks the existing clip can support.
- Use the [testing guide](../README.md#browser-audio-and-readiness-verification-306)
  for rerun commands and the [inventory](../verification_test_inventory.md) for
  case-specific scope. The baseline revision passed the frontend unit and
  browser smoke steps in [Actions job 143196490065](https://github.com/Kakrl/MakeShift/actions/runs/46803764629/job/143196490065).
  The cold-readiness, volume and focused count-in runners are local checks.

### SEC-02 initial search

On 2026-12-03, searched “MakeShift piano” with the repo/host name, “MakeShift
paper piano”, “MakeShift webcam piano”, and indexed Vercel results for
`make-shift-chi`, `makeshift-chi` and `make-shift`. Reviewed the public
[GitHub fork listings](https://github.com/Kakrl/MakeShift/forks) and checked the
documented alias and exact spelling variants.

| Address | Observation |
| :--- | :--- |
| `make-shift-chi.vercel.app` | 200, title “MakeShift”, working address documented in the repo |
| `makeshift-chi.vercel.app` | 404 |
| `make-shift.vercel.app` | 200, title “Make Shift”, public response did not mention piano or webcam |
| `make-shift-seven.vercel.app` | 200, title “MakeShift”, linked as the homepage of the [jaddenki fork](https://github.com/jaddenki/MakeShift) |

The queries and listed public addresses surfaced no evidence of
impersonation. The fork deployment is a known alternate address. Search
indexing limits discovery of previews and unlisted deployments. No
user-reported URLs were supplied. Carl Xu's hosting confirmation and agreement
from Carl Xu and Jadden Picardal for the monitoring roles remain pending.

## Deviations and Observations

- The historical sine results use `Synth` in `synth.js`. Production browser
  output uses `PianoProcessor` and `SampledPiano`. Main-thread DSP profiles,
  synthetic worker timings and graph output cannot establish device deadlines,
  physical latency, dropout rates or audibility.
- The VISION-BROWSER-01 retest used a local native fixture exporter built
  with the official OpenCV 4.12 SDK. The separate layout and deployment
  smoke tests passed with the fake camera.
- No first-milestone or end-of-semester user-acceptance report was found
  in the tested repository for the required four diverse participants.

## Defects Raised

None. The physical requirements and owner confirmations remain open under
#306. The older physical listening reports retain their original scope.

## Sign-off

| Role | Name | Date |
| :--- | :--- | :--- |
| Automated evidence | Codex | 2026-12-03 |
| Physical validation and review | Pending | — |
