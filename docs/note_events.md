# Shared note events and sessions

Issue [#86](https://github.com/Kakrl/MakeShift/issues/86). The contract lives in
[noteEvents.ts](../frontend/src/events/noteEvents.ts);
[NoteSession](../frontend/src/events/noteSession.ts) validates and dispatches it.
Detection, audio, recording and visual feedback share these events. Coordinates,
calibration models, synthesis and MIDI file generation are outside this module.

## Wire schema

Every event has `version: 1`, a nonempty `sessionId` (at most 128 characters),
positive safe-integer `sequence`, and finite nonnegative `timestampMs`.
`NoteSession.start()` generates a fresh UUID; consumers must not invent or reuse
session IDs. The worker receives that identity in the session setup message.

| type | Additional fields | Meaning |
| :--- | :--- | :--- |
| note-on | `pressId`, `pitch`, `velocity` | Begin a distinct physical press |
| note-off | `pressId`, `pitch` | End exactly that press, with its original pitch |
| release-all | none | Immediately clear every press and retire the session |

`pressId` is a positive safe integer, strictly increasing for each new note-on
within a session. It is never reused, including after release or voice stealing.
`pitch` is an integer MIDI note in 0–127. `velocity` is finite and in (0, 1];
zero is invalid, not an implicit note-off. Sequence numbers start at 1 and
increase by exactly one for every event, including releases. One producer owns
ordering. Multiple detection sources must be combined before assigning sequence
numbers. Events with an equal timestamp are allowed, for example a chord.

`parseNoteEvent(unknown)` copies validated fields into a frozen value. Additional
fields are ignored, unsupported versions and malformed values are rejected.
The TypeScript type alone is not validation: pass message data through `receive`.
Boundary inputs are ordinary structured-clone data, not arbitrary objects with
accessors. Release-all carries no pitch or press identity.

## Ordering, state and recovery

- Inactive or old-session events are ignored. A valid event with an already
  consumed sequence is ignored as a duplicate/late delivery.
- A sequence gap, decreasing timestamp, future timestamp, reused press ID,
  mismatched/unknown release or capacity overflow interrupts the session.
  A malformed message on the dedicated input channel also interrupts it.
  This deliberately fails closed: silently losing a release could hold a note.
- A new press on the same pitch has its own identity. Releasing one finger does
  not release another. Audio may steal a voice, but retains press-specific
  releases; a stolen press's late release cannot affect its replacement.
- Audio synthesis has ten voices; the session tracks at most 128 physical
  presses. Its bound protects state even if a producer is faulty.
- Start creates a fresh identity and resets sequence/press high-water marks.
  Starting while active first stops the old session. Stop, reset, interruption,
  and incoming release-all clear active presses and retire the old identity.
  Reset then starts a fresh session. No old queued input is replayed.
- Call stop/interrupt on calibration/configuration change, tracking loss,
  camera stop, navigation or background interruption. Revalidate readiness
  before starting again (#24). A stopped session cannot be resumed by a note.
- Audio rejection or exception interrupts the shared session. All terminal
  notifications tell every consumer to clear its held state. Stop is idempotent.

Return values from `receive` distinguish accepted, stale, duplicate, invalid,
and interrupted input. Accepted denotes dispatch, not verified audible output.
The timestamp of a locally generated release-all is at least the last event time.

Visual feedback should retain a set of press IDs per pitch, highlighting until
the final press ends. Standard single-channel MIDI cannot represent independent
same-pitch voices reliably: #88 should retain each press but emit a pitch's first
note-on (using that press's velocity) and final note-off. This avoids ending the
remaining finger prematurely. Recording pause/resume, held-note policy and file
generation remain #88; this change does not retrofit the legacy pitch-only recorder.

## Clocks

`timestampMs` is observation/event time in milliseconds relative to the main
window's `performance.timeOrigin`, not wall-clock Date.now() and not delivery time.
Start rejects events observed before that session began. Producer timestamps
must be monotonic; frame timestamps are not measurements of physical contact or
sensor exposure.

A worker may send its local performance timestamp. Capture its `timeOrigin`
once during worker setup, then call `receive(data, { sourceOriginMs,
mainOriginMs })`. Conversion is `sourceTimestamp + sourceOrigin - mainOrigin`;
the normalized event is the only version delivered to consumers. Main-origin
events use `receive(data)` without conversion. Never normalize the same event
twice or trust an origin attached to every unvalidated event. The delivered
`receivedAtMs` comes from the main monotonic clock and remains separate. Queue
delay does not rewrite source time.

For audio, anchor a running context with a near-simultaneous pair of
`performance.now()` milliseconds and `context.currentTime` seconds.
`AudioClock.toSeconds` maps by `anchorAudio + (eventMs - anchorMain) / 1000`,
clamping late events to the current audio time. `suspend()` invalidates that
mapping; `resume()` takes a fresh pair after every context resume/recreation.
The pair has sampling uncertainty; it does not measure speaker/device latency.
The present BrowserAudio adapter dispatches immediately, so late events play at
the next available render quantum with no fixed look-ahead or future-event queue.
Future source timestamps are rejected.

For MIDI, `toRecordingMilliseconds(eventMs, startMs, excludedPausedMs)` returns
nonnegative recording-relative milliseconds. At 128 ticks per quarter note,
ticks are `round(milliseconds * 128 * BPM / 60000)`. The recording owner supplies
only paused duration preceding the event, ignores events during its paused
segments, and decides how held notes close/reopen (#88). Delayed delivery does
not move an event later in the recording. A new recording uses a new start anchor.
Tests cover known positive/negative worker offsets, delayed delivery, audio
suspend/reanchor, recording reset and explicit excluded pause time.

### Recording playback timeline (#130)

`frontend/src/app/midi/playbackTimeline.ts` exports `createPlaybackTimeline`.
It snapshots a `Recording` and uses the existing browser audio owner by default.
Playback needs a user gesture to initialize audio, but no camera, calibration,
storage, MIDI parser, or React render. The falling-notes view (#131) reads
`getSnapshot()` on its own animation frames, and play-along scoring (#132)
maps live `note-on` timestamps onto the song clock with `positionAt()`, which
returns `null` for a timestamp when the song was not playing, so a press made
while paused is dropped even if it arrives after Resume. This issue provides the
transport API; it does not wire the home page's Listen button.

```ts
const timeline = createPlaybackTimeline(recording);
await timeline.play(); // Call from a user gesture; false means cancelled/failed.
timeline.pause();
timeline.seek(1500); // Milliseconds on the original recording timeline.
timeline.setPlaybackRate(1.5); // 0.25 to 4; tempo changes without pitch changes.
await timeline.play();
const { positionMs, durationMs, state, bpm, error } = timeline.getSnapshot();
timeline.stop(); // Release owned notes and return to zero.
timeline.dispose(); // On owner unmount/replacement; no global audio shutdown.
```

The clock uses a monotonic anchor and scales elapsed time by playback rate.
One timer targets the next note boundary; rate changes preserve position and
held voices. Pause freezes position and releases owned voices. Seek clamps to
the take's bounds, releases previous voices, and stays paused unless already
playing. Resume/playing seek rearticulates notes spanning the position for their
remaining duration. End-of-take releases notes; Play at the end restarts at zero.
Silent and zero-duration notes produce no voice; their endpoints still contribute
to duration. Empty recordings end immediately. Input notes and BPM are validated
and copied; invalid seeks/rates leave transport state unchanged.

Pitch names use MIDI's C4=60 convention, including sharps/flats; writer velocities
0–100 convert to audio's 0–1. Overlapping same-pitch notes receive distinct audio
press tokens. Cleanup releases only this timeline's tokens. Audio invalidation
or rejected notes pauses the transport and exposes an error. Stop, pause, seek,
and disposal invalidate pending initialization; obsolete timers cannot restart
playback. The owner must dispose on navigation or unmount. A hidden document
pauses playing recordings and cancels pending Play requests. An audio suspension
also pauses active playback and reports the interruption. Returning to the tab
or resuming the audio context leaves playback paused until the user selects Play.

Scheduling is independent of React, but runs on the main thread. The current
audio API accepts immediate commands, not future audio-clock timestamps. Delayed
callbacks skip notes that have already ended and shorten late starts to their
remaining interval; they do not replay the missed passage or shift later deadlines.
Existing audio voice and queue limits still apply. The issue #258 browser probe
measures delivery to the first worklet render quantum after each command.
See the [test procedure and results](../tests/README.md#recording-playback-under-main-thread-load-issue-258)
for the foreground timing proposal and measurement limits.

### Note-list recorder and pause/resume (#115, #108)

The current `midiUtils.ts` recorder has recording, paused, and stopped states.
Pause closes active MIDI notes at one timestamp and freezes the recording
timeline. Note input while paused or stopped is ignored. Resume retains the
note list and excludes the paused interval, including the UI's resume count-in.
Stop during pause or resume count-in preserves the take for export; cancelling
an initial count-in does not create a take. Starting a new take resets timing
and active notes. The recording BPM remains the value chosen at initial start.

`createRecorder()` owns session state inside each instance. `RecordedNote`
stores pitch, the existing writer-compatible velocity, `startMs`, and
`durationMs`. `Recording` contains an id, display name, BPM, ISO creation time,
and notes. Stop returns copied note objects sorted by start time. Later takes
and caller mutations cannot modify the recorder's previous returned snapshots.
The page owns one instance and passes MIDI callbacks to the CV coordinator.

`downloadMidi(recording)` builds a temporary MIDI track on demand, converting
each note's start and end from milliseconds to ticks before calculating duration.
Recordings remain in memory; persistence and playback are separate work.
The migrated MIDI suite covers recorder instances, note pairing, pause timing,
snapshot isolation and mocked export calls. See the
[local verification record](../tests/README.md#note-list-recorder-verification-issues-108-and-115).
Actual MIDI parsing and browser workflow verification remain pending.

The recorder consumes accepted shared events through `connectPianoConsumers`,
using observation timestamps and session/press identities for note matching.
Controls drain deferred history before changing capture boundaries. The UI reads
the recorder's state into a React snapshot after each transition to trigger a
render; reading the mutable recorder alone does not notify React. Its accessible
status distinguishes
recording, paused, initial count-in, resume count-in and completion.
Start/resume count-ins gate piano note-ons synchronously, before audio initialization
and the first beat (#205). Ordered validation and physical press/release identities
continue. Suppressed onsets never reach audio or deferred consumers; their releases
retire only physical state. Entry drains accepted history, emits consumer-only
retirement note-offs for previously accepted identities, and silences the piano.
These control retirements reuse the current sequence; they are observer notifications,
not producer messages. Accepted sounding feedback clears while contact inference runs.

At the final full-measure callback, drain history, open/resume the recorder, then
open input synchronously. The recorder timeline excludes paused/count-in time.
An onset delivered while closed is suppressed through release. Once open, onsets
with main-clock timestamps before opening are also suppressed; an equal timestamp
is eligible only if delivered after opening with a fresh, valid press identity.
Older out-of-order timestamps still fail closed under the normal sequence contract.
Held keys are never manufactured into time-zero notes; the home page does not call
`captureHeld()`. That low-level helper remains available for explicit consumers.

Pause retains free play outside the resume count-in. Stop cancels the request
and restores eligible free play, retaining suppressed identities until release.
Interruption retires the entire session; obsolete timers cannot open a recorder.
See [verification](../tests/README.md#count-in-input-gate-issue-205).
Stop invalidates any pending audio initialization so a delayed Resume request
cannot restart a stopped take. Physical camera and real browser verification
remain pending; simulated integration is not hardware evidence.

## Dispatch and integration

Audio runs synchronously before any observer and without a React state update.
MIDI/feedback subscribers run in a later task, receive frozen `Delivery` values,
and cannot prevent audio dispatch by throwing. Heavy MIDI serialization should
still run outside the main thread: a later task cannot preempt an observer that
blocks the JavaScript event loop. This is ordering isolation, not a hard real-time
guarantee.

The observer backlog is bounded at 256 deliveries. Overflow retires the session
and replaces pending events with release-all. Normal stop/restart preserves
already accepted observer history followed by release-all, then fresh session
events, so recording does not lose the final notes. This deferred history never
reenters audio dispatch. Extreme stop/start floods can also overflow the queue;
subscribers must clear all held state on any release-all, even if they never saw
that session. Overload can truncate recording history and requires a new session.
Subscribe before starting. Let the terminal notification reach recording consumers
before unsubscribing during teardown; dispose does not synchronously drain observers.
Consumer callbacks
must not synchronously produce another input event.

Use ordinary `postMessage`/`MessagePort`; there is no shared memory requirement.
The worker's frame scheduler must independently bound pending frames (#37);
the session bound cannot cancel messages already queued by an uncontrolled
producer. Sequence gaps are the recovery signal if a transport drops messages.

```ts
import { BrowserAudio } from "../app/audio/audioEngine";
import { createAudioSession } from "./audioSession";

const audio = new BrowserAudio();
await audio.initialize(); // invoked from the user's Enable/Play gesture
const bridge = createAudioSession(audio);
const unsubscribe = bridge.session.subscribe(({ event, receivedAtMs }) => {
  // MIDI and visual consumers receive the same press/session identities.
  // Use event.timestampMs for musical timing; receivedAtMs is diagnostic.
});
const sessionId = bridge.session.start();
// Send sessionId and main performance.timeOrigin to the detection worker.
// worker.onmessage = ({ data }) => bridge.session.receive(data, workerClock);
// On stop: bridge.session.stop(); let consumers receive the terminal event.
// After terminal delivery: bridge.dispose(); unsubscribe(); await audio.close();
```

One bridge owns one audio instance. Do not mix its notes with legacy direct audio
calls. The adapter maps shared press IDs to audio-private tokens and propagates
suspension, overload, close and processor failure back into shared interruption.
After an emergency reset, audio rejects notes until its existing bounded queue
is acknowledged; an early restart fails closed and requires a fresh session.
The private worklet command format is an implementation detail, not a second
public musical schema. Existing pitch-only CV calls and the Audio check page
remain compatible. Wiring live detection, readiness and recording to this shared
boundary belongs to #34/#24/#28/#88.

## Verification

`tests/frontend/noteEvents.test.ts` covers boundary validation, event ordering,
duplicates, repeated pitches, lifecycle, stale input, bounded recovery,
deferred observer isolation, clocks, and FIFO structured cloning through a real
Node MessageChannel. `browserAudioLifecycle.test.ts` adds shared-session tests
using the production BrowserAudio adapter with mocked browser device objects.
The Node port test is not a browser worker/frame scheduler test. Existing offline
DSP and production browser smoke tests remain separate. See the
[verification inventory](../tests/verification_test_inventory.md) for requirement
mapping and [execution record](../tests/README.md#shared-event-verification-issue-86).
No camera accuracy, physical latency, complete MIDI lifecycle or deployed
cross-browser result is claimed.


## Live readiness integration (#24)

The home page now uses [LiveSession](live_session.md) to validate #87 calibration,
track detector freshness, initialize audio from Turn on sound or Record and retire notes on
interruption. Its `receive` path uses the shared NoteSession contract before
synchronous BrowserAudio dispatch. The current CV coordinator retains session and press identities around overlap
transitions and uses named note methods; LiveSession supplies event envelopes
and sequence numbers; contact
classification and worker production remain #34/#37. The recorder and feedback consume accepted events after audio with observation
timestamps and session/press identities. Recording start/resume snapshots held
accepted presses without retriggering sound; Pause/Stop only close MIDI capture.
See [one-octave integration](piano_integration.md); broader recording verification
remains #88. See the state/timeout/recovery table
and verification limits in the linked document.

## Pedal control boundary (#176)

Physical note identities and note-off timing remain unchanged. The browser audio
transport separately accepts {type: "pedals", version: 1, session, sustain,
sostenuto, soft}, with exactly boolean states. Commands share ordered bounded
transport with notes and reset; they bypass deferred note observers. Issue #222
records effective transitions through a synchronous callback after audio dispatch.
PedalController dispatches synchronously before React observation and filters
unchanged effective states. Session reset clears capture and rejects stale control
messages. See [audio contract](browser_audio.md#live-binary-pedals-176) and the
[ordered recording contract](pedal_recording_followup.md).

## Recorded control ordering (#222)

Physical note records retain their start/duration fields. Optional version-1
`pedals` stores binary state transitions and a parallel `noteOrder` array.
Timestamp then performance order governs same-time notes and controls; legacy
notes retain release-before-onset ties. See the [complete contract](pedal_recording_followup.md)
for normalization, deferred-note draining, MIDI channels and discontinuities.

## Count-in to recording clock (#225)

The metronome worklet describes its count-in in sample frames. The controller
uses the output stream position from getOutputTimestamp for progress and its
paired performanceTime for boundary conversion:

boundaryMs = performanceTime + (endFrame / sampleRate - contextTime) * 1000.

Without a usable output timestamp, currentTime and performance.now form the
fallback pair, without device-output-latency compensation. Keep frame arithmetic
until the final conversion to avoid whole-sample errors from early division.
The recorder accepts an optional explicit Start/Resume timestamp; existing
callers retain their performance.now default. Pause exclusion ends at the audio
boundary, not delayed callback receipt. No old count-in contacts are replayed:
#205 input gating and release/repress rules remain in force. Stop, interruption
and disposal cancel the animation callback and retire the generation.
