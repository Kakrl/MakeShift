# Browser AudioWorklet Piano

The [CV verification runner](cv_verification.md) supplies a render observer to
`BrowserAudio`. It automatically enables per-voice first-nonzero-sample receipts
from the production processor for latency runs. Session/press identities and
absolute render frames are retained; numeric transport acknowledgments keep
their existing queue-accounting role. Ordinary playback does not emit render
receipts. Sample timing is before the output compressor and device buffering.

Issue [#35](https://github.com/Kakrl/MakeShift/issues/35). The native
[voice allocator](audio.md) and [hit queue](audio_events.md) remain unchanged.

The live default is the [sampled stereo piano with +6 dB bass balance](#sampled-production-piano-and-register-balance-210)
(#210), used by both live CV and recording playback. The procedural modal and
sine sections below document retained reference APIs, not the live default.

## Playback and ownership

The browser owner is in `frontend/src/app/audio/audioEngine.ts`. Call
`initialize()` from a user gesture and await it before delivering notes.
It requests an interactive AudioContext, resumes before awaiting module loading,
and loads `/audio/piano-worklet.js`. Both the worklet and its relative
`sampled-piano.js` and `synth.js` imports are static public assets, without a bundler worker transform.

Test sound in the home Sound menu opens `/audio`. Velocity, register and
[full-range checks](#standard-piano-range-262) need `/audio?dev=1`. Starting another test releases
the previous tones. Stop sound clears voices immediately. The page owns and
closes its context on navigation. The home-page Play handler awaits the
shared owner's initialization and displays failures with a retry.

Initialization is shared across simultaneous callers. Loading/resume failures
close resources and reject; a later gesture can retry. Processor failures
disconnect the failed node and permit recreation. Suspension invalidates active
presses, clears voices, and rejects notes until explicit initialization resumes
the context. Resume never replays notes from the previous session. The owner
can be closed even while its module is loading.

## Procedural reference DSP

Ten voice records are preallocated. For MIDI note n, frequency is
`440 * 2 ** ((n - 69) / 12)` Hz at the actual worklet sample rate.
The legacy comparison mode uses a sine wave with peak amplitude `0.095 * velocity ** 1.5`; velocity
must be finite and in (0, 1]. Invalid notes/velocities are rejected rather than
clamped. A threefold velocity gives 5.196-fold amplitude (about 14.31 dB). The curve is applied once at onset; estimator and MIDI values remain unchanged.
Ten full-velocity in-phase voices are bounded by 0.95 even at sustain 1; the final mix also clamps to
[-1, 1]. Frequencies at or above Nyquist are silent rather than aliased.

### ADSR contract (#27)

`new Synth(sampleRate, options)` accepts an optional construction-time envelope.
Explicit ADSR options or `{mode: "legacy"}` select the previous sine renderer.
The procedural Synth class uses the modal defaults below; there is no live parameter UI or
per-note configuration. Options are copied into sample counts at construction.

| Option | Unit | Default | Valid range |
| :--- | :--- | :--- | :--- |
| attack | seconds | 0.005 | finite 0–10 inclusive |
| decay | seconds | 0.08 | finite 0–10 inclusive |
| sustain | fraction of velocity-scaled peak | 0.7 | finite 0–1 inclusive |
| release | seconds | 0.04 | finite 0–10 inclusive |

Invalid parameters throw before rendering. Sample rates must be finite and in
8000–384000 Hz. A positive duration becomes `max(1, round(seconds * sampleRate))`
samples; zero skips that stage. Rounding error is at most half a sample, except
positive sub-sample durations are at least one sample.

Each new press starts at phase and envelope level zero. The first attack sample
has level `1/A`; sample A reaches exactly 1. The next D samples interpolate from
1 to sustain, reaching sustain on sample A+D. Sustain holds until note-off,
including at sustain zero (a silent held voice still owns its press). A zero
attack starts decay at level 1; a zero decay jumps to sustain on the sample after
the attack peak. If both are zero, the first sample uses sustain. These explicitly
instantaneous settings may click; positive defaults limit boundary jumps.

Note-off captures the current level L without changing it, then releases as
`L * (1 - k/R)` for k=1…R. Early attack/decay releases take the same configured
release time as sustain releases. The final sample is exactly zero and frees
the slot. Duplicate note-offs do not restart release. Zero release or note-off
at level zero frees the slot immediately, with no division by zero.

Repeated pitches with distinct press IDs use independent voices, including when
the previous press is releasing. Duplicate/out-of-order press IDs never retrigger.
Free slots are reused first; otherwise the oldest press is immediately replaced,
even during release. Stealing resets phase/level and starts a new attack without
changing other voices. A late note-off for the stolen press cannot release its
replacement. This hard cut can click: the removed single-voice contribution is
bounded by 0.095. It is tested as a hard transition, not a seamless crossfade.
Reset and terminal release-all retain their immediate-silence safety semantics.

The envelope scales the sine oscillator; envelopes alone do not provide realistic
piano timbre. Steady amplitude is now `0.095 * velocity ** 1.5 * 0.7` by default.

Rendering visits at most ten voices per sample, allocates no buffers or voice
objects, and performs no logging, waiting, network access, or React updates.

## Private worklet transport and shared events

New consumers use the [shared event contract](note_events.md) and
`createAudioSession` adapter (#86). It validates event ordering and timestamps,
retains each press's private audio token, and propagates audio invalidation to
shared consumers. The commands below remain internal immediate FIFO commands
from one owner, applied before the next available render quantum without future
scheduling. They are not a second public musical event schema.

| Command | Fields / behavior |
| :--- | :--- |
| reset | Increasing positive safe-integer session; clear voices and press high-water mark |
| note-on | Current session, increasing positive safe-integer press, integer MIDI note 0–127, normalized velocity |
| note-off | Current session and original press ID; release only that voice |
| release-all | Current session; immediately clear voices, retaining press high-water mark |

The DSP validates messages at the port boundary. Unknown, malformed,
old-session, duplicate or out-of-order note-ons are ignored. A note-off for an
unknown or stolen press is harmless. Owner-generated note tokens retain both
session and press, so delayed releases cannot end a replacement.

The owner admits at most 64 unacknowledged commands and one emergency reset.
Acknowledgements are aggregated once per render quantum. Overflow resets the
session and rejects input until all outstanding messages are acknowledged,
rather than dropping a release and leaving a held tone. No unbounded producer
queue is maintained. Control calls during recovery coalesce into the pending
reset. This bounds this owner's backlog; it is not a security boundary against
other code that deliberately writes directly to the private port.

The legacy pitch-only exports adapt current CV callers by retaining one token
per pitch. They cannot distinguish multiple fingers on one pitch. New consumers
should use `createAudioSession` and the shared schema; full live CV/readiness
wiring remains #24 and #28. Do not mix bridge-owned and legacy calls on one owner.

## Verification

From `frontend/`, run the standard lint, TypeScript, Vitest, contrast and build
checks. `tests/frontend/browserAudio.test.ts` renders the retained procedural DSP
in explicit legacy mode offline at 44.1, 48 and 96 kHz. Interpolated positive zero crossings estimate
pitch within 0.1 Hz across eleven notes; steady-state RMS allows finite-window
error. Tests cover velocity ratios, attack/release, ten voices, stealing,
slot reuse, buffer continuity, invalid input and session resets. ADSR cases additionally check every default stage sample at 8/44.1/48/96/192/384 kHz, early release in every stage, duplicate releases, independent retriggers, zero/sub-sample durations, parameter limits, and sample discontinuity bounds. See the [#27 listening report](../tests/manual/2026-09-24_2.2.18.md) for the user-reported audible pass and its environment/evidence limitations.
`browserAudioLifecycle.test.ts` mocks browser ownership to test loading,
suspension, errors, retry, overflow and teardown.

For real browser graph verification, run `npm run build`, then
`npm start -- --hostname 127.0.0.1`, and in another terminal run
`npm run test:audio-browser`. Playwright is pinned in the frontend lockfile.
An installed Edge is the default; set `AUDIO_BROWSER_CHANNEL=chrome` for an
installed Chrome. `MAKE_SHIFT_URL` selects another production server.
The runner checks module loading, nonzero graph samples, soft/loud ratios,
ten-note output, stop, suspension/resume and navigation cleanup.

These tests do not measure speaker audibility, physical press-to-sound latency,
CV detection accuracy, user volume controls, or MIDI behavior. Browser tests
are local, not yet in CI. Record a listening check with the manual template:
turn on sound, compare soft/loud A4, listen to the chord, stop, suspend/resume
and navigate away. Do not mark hardware audibility passed from graph samples.

## Procedural piano reference (#175)

`new Synth(rate)` now uses ten fixed modal voices. Each voice has sixteen
partials, independent amplitude/cutoff state, and a topology-preserving
state-variable low-pass with damping `1/Q`. There are no additional detuned
oscillators or hammer noise: the total oscillator budget is 160. Presets for
all 128 MIDI pitches, a 4096-entry interpolated sine table and a 1024-interval
filter coefficient table are generated before readiness. Rendering and note
dispatch allocate no partial storage and require no decoding, network,
look-ahead or additional audio buffers.

Register is `r = MIDI/127`. Amplitude uses a cubic smoothstep attack of
`1 + 3*(1-r)` ms, then a `50 + 100*(1-r)` ms cubic decay from 1 to 0.35,
followed by exponential decay with time constant `0.5 + 3.5*(1-r)` seconds.
Release captures the instantaneous amplitude and quadratically damps it over
`40 + 110*(1-r)` ms. Levels below 0.00001 retire after attack; maximum lifetime
is 30 seconds. These are design tuning choices, not measured piano parameters.
Explicit legacy ADSR retains all previous zero/sub-sample-duration semantics.
`mode: "piano"` with ADSR options throws to prevent ambiguous migration.

Partial frequencies use `k*f0*sqrt((1+B*k*k)/(1+B))`, with
`B = 0.00002 + 0.00018*r*r`, preserving the fundamental. Frequencies at or
above 0.45 times the actual sample rate are culled before oscillation. The
fundamental weight is 1; higher partials start at
`(0.22 + 0.35*velocity)/k^1.6`. Weights are normalized by their sum. Partial k
decays additionally with time constant `(0.24 + 0.35*(1-r))/(k-1)` seconds;
the fundamental has no additional decay. Peak excitation gain is 0.095 times velocity to the power 1.5 (#209). Ten-note output is tested without mix clipping; stealing additionally
ramps the previous slot's last output to zero over 3 ms while the new voice
attacks. This bounded correction avoids a hard cut but is not a full waveform
crossfade. Filter states and partial phases reset on reuse. Emergency Stop,
reset and release-all erase all output/correction immediately.

Cutoff opens during attack, then closes with independent 90 ms and 800 ms
exponentials, weighted 0.7/0.3. Velocity brightness is `0.4+0.6*velocity`;
pitch tracking sets the lower envelope endpoint from twice the fundamental.
Release closes from the instantaneous log-frequency envelope. Frequency maps
as `min*(max/min)^e`; coefficient targets update every 16 samples and interpolate
over the next 16 samples. Positive TPT coefficients and bounded resonance avoid
arbitrary biquad interpolation. The 16-sample interval is provisional pending
listening and real-time CPU evidence; the paired microbenchmark is separate.

Construction accepts finite `cutoffMin` (20–20000 Hz, default 180),
`cutoffMax` (at least cutoffMin, at most 100000 Hz, default 18000),
`resonance` (Q 0.5–1, default 0.707), `cutoffFast` and `cutoffSlow`
(0.001–10 seconds), and `cutoffDepth` (0–1, default 0.85). Actual cutoff
endpoints clamp to 0.4/0.45 times sample rate. Equal effective endpoints
define a fixed cutoff with zero pitch tracking, avoiding division by zero.
Supported rates remain
8000–384000 Hz; automated stage/Nyquist checks sample six representative rates.

`pianoTimbre.test.ts` retains the procedural reference; `browserAudio.test.ts`
retains the explicitly selected legacy oracle for baseline/migration.
The procedural reference remains available to offline/migration tests; the live
worklet now uses SampledPiano. Its sampled graph checks and provenance are
described below. Historical modal benchmarks do not measure the new renderer.

## Velocity tuning (#209)

The previous peak was 0.08 times velocity. The new power curve uses more headroom for strong strikes and widens soft-to-loud contrast without render-loop allocations. Maximum excitation gain increases 1.49 dB. The legacy sine mix retains 0.45 dB headroom; piano output additionally includes its filter and steal correction and is verified separately. The user confirmed velocity audibility before the piano merge; listening to the combined piano/velocity implementation remains pending. Register balancing and estimator thresholds are unchanged.

See the [dated verification/listening report](../tests/manual/2026-10-14_209-velocity.md) for before/after digital levels and the pending hardware procedure. Digital RMS does not establish acoustic SPL or physical latency.

## Continuous metronome (#206)

Home owns a reusable controller in `frontend/src/app/audio/metronome.ts`.
The separate `frontend/public/audio/metronome-worklet.js` processor owns
sample-frame beat deadlines, accents, click synthesis and one-bar count-in.
UI commands configure tempo, mute, live playing, pause/resume and cancellation.
Click timing does not depend on React renders or individual JavaScript timers.
The worklet reports the count-in start frame, frozen beat interval and beat count
alongside its messages (#225). The controller follows that audio timeline on
animation frames and when messages arrive, notifying React only when the current
beat changes. Delayed notifications do not replay obsolete beat numbers. The
number animation and beat-dot transitions last at most half a beat, capped at
120 ms. Start/Resume receive the scheduled completion boundary in the recorder's
performance.now clock rather than the message-receipt time.

The mapping uses AudioContext.getOutputTimestamp's related output-audio and
performance times when available; startup/unsupported cases use a paired
currentTime/performance.now sample. The fallback excludes output latency, and
neither method establishes physical acoustic alignment. See the
[Web Audio clock contract](https://www.w3.org/TR/webaudio/#dom-audiocontext-getoutputtimestamp).
Main-thread stalls still freeze rendering and delay input-gate release. The
recorder retains the correct time origin after recovery but cannot recover
missed observations or notes suppressed while input was gated. Physical camera
load, speaker latency and cross-browser timing remain separate verification.

The toggle directly prepares the click context from its user gesture and
starts standalone playback. It requires no camera, saved calibration or piano
Turn on sound action. Tempo/meter controls are available before calibration. Pause recording silences clicks;
Resume counts in; Stop recording returns to live accompaniment. Start and Resume
always play an audible one-bar count-off (#227), even when continuous clicks are
off. The toggle controls accompaniment only and stays unchanged. With the toggle
off, completion adds no extra click and recording continues silently. Toggle-off
during a count-off preserves its remaining beats; Stop cancels the count-off. Generation tokens reject stale notifications after cancellation,
and page cleanup closes the tracked context, node and message port. The same
owner can prepare again after StrictMode cleanup. Unsuccessful preparation
closes its context and any partially connected node, clears callbacks and the
message port, and permits a fresh attempt. Cleanup checks context ownership so
a retired initialization cannot release a newer graph. Processor errors or context
suspension switch the metronome off and show a separate plain error. They cancel
a pending start/resume count-in, leaving the take stopped or paused, but do not
interrupt piano playback or an already active recording. Turn on sound prepares
only piano audio; starting/resuming recording also prepares the count-in. Failed
count-in preparation leaves piano playback available and reports a retry instruction. Piano tracking interruption alone leaves standalone clicks
running; count-ins are cancelled and the take is closed as before. Backgrounding
switches clicks off, requiring another toggle gesture after returning. Clicks bypass musical-event dispatch and MIDI.

Tempo text is a draft until Enter or blur, reusing the #204 input behavior.
Invalid input restores the active value with a plain accessible error. A valid
change affects the interval following the pending beat. Time signatures,
including 6/8, use denominator-note intervals at quarter-note BPM (#207);
numerators up to 32 are supported. Calibration readiness is unchanged. The
browser harness verifies sample-frame spacing through a deliberate 1.8-second
page-thread stall; this is software graph evidence, not a hardware timing claim.
See the [verification record](../tests/README.md#continuous-metronome-206).

The metronome starts muted on every page load. Tempo and meter are persisted; legacy
stored toggle fields are ignored and removed when preferences are written.
## Sampled production piano and register balance (#210)

`piano-worklet.js` uses `SampledPiano` from `sampled-piano.js` for live notes,
recording playback and the Audio check page. This supersedes the modal default;
`Synth`/`LegacySynth` remain explicit procedural references for older tests.
The rejected +4 dB modal experiment is not shipped. No new npm dependency,
WebAssembly port, native backend, CDN or per-note network request is involved.

Nineteen stereo MP3 recordings of Alexander Holm's Salamander Yamaha C5 are
committed under `public/audio/piano-samples/` (1,377,637 compressed bytes).
[Credits, CC BY 3.0 license and source](../frontend/public/audio/piano-samples/NOTICE.md)
and a SHA-256 manifest accompany the files. This is the same subset heard in
the accepted listening prototype. Roots are C1, C2 through A5 in minor thirds,
C6 and C7. All MIDI 0–127 events remain accepted. Playback interpolates each
recording at `2 ** ((note-root)/12)`. Roots C1–C7 are
recorded; pitches outside that range are transpositions, with large stretches
at the extreme ends. Linear interpolation does not promise alias-free extreme
transposition or concert-instrument tuning accuracy.
Fundamentals at or above 0.45 times the context rate are silent, matching the
reference renderer's safe-band policy rather than playing an aliased pitch.

Pitches between roots blend the two neighboring recordings at the requested
pitch. The squared blend weights vary linearly with semitone distance. During
worklet initialization, the sampler measures stereo energy 5–80 ms after
onset and matches the blend to the weighted attack energy of the roots, with
at most +3 dB of correction and a 0.085 pre-boost peak bound per voice.
Recorded roots and pitches beyond the bank use one recording. Each note still
occupies one of ten voices, and both layers read from the existing decoded
bank. Per-note transport, voice stealing and envelopes operate on the combined
voice. No additional PCM buffers are created for blends.

Each owner loads/decode-prepares the bank once before readiness, with four
outstanding fetch/decode tasks at most. Decoding uses the actual AudioContext
rate; stereo PCM is copied to the worklet. The owner retains one bank for
processor recovery and suspension/resume, and releases it on close or failed
initialization. AbortController cancels pending fetches on close/failure;
in-progress browser decoding cannot be interrupted but its stale result is
rejected. A ten-second worklet-ready timeout reports failure with retry.
No samples are fetched, decoded or copied per note or per render block. Startup
cost and decoded memory are distinct from note dispatch latency.

For each recording, RMS is measured over the first 500 ms across both channels.
Playback gain is
`min(0.003274555342244959 * 10 ** (6 * clamp((69-root)/33,0,1) / 20) / rms, 0.085 / peak)`.
A final fixed +6 dB gain (1.995262 times amplitude) raises every note equally,
preserving register balance and velocity. A fixed +/-0.95 safety clamp handles
exceptional coherent overloads; overloads can distort and are not an equal-gain
claim. The sample preparation cap is unchanged.
The common fixed level preserves the prototype's headroom scale. Bass lift is
+6 dB at C2 and below, +3.82 dB at C3, +1.64 dB at C4, and zero at A4 and above;
intermediate notes use their selected recording's curve. This equalizes digital
levels before bass shaping, not universal perceived loudness. It never adjusts
one held note's gain in response to other active voices. Near-silent leading
frames are skipped at 0.2% of recording peak with a 1 ms margin.

The sampler scales amplitude with the square of normalized velocity (#346).
Audio check's Loud A4 and a full-strength camera strike both send velocity 1.
The sampler applies an additional 2× gain (+6.02 dB) to live playing,
recording playback and Audio check. At equal master settings, Loud A4 is
4× its pre-#346 amplitude below the output protection thresholds. Audio check's
Soft A4 uses the camera's quietest velocity (0.15) and renders at 2.25% of
Loud A4's amplitude. A velocity of 0.90 renders at 81% of peak amplitude
before output protection.
The stereo-linked peak protection and compressor
still limit loud mixes. Shared events and MIDI recording use the normalized
velocity from the producer. The single recorded dynamic layer changes
amplitude with velocity and retains the same source timbre. Multi-layer
samples, pedal resonance, release-noise samples and reverb remain future work.

The sampler preallocates ten voices. A 2 ms linear onset and 200 ms release
from current level shape the recording; natural sample end or a 30-second
maximum retires it. Oldest-press stealing blends the last stereo sample into
the replacement for 3 ms using a convex crossfade. Repeated pitches are
independent; duplicate/stale releases cannot stop their replacement. Stop,
release-all, reset, overload and suspension keep the existing identity and
immediate-silence behavior. The sample preparation cap is 0.085 per channel
before strike gain and mixing. The standalone renderer uses a 0.95 safety
clamp. The production worklet uses a stereo-linked soft clipper after master
volume and before the browser compressor. Above the knee, the clipper applies
the same instantaneous gain to both channels. It can introduce harmonic
distortion on the loudest chord transients. See the
[volume expression and output compressor](#piano-volume-228). The sampler
allocates no objects in the render loop. The native engine and count-in metronome
are unchanged.

`sampledPiano.test.ts` covers normalization/bass curve, stereo, PCM validation,
trimming, all MIDI pitches and chord bounds at six rates, velocity, transposed
pitch, block continuity, stealing/release/session safety, file hashes and
bounded loading/failure paths. Audio-owner tests cover pending load, cancellation,
retry and bank reuse. The production browser runner checks actual decoded
assets, all-pitch coherent chord bounds, offline bass/mid/treble graph output,
velocity, Stop, suspension/re-enable and navigation cleanup.

Carl Xu preferred +6 dB in the real-piano prototype after rejecting the modal
balance. All phrase notes had the same selected velocity (Medium default 0.6).
[Listening and verification record](../tests/manual/2026-10-19_210-register-balance.md)
separates that qualitative report from production graph tests and pending
camera/device/physical-latency measurements. The older velocity and timbre
reports remain historical evidence for their respective renderers.

## Live binary pedals (#176)

The default piano accepts version-1 session-scoped pedals commands on the same
MessagePort as note-on/off; port ordering is authoritative. Three booleans carry
the full effective state. Invalid versions, shapes and stale sessions are ignored.
The existing 64-unacknowledged-command limit includes controls; overflow sends
one emergency reset and rejects input until acknowledgement, including releases.
No context recreation, network request, look-ahead or render buffering is added.

Sustain retains released voices through natural decay. Sostenuto captures only
currently held voice/press identities on an effective rising edge; reused slots
clear capture. Damp a released voice only when neither pedal protects it. No
pedals clears sources/captures, without damping physically held keys. Reset and
invalidation retain emergency silence. Recording Stop clears pedal activation
while retaining the existing independent live-note lifecycle.

Ten voices remain preallocated. The first idle slot wins, otherwise the oldest
press is stolen, including physically held or captured notes; stealing never
inherits capture. This deliberately preserves the existing deterministic allocator.
Sampled tails retire at the recording end or at 30 seconds. The procedural
reference retires tails below 0.00001 amplitude or at 30 seconds. A pedal cannot
resurrect a damped/retired voice. Legacy ADSR mode retains its historical behavior;
pedals apply to the production piano mode.

Soft scales future sampled strikes by 0.65, retaining their recorded timbre.
The procedural reference also uses 0.5 upper-partial excitation and 0.65 brightness. The velocity^1.5 gain curve remains;
recorded velocity is untouched. Each voice keeps its strike settings. This is an
approximation without half-pedaling, mechanical modeling or sympathetic resonance.

Bindings default unassigned and persist via version-1 shared localStorage.
Only unmodified letter, digit and numpad digit codes are supported, reserving
navigation/dialog/application shortcuts. Duplicate codes are rejected. Code means
physical location, not layout-dependent printed character. UI latches and held
keys compose by OR. Blur/hidden/navigation/session invalidation/rebinding clear
activation; held keys stay suppressed until keyup and a fresh press. Typing,
contenteditable, dialogs and IME do not activate pedals. Capture consumes input.

[Recording/export/replay](pedal_recording_followup.md) is implemented in #222; physical note durations remain independent of pedal tails.
[Verification record](../tests/manual/2026-10-23_PD-03.md) distinguishes synthetic
coverage, the automated browser launch failure, and Carl Xu's 2026-10-23 manual
functional pass for all pedals and programmable bindings. Specific device
configuration, detailed recovery scenarios, live-CV profiling and physical latency
evidence remain pending.
No physical latency or hardware compatibility pass is claimed.

## Count-in silence (#205)

`BrowserAudio.pauseInput()` sends the existing ordered `release-all` command
without transport invalidation, clearing every sampled voice, sustain/sostenuto
capture, soft state and crossfade history. The same AudioContext/worklet stays
alive. Piano note-ons and positive pedal activations are rejected until opening;
release/reset paths remain available. `LiveSession` also clears audio-token
ownership and gates validated musical delivery. The separate metronome worklet
remains audible when enabled. Ordinary interruption/reset still invalidates sessions.
Pedal UI sources clear synchronously at entry; inactive assigned keydowns are
remembered as suppressed until keyup, for both Hold and Toggle.

## Piano volume (#228)

With **Velocity** enabled in Home's Keyboard menu, new webcam notes use the
matched fingertip's MediaPipe onset velocity, with 0.42 as a fallback when
the estimate is unavailable. Live hits on the same key within 250 ms of the
preceding hit reuse the run's first velocity. Turning **Velocity** off gives
each new camera strike full velocity (1.0) in audio and MIDI. The switch
defaults to off and is saved in the browser. Held notes keep their onset
velocity, and playback uses the velocities saved in the recording.
See [the camera integration](cv_wasm.md) for the speed mapping and limitations.

Home and the Songs dialog share a labeled native keyboard slider (0–100%).
For #315, 50% is the default at unity, 100% doubles the piano signal before
compression (+6.02 dB) below the peak protection knee, and 0% mutes. For slider
percentage `p`, mix gain is `p/50`. Live and playback use the same strike curve,
pedal behavior and master gain, including on held notes.
Versioned `makeshift:piano-volume:v2` storage validates finite 0–100 values.
When a valid v2 value is absent, an old v1 value is mapped to the closest
available master gain using the legacy full-velocity multiplier. Old mute and
unity map to 0% and 50%. Positive legacy settings map to at least 1%.
Missing or unreadable preferences use 50%. Failed writes retain the current visit's
setting with visible feedback. Both controls share the in-memory preference.

The shared live/recording-playback owner connects worklet → GainNode →
stereo-linked DynamicsCompressorNode → destination. The gain node stays at
unity. The worklet's audio-rate `volume` AudioParam scales the stereo mix after
voice stealing crossfades. The sample bank and register curve feed the same
compressor, and note events and MIDI export keep their strike velocities.
The metronome has a separate graph
and stays audible at piano mute. A change cancels/holds pending automation and
linearly ramps the volume parameter over 30 ms, including exact zero.
Initialization applies the parameter before
connecting; close, processor error and failed initialization disconnect both
output nodes and release diagnostics accounting.

Compression uses a -6 dB threshold, 6 dB knee, 20:1 ratio, zero attack and
150 ms release. It supplies headroom after amplification rather than driving
the sample renderer's existing clamp. Browser compression includes makeup gain
and lookahead. It reduces loud peaks, so the gain ratio applies to the
signal entering the compressor. Physical latency must be remeasured.
This is not a mathematical true-peak limiter or an acoustic distortion guarantee.

VOL-01–VOL-04 in the inventory separate automated evidence from the pending
[listening procedure](../tests/manual/2026-11-02_VOL-04.md). Run the new browser
test against a production server with `node tests/frontend/volume.browser.mjs`
and `MAKE_SHIFT_URL` / `AUDIO_BROWSER_CHANNEL` as needed.

## Recorded pedal playback (#222)

The timeline uses the same bounded session transport for notes and pedals.
`silencePlayback()` sends ordered release-all without invalidation, context
recreation or an input gate. Pause/seek/stop retire tails; restored physical
presses retain original soft and sostenuto membership. See the
[format, ordering, MIDI channel and seek contract](pedal_recording_followup.md).

## Standard piano range (#262)

The standard range is A0–C8 (MIDI 21–108), distinct from the ten-voice
polyphony limit and the printed keyboard's 1–3 octave layout. The Audio check
page plays either endpoint, any selected key for one second, a ten-note chord
spanning both endpoints, or an ascending sweep at 300 ms per note. Stop sound
cancels the sweep and clears voices. These controls require audio activation
and work without camera permission or calibration.

The event contract still accepts MIDI 0–127. Outside the standard piano range,
the edge recording is transposed using the same sampler. At rates where
a note's fundamental is at or above 45% of the sample rate it is silent. At
8 kHz, this excludes A♯7 and higher (MIDI 106–127), including three standard
keys. At 44.1, 48 and 96 kHz all 128 MIDI fundamentals are below this guard.
The guard applies to fundamentals, and high partials can still alias during
upward transposition.

### Pitch measurement protocol

Render each MIDI key individually at velocity 1 with the deployed worklet and
the bank decoded by the production audio owner at 44.1, 48 and 96 kHz. Check
both stereo channels for finite samples, peak at or below 0.950001 and RMS
above 0.00005 in the 50–450 ms window after dispatch. Choose the higher-energy
channel for pitch estimation to avoid cancellation when summing stereo.
Use a Hann-weighted sinusoidal power search around each of the first four
expected equal-tempered partial frequencies (A4 = 440 Hz). Search ±100 cents
in five-cent steps and refine around the peak in one-cent steps. Skip
partials above 40% of the sample rate and average adjacent samples before
windowing when the highest tested partial still has at least 16 samples per
cycle. Use the lowest fitted partial accounting for at least 1% of the
windowed energy and divide its frequency by its partial number. In the
initial fundamental-only run, the A0 fundamental was too weak to measure.
Allowing low partials accounts for bass notes whose audible pitch comes
primarily from their overtones. Favoring the lowest usable partial reduces
the effect of inharmonic stretch. Require the estimate to be within 25 cents
of target to allow source tuning, stretch and short-window uncertainty while
remaining well inside a semitone. Listening separately evaluates timbre and
transition quality.

The sweep regression also checks that the energy-weighted center of the first
four partials rises or stays level from F♯1 to G1. Stereo attack RMS between
5 and 80 ms must change by at most 1.25 dB per semitone from A0 through C7.
The attack check ends at the last recorded root. These digital measures
track the reported transition and recurring accents. Listening checks the
remaining changes in tone and decay.

See the [verification record](../tests/README.md#standard-piano-range-verification-issue-262)
for measured output, tuning, sample transition levels and render cost, and
the [listening procedure](../tests/manual/2026-11-08_SP-03.md) for device checks.
