# Manual Test Report — Browser audio and readiness, #306

## Summary

| Field | Value |
| :--- | :--- |
| Test cases | 5.3.1, SEC-02 and the browser audio, runtime, playback and recovery cases from [#306](https://github.com/Kakrl/MakeShift/issues/306) |
| Requirements | 1.2, 1.3, 2.1–2.4, 3.2, 4.1, 5.3, SEC-1 |
| Level | Browser integration, system and process |
| Tester | Carl Xu (verification owner) |
| Date run | 2026-12-03 |
| Commit / branch tested | `c444c7a170240866d125a5ef3cee5cc34d936288`, `test/306-browser-audio-verification`, with the test-only changes in this branch |
| Overall result | Carl Xu's verification assignment is complete within the [approved #306 scope](#306-completion-scope). SEC-02 backup acceptance belongs to Jadden Picardal. |
| Linked issues | [#306](https://github.com/Kakrl/MakeShift/issues/306), [demo rerun #317](https://github.com/Kakrl/MakeShift/issues/317), [MIDI #319](https://github.com/Kakrl/MakeShift/issues/319), [Vision #320](https://github.com/Kakrl/MakeShift/issues/320) |

## Objective

Verify cold browser readiness and sampled-piano signal delivery on the
production build, and reconcile those results with representative live
playing and recorded playback.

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
  a fresh browser profile without saved calibration.

## Test Data

The browser uses a soft A4 for first output and the existing “Canon in C” mock
recording for an uninterrupted phrase with overlapping notes. The sampled
Audio check suite exercises all 88 standard pitches and the existing chord,
register and recovery scenarios. The browser volume suite also runs 129
sampled chord cases through the production output helper.

Codex ran the browser automation and public-address search. The browser
checks use Playwright and read production Web Audio output through an analyser.

## Steps and Results

| # | Action | Expected result | Actual result | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Open Home cold five times, observe Vision readiness, and measure Audio check in a separate cold context each time | Home load below 3000 ms each time. Vision and first digital output have independent timestamps. | Five Home loads below 417 ms. All five Vision initializations and audio starts produced timestamps. | PASS, local profile | [Runner](../frontend/coldReadiness.browser.mjs), measurements below |
| 2 | Start Canon playback in Songs. Set the slider to maximum, mute, and restore it while playback continues. | At 100%, mute, and 100%, the Worklet volume parameter tracks the production gain of 2 → 0 → 2. The output after compression mutes and returns. | Rerun on 2026-12-04 observed 2 → 0 → 2 and graph peaks of 0.01919 → 0 → 0.03857. The peaks come from different points in the phrase. | PASS, digital | [Volume runner](../frontend/volume.browser.mjs), [review retest](#pr-326-review-retest) |
| 3 | Run production audio and browser recovery checks. | Sampled notes, tuning, holds, silence and fresh output after recovery meet the graph assertions. | 88-pitch checks at 44.1, 48 and 96 kHz, offline note controls, Stop, suspension recovery and navigation cleanup passed. | PASS, digital | [Audio check runner](../frontend/browserAudio.browser.mjs) |
| 4 | Run browser count-in and component checks. | Sustain and sostenuto retained output becomes silent during the input gate and fresh play works afterward. Clicks retain independent timing. | Both pedal scenarios gave exactly zero piano graph output during the gate, with four reference helper clicks and no piano invalidations. The metronome runner passed stand-alone Home clicks with camera denied, simulated busy-thread click spacing, pause, resume and cleanup. Home recording integration passed in Vitest with simulated Vision and audio transport. | PASS, digital | [Gate runner](../frontend/countInGate.browser.mjs), [metronome runner](../frontend/metronome.browser.mjs), [Home tests](../frontend/recordingControls.test.tsx) |

### PR #326 review retest

On 2026-12-04, the PR was tested with `main` at `69b7e49`. Chromium
151.0.7922.34 verified the revised 0–100% volume scale, with unity at 50%.
The runner obtains the endpoints and maximum gain from the production
module. The earlier 2026-12-03 result of 4 → 0 → 4 came from the former
0–200% scale and remains historical evidence.

Lint, TypeScript, 971 Vitest cases, contrast and the production build passed
on the updated branch. Deployment, keyboard layout and sampled audio smoke
checks passed in Chromium. All five cold Home loads were below the 3 s
target, ranging from 389.0 to 419.4 ms on the same emulated broadband
profile. The synthetic Vision browser test passed in Chrome 158.0.8127.108
with the native fixture exporter and the current rectangular contact targets.

## #306 completion scope

This record reflects the revised scope for Carl Xu's #306 assignment.
Product requirements and other owners' work are tracked by their existing
test IDs and issues. See the [RVTM scope](../../docs/rvtm_browser_addendum.md#306-completion-scope).

Carl Xu approved the revised scope and confirmed the SEC-02 address and
monitoring role on 2026-12-04. All Carl-owned checks in this scope have
execution evidence below.

| Assigned area | Result and evidence |
| :--- | :--- |
| Volume, synthesis and audible output | Verified digital synthesis and slider routing, with live acoustic output and a measured relative slider response. The historical renderer was sine. The current renderer is the sampled piano. [Browser checks](#steps-and-results), [physical follow-up](2026-12-04_306-live-audio-followup.md) |
| Representative physical note delivery | Verified white-key pitches and a C-sharp acoustic match, visible chord and release gestures, and paired notes in the exported MIDI. The digital path exercises the feedback and layout mappings. [Pilot](2026-12-03_306-pilot-capture.md), [follow-up](2026-12-04_306-live-audio-followup.md), [browser source](../frontend/visionLive.browser.mjs) |
| Runtime diagnostics and playback | Current and historical software timing reconciled. Real microphone audio and the advancing preview playhead show recorded playback. [Timing](#runtime-timing), [preview evidence](2026-12-04_306-live-audio-followup.md#steps-and-results) |
| Cold startup and readiness | Five Home loads passed the 3 s target on the documented production loopback profile. Worker/model and first digital audio readiness were recorded separately. [Measurements](#measurements) |
| Listening evidence | The existing reports document audition of the sampled bank and the full-range sweep. The physical follow-up records live volume, pedals, chords, retained sound and audible preview. [Physical follow-up](2026-12-04_306-live-audio-followup.md), [register balance](2026-10-19_210-register-balance.md), [range listening](2026-11-08_SP-03.md) |
| Initial live count-in and tab-return recovery | Confirmed four audible initial clicks, representative piano gating, a fresh post-count-in attack and fresh sound after tab return. [Physical follow-up](2026-12-04_306-live-audio-followup.md) |
| SEC-02 official-address process | Initial public search executed. Carl Xu confirmed the official host and accepted monitoring ownership. Jadden Picardal's backup acceptance is pending. [Search log](#sec-02-initial-search) |

Team user acceptance is separate from the individual verification assignment.
Neither milestone report was found in the repository.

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
assertions. These profiles describe software processing and do not measure
real-time audio deadlines or device dropouts.

## Evidence

- The [live follow-up](2026-12-04_306-live-audio-followup.md) adds initial
  count-in gating, acoustic volume, pedal export, audible preview playback
  and fresh-note recovery evidence.
- The [physical pilot](2026-12-03_306-pilot-capture.md) adds same-take
  MIDI and representative acoustic pitch observations. The [labeled timeline and coverage](2026-12-03_306-pilot-capture.md#inferred-timeline)
  describe which checks the existing clip can support.
- Use the [testing guide](../README.md#browser-audio-and-readiness-verification-306)
  for rerun commands and the [inventory](../verification_test_inventory.md) for
  case-specific scope. The baseline revision passed the frontend unit and
  browser smoke steps in [Actions job 143196490065](https://github.com/Kakrl/MakeShift/actions/runs/46803764629/job/143196490065).
  The PR run also passed those steps in [Actions job 144513343062](https://github.com/Kakrl/MakeShift/actions/runs/47179186178/job/144513343062).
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
user-reported URLs were supplied. On 2026-12-04 Carl Xu confirmed
`make-shift-chi.vercel.app` as the official address and accepted the primary
monitoring role. Jadden Picardal's backup acceptance remains pending.
The 2026-12-04 origin audit of the documented user-facing surfaces found
`https://make-shift-chi.vercel.app` as the only MakeShift deployment origin.

## Deviations and Observations

- The historical sine results use `Synth` in `synth.js`. Production browser
  output uses `PianoProcessor` and `SampledPiano`. Main-thread DSP profiles,
  synthetic worker timings and graph output cannot establish device deadlines,
  physical latency, dropout rates or audibility.
- The VISION-BROWSER-01 retest used a local native fixture exporter built
  with the official OpenCV 4.12 SDK. The separate layout and deployment
  smoke tests passed with the fake camera. See the current
  [TIP-03 contact-target procedure](../../docs/cv_video_tests.md#compare-contact-targets).
- No first-milestone or end-of-semester user-acceptance report was found
  in the tested repository for the required four diverse participants.

## Defects Raised

None identified in the recorded runs.

## Sign-off

| Role | Name | Date |
| :--- | :--- | :--- |
| Verification owner | Carl Xu | 2026-12-03 |
| Physical validation and review | Pending | — |
