## Browser architecture update (issue #85)

The implementation direction is a browser-local virtual piano: camera capture,
CV worker processing, calibrated contact detection, shared note events,
AudioWorklet synthesis, MIDI recording/export, and feedback run on the user's
device. Vercel hosts the application/assets; no per-note network or WebRTC
transport is required.

The browser piano uses preloaded local recordings in a JavaScript AudioWorklet
(#210), superseding the initial procedural synth. Nineteen attributed Salamander
recordings, stereo playback, fixed ten-voice headroom and the selected +6 dB bass
curve plus a uniform +6 dB output boost with a fixed overload ceiling are in scope.
Binary sustain/sostenuto and soft strike attenuation remain supported (#176);
additional dynamic layers and acoustic pedal/resonance modeling are
not included. Readiness includes loading/decoding, while playing has no per-note
network dependency. The live velocity mapping reaches full strength at 4 palm
lengths/s instead of 8, retaining the existing noise/soft floor and sampled
gain exponent; requirement 2.4 and physical verification targets are unchanged.
See [the sampled playback contract](browser_audio.md#sampled-production-piano-and-register-balance-210).
The existing
C++/PortAudio implementation remains a native reference. WebAssembly is optional
future work justified by measurements or DSP reuse, not a prerequisite.
Calibration validity, session cleanup, pitch correctness and measured
latency/accuracy take priority over cosmetic features.

See [architecture and delivery boundaries](architecture.md) and the
[browser RVTM addendum](rvtm_browser_addendum.md). The addendum records this
runtime change while preserving requirement IDs, the under-50 ms physical
latency target, and the under-3% detection-error target. These are verification
goals, not achieved performance. Existing requirements outside this transition,
including recording persistence, are not silently removed.

Implementation belongs to #28, #34, #35, #37, #86–#89 and related issues listed
in the architecture. #85 changes documentation only. External SDP/V&V links
below remain historical planning sources; this update does not edit them.

## Packaging and release (issue #330)

The web app carries a product version in the frontend package manifest. About
shows that version, and release CI packages the runnable Linux x64 web server
with the version and source commit. Maintainers dispatch publication from
`main` after review and frontend checks. See
[Version Traceability](dev_process.md#version-traceability) and the
[verification inventory](../tests/verification_test_inventory.md#release-verification).

## Latency estimation delivery (issue #30)

Issue #30 now delivers software-based latency estimation and sensitivity
analysis, using camera FPS, measured software stages and explicit assumptions
for unmeasured camera/CV/audio delays. No contact sensor, physical recording or
manual test is required for that deliverable. See [the estimator procedure](latency_estimation.md).
Estimator verification maps to 2.3.7; physical compliance test 2.3.1 remains
a separate product-verification activity. The simulation supplies documented
scenario results and regression expectations; the physical requirement and
detection-accuracy requirement retain their own evidence criteria.

## Browser audio verification scope (#306)

The [#306 verification results](../tests/manual/2026-12-03_306-browser-audio.md#306-completion-scope)
link the browser and physical audio checks for sampled output, volume,
initial count-in, recorded preview, tab-return recovery, and readiness.

## Recording playback extension (issue #130)

PB-1 adds a browser-local playback timeline over the existing `Recording` model:
play, pause, seek and 0.25x–4x speed control, with note cleanup on transport changes
and audio interruption. Tab hide pauses playback, and returning to the tab
requires explicit Play. It supplies the transport for later piano-tiles views
(#131/#132), not the views or scoring themselves. Storage and calibration are
not prerequisites for playing an in-memory recording. See the
[RVTM mapping](rvtm_browser_addendum.md#recording-playback-extension-130) and
[transport contract](note_events.md#recording-playback-timeline-130).

## Octave layouts and printed sheet (#36)

Requirements 1.2 and 1.3 are delivered for the existing white-key contact
pipeline: 1–3 octaves (8/15/22 white keys), with the leftmost printed C assigned
to a user-selected C octave. Starting choices are bounded by MIDI 0–127.
The shared layout controls geometry, calibration compatibility, audio/MIDI
pitch and highlights. Black-key geometry, priority collision selection, and
chromatic pitch mapping are implemented through the existing note event path;
automated and physical verification remain pending (see
[the black-key plan](black_keys_plan.md)).

The actual-size starter/extension PDFs preserve marker IDs 0–3 and use a
23.5 mm white-key pitch. Paper coverage is explicitly declared in calibration;
the same four IDs cannot measure millimeters or identify page count. An
undersized declared assembly blocks calibration until an explicit override,
which preserves key pitch and extends the selected keyboard beyond paper.
Physical layout changes clear saved Vision setup calibration and release notes.
#288 moves **Lowest C** to Home. Pitch changes release held notes while
preserving calibration and live tracking, and are locked through count-in and
recording. Saved takes retain their original pitches.
The home screen and Tutorial offer a ZIP containing both print-ready PDFs (#236).
See [print/layout instructions](piano_sheet.md) and the
[verification mapping](rvtm_browser_addendum.md#octave-layouts-36).
Physical printing, webcam contact quality and audibility remain separate
hardware verification, not claims established by software fixtures.

## Piano timbre extension (#175)

PT-1 expands browser synthesis under requirement 2.2: held notes naturally
decay, amplitude and pitch/velocity-tracked cutoff evolve independently, and
up to sixteen anti-aliased inharmonic partials per voice mellow over time.
Ten-voice/session safety remains required. JavaScript AudioWorklet rendering
retains immediate dispatch without added buffering. Explicit legacy ADSR
options preserve the former sine baseline. Sample pools (#22), pedal and
sympathetic resonance are separate scope. See [tuning and compatibility](browser_audio.md#piano-default-175).
Audio/latency owner is Carl Xu. Offline/modal coverage maps to PT-01;
paired synchronous profiling to PT-02; listening to PT-03. Physical latency
2.3.1 and ten-trial dynamics 2.4.2 retain their original requirements.
The guided calibration flow uses three steps: setup, lighting and explicit
empty-keyboard reference capture through the Vision worker (#297). A parallel
MediaPipe worker estimates live strike velocity (#346), with a soft fallback
on the same note-on when motion is unavailable. A validated
version 2 record stores camera/layout/sheet geometry without hand landmarks or
depth models. Home owns a separate worker and requires a fresh reference after
navigation or reset. Initial empty-scene capture relies on user confirmation.
Old landmark records require recapture; named profiles and recordings persist.
See [calibration](calibration.md) for readiness and recovery behavior.

**Previous SDP Work**

[Initial SDP](https://docs.google.com/document/d/1dI5X3cngPTwBOdPjmCn8FGk9viVCrHLxQcX2h_NOIWU/edit?usp=sharing)

Updates:

| Feedback | Source | Summary of Change Made |
| :---- | :---- | :---- |
| The answer is only stated and not explained for “In Scope.” | Instructor | Added explanations. |
| The answer is only stated and not explained for “Under Eval.” | Instructor | Added explanations. |
| The answer is only stated and not explained for “Out of Scope.” | Instructor | Added explanations. |
| FR-3, rate requirement should be in the statement rather than “constantly.” | Instructor | Added image rate specification to the statement. |
| FR-8, no defined specific number of levels. | Instructor | Added specific dynamics to statement. |
| FR-9, the scope section lists “Three Octaves” as in-scope and “Full-size Piano” as under eval, but the Should-Have requirements include both “88 keys shown at once” and “Ability to change octave” (FR-9). Those two things are pulling in opposite directions. | Instructor | Moved the Octave Change feature to “in scope” and changed the priority of the functional requirement to must have. |
| I think directly addressing how the system would account for performance under different lighting conditions, camera angles, and device quality should be considered in scope. | Peer | Added their requirement to the functional requirements list, as well as a description in the “Scope” section. |
| Move Volume Algorithm/Volume Detection FR to Must Have. | Peer | Did what was suggested. |
| Add 5-finger key tracking to the in-scope section, as well as make a functional requirement for it. | Peer | Added it to the “Scope” section, as well as their functional requirement. |
| Remove FR-7: Support for Second Camera, as it is no longer in scope. | Teammate | The requirement was removed, and the feature was moved to the “out of scope” section. |
| Move MIDI Output to in scope. | Teammate | Moved to match the must-have priority for the respective functional requirement. |

[Final SDP](https://docs.google.com/document/d/1aY0_BR4jqOWXV6079ZuKNs0ZJ6xCylFTEWVt4BNLOMY/edit?usp=sharing)

**Development Methodology**

Scrum methodology is the most applicable to MakeShift. It embodies agility and testing, both of which are requirements for this project. Having the ability to step back and review current progress is very valuable, as it allows the ability to adapt and adjust next steps as needed. Integration testing will happen right before every sprint ends, and unit testing will happen throughout.

**Verification and Validation Plan**

[Verification and Validation Plan](https://docs.google.com/document/d/1ZRtmtfzFmI6ludDnvU06PjLBeKnEBjfGRIxXPKr8sT0/edit?usp=sharing)

**Gantt Chart**

[Gantt Chart](https://drive.google.com/file/d/1R86NexxWXXj2oYU1Q2-krOZNudny6dF3/view?usp=sharing)

Metronome preference clarification (#206, user decision 2026-10-25): tempo
remains persistent, but the metronome starts off on every page load and its
toggle is not persisted. This supersedes the earlier #123 toggle-persistence
behavior. Verification: PREF-01/PREF-02 and MET-02 in the test inventory.

Independent metronome clarification (#206, user decision 2026-10-25): switching
it on directly authorizes click playback, without piano Turn on sound, camera
or calibration. Tempo/meter are available before calibration; piano notes and
recording retain their readiness checks. Recording pause silences clicks, Resume
counts in, and Stop returns to enabled standalone clicks. Backgrounding turns
it off. Verification: PREF-01, MET-02 and MET-03 in the test inventory.

## Scope expansion: binary pedals (#176)

PD-1 expands piano requirements 2.2/2.4: independent sustain/sostenuto/soft,
clear-all preserving physically held notes, bounded voices and finite decay.
PD-2 adds accessible live switches and versioned Hold/Toggle keyboard bindings,
safe focus/capture/conflict behavior and nonpersistent activation. PD-3 preserves
physical note recording semantics; #222 now adds ordered control recording/replay. Audio and
latency owner: Carl Xu; UI/accessibility: Jadden Picardal; bindings and MIDI: Harry
Deng. Deterministic verification is implemented. Carl Xu reported a manual
functional pass for all pedals and programmable bindings on 2026-10-23. Automated
browser execution, specific device/environment evidence, detailed scenario checks,
live-CV stress and physical latency remain pending. See PD inventory
and the dated report before claiming completion.

## Audible recording count-off (#227)

Audible count-off clarification (#227, user decision 2026-11-01): Start and
Resume play one audible measure independently of the continuous-metronome
toggle. The toggle remains default-off and non-persistent, with continuous
clicks only when enabled. Preserve the selected tempo and meter, with count-off
clicks following the meter's denominator note. Preserve pause silence,
cancellation, readiness checks and
MIDI exclusion. Verification: MET-01, MET-02 and MET-03 in the inventory. Visual
and recording-clock synchronization remain separate follow-up #225.
## Configurable meter scope (#207)

Requirements 3.2, 4.1 and 4.2 now include validated 1-32 numerator and
1/2/4/8/16/32 denominator, quarter-note BPM with denominator-note count-in,
immutable take metadata, compatible preferences/library restoration and MIDI
signature metadata at tick zero. Share/API preservation includes a database
migration; live deployment verification is pending. Note timing/velocity/pitch
and quarter-note tick conversion remain unchanged. Grouped accents, dotted-beat
tempo and meter changes within a take are outside scope. See [the contract](meter.md)
and METER-01 through METER-04 in the verification inventory for mapped tests
and explicit hardware/manual limitations.

## Count-in input policy (#205)

CI-1 refines requirements 2.2, 3.2 and 4.1: start/resume count-ins silence
existing voices and pedal captures and discard new piano input for every full
meter interval, including asynchronous startup. Camera/calibration/contact
tracking and optional clicks continue. CI-2 requires held note/pedal release
and a fresh press, deterministic recorder-before-input opening, stale-event
rejection and safe cancellation; free play outside count-in remains available.
No change to latency thresholds or pedal recording scope. Mapped tests CI-01
through CI-04 cover software behavior; physical camera/audio evidence remains
pending in the [manual procedure](../tests/manual/2026-10-27_CI-04.md).

## Official address and impersonation response (#199)

Carl Xu confirmed <https://make-shift-chi.vercel.app> as the official
production address and owns monthly lookalike checks and provider reports.
Jadden Picardal accepted the backup monitoring role and keeps user-facing
links consistent. Camera prompt redesign and database changes are
out of scope. Procedure: [deployment](deployment.md#official-address-and-impersonation-response-199);
tests SEC-01 and SEC-02.

## Piano output volume (#228)

VOL-1 extends 2.2/2.4 with a visible, keyboard-accessible 0–100% piano volume
preference for live and recording playback. #315 sets the default 50% to unity
and 100% to twice the signal before compression. The mix gain preserves the
strike curve, register balance and MIDI event data. Changes ramp smoothly,
persist locally and reach exact silence at 0%. Post-render compression supplies
headroom; maximum usability requires listening to chords and pedal-held notes.
VOL-01–VOL-04 map software and manual verification. Physical listening and
latency with the added compressor remain pending; see [audio contract](browser_audio.md#piano-volume-228).

## Scope expansion: ordered recorded pedals (#222)

PR-1 preserves physical key durations while separately recording validated v1
binary control history. PR-2 requires deterministic MIDI CC/channel ordering and
press identities. PR-3 requires bounded session-scoped replay, emergency silence,
legacy compatibility and documented discontinuity restoration. These extend
PD-3 beyond its original live-only disclosure. Scope and limits are specified
in [the control contract](pedal_recording_followup.md); verification maps PR-01
through PR-05. Physical latency targets remain unchanged.

## Standard piano pitch range (#262)

Browser audio covers A0–C8 (MIDI 21–108) for accepted live events and recording
playback, with ten simultaneous voices. The camera-free Audio check supports
individual keys, endpoints, a chromatic sweep and a chord spanning the range.
The printed keyboard retains its separate 1–3 octave scope. Full-range audio
verification covers production graph output and pitch at 44.1, 48 and 96 kHz,
with listening and physical latency tracked separately.

## Shared replay recommendations (#290)

Shared-song playback records a best-effort popularity count after 30 seconds
of active listening, or half the duration for a shorter song. The Shared tab
recommends songs at least 10 seconds long by this count, then fills remaining
positions with shorter songs ordered newest first. Private recordings and
live note dispatch do not use this network path. Six-summary server pages,
simple recommendation offsets and one submission per playback attempt keep
the implementation bounded. No automatic retries or per-attempt database rows
are in scope. See [database behavior and limitations](supabase.md#qualifying-replays-and-recommendations-290)
and REPLAY-01 through REPLAY-05 in the verification inventory.
### Key contact targets (#278, #322)

Requirements 1.2, 2.1 and 3.2 cover the full-width hatched rectangles on the
one- to three-octave printed layouts. The browser projects the rectangles
and uses them to filter Vision-confirmed anchors and matching fingertips.
The visible key fills on an accepted press and the fingertip has a separate
marker. Synthetic projection, worker delivery and PDF tests precede real-paper
alignment and paired accuracy and onset measurements.

Requirement 2.4 includes an onset velocity estimated from MediaPipe hand
landmarks. Vision confirms the key press. Audio and MIDI capture use the
MediaPipe estimate or a fixed default on the confirmed press frame. Physical dynamic range and reliability
across camera angles remain verification targets.
