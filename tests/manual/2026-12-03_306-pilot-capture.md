# Manual Test Report — Physical playing and MIDI pilot, #306

## Summary

| Field | Value |
| :--- | :--- |
| Test cases | 1.2.1, 1.3.1, 2.1.2, 2.2.3, 2.3.1, 2.4.2, VISION-BROWSER-01 |
| Requirements | 1.2, 1.3, 2.1–2.4 |
| Level | System pilot |
| Tester | Carl Xu supplied the recording and its exported MIDI. Codex reviewed the evidence. |
| Date reviewed | 2026-12-03 |
| Commit / branch tested | The capture's deployed revision and URL were not supplied. |
| Overall result | PARTIAL. Physical playing, acoustic pitch spot checks and the MIDI export were observed. Target measurements remain pending. |
| Linked issue | [#306](https://github.com/Kakrl/MakeShift/issues/306) |

## Objective

Check whether one physical playing take can supply evidence of note delivery,
MIDI export, physical onset timing and dynamics.

## Environment

| Item | Value |
| :--- | :--- |
| Capture | 39.0067 s MOV, 1920×1080 H.264, 1170 video frames at approximately 30 FPS, stereo AAC at 48 kHz |
| Test setup | Side-on view of a printed keyboard and player’s hand. The exact app layout and starting pitch were not supplied. The app’s feedback and controls are outside the legible portion of the frame. |
| Browser, CV camera and audio output | Device, browser, CV camera settings, output model, placement and gain were not supplied. The 30 FPS figure describes the evidence camera. |
| Audio/video alignment | Both tracks are in the original file. No independent A/V offset calibration or silent-tap control was supplied. |

## Preconditions

The tester supplied a video of the interaction and identified the MIDI as an
export from that run. An intended note sequence and individual trial labels
were unavailable. The source media and exported MIDI are retained by the tester.

## Test Data

Review used PyAV for stream decoding and presentation timestamps, mido for
MIDI parsing, and NumPy for audio spectra. Times below are measured from the
start of their respective files.

## Steps and Results

| # | Action | Expected result | Actual result | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Inspect the recording and parse the MIDI event stream. | Key playing visible; exported attacks have matching releases. | Physical single-finger and multi-finger playing is visible. The MIDI has 96 matched note-on/off pairs with zero unmatched edges. | PASS for these pilot checks |
| 2 | Compare representative isolated pitches against the soundtrack. | The soundtrack contains the MIDI pitches at the corresponding point in the take. | The first G3 and two E3 notes have prominent pitch components in the aligned audio. C4 also matches a later isolated window. The final MIDI onset contains C3/E3/G3. The corresponding soundtrack window contains strong C3/E3 components; G3 was not independently verified in the mix. | PARTIAL |
| 3 | Check black-key, release and feedback coverage. | Intended physical notes, releases and visible highlights can be matched across the take. | C♯3 and D♯3 appear in the MIDI. Exact intended key labels and highlights could not be read, and overlapping acoustic releases were not scored. | PARTIAL |
| 4 | Inspect one isolated press for physical timing. | A known contact edge and identifiable audio onset support a bounded delay. | The video gives a rough contact interval for a representative E3 press. No calibrated onset uncertainty or distribution can be established. | PARTIAL |
| 5 | Check evidence for dynamics, pedals, count-in, recovery and listening. | Labeled speed groups, multiple playback scenarios and independently identifiable controls. | The MIDI has a velocity range but no control-change events. The clip does not identify fixed-gain speed groups, count-ins, interruption/recovery or a replay/listening procedure. | PENDING |

## Measurements

- MIDI format 0, 128 ticks per quarter note, 60 BPM tempo metadata, 4/4,
  28.695 s timeline. 96 paired notes across ten pitches. Recorded velocity
  ranged from 38 to 121. Five C♯3 and three D♯3 notes were present.
- Four pairs and two triples share a MIDI onset timestamp. The final
  C3/E3/G3 onset is at MIDI time 27.555 s. There are 25 MIDI notes shorter
  than 50 ms. The short events cannot be classified as intended strikes or
  extra detections from this evidence.
- Approximate video-to-MIDI alignment was 6.42 s. The estimate came from
  comparing harmonic energy with MIDI timing across isolated notes. Spot
  checks used Hann-windowed spectra around the notes listed below. This
  alignment places MIDI events in the capture for comparison.

| MIDI event | MIDI onset | Audio window in video | Observed pitch components |
| :--- | ---: | :--- | :--- |
| G3 | 0.125 s | 6.63–6.83 s | 391.8 and 587.4 Hz, close to the second and third harmonics of G3 |
| E3 | 2.195 s | 8.65–8.85 s | 164.8, 328.9 and 493.7 Hz |
| E3 | 2.867 s | 9.35–9.55 s | 165.5, 328.9 and 494.4 Hz |
| C4 | 19.828 s | 26.30–26.55 s | 261.5 and 522.9 Hz |

For the first E3 spot check, frame inspection places plausible contact around
8.50–8.57 s. E3 harmonic energy rose near 8.60 s using a 40 ms centered analysis
window with 5 ms steps. At 30 FPS each video frame spans about 33 ms. Contact
ambiguity, unmeasured A/V skew, and the audio window prevent a defensible
individual latency classification at 50 ms. No latency percentile or
pass/fail result is reported.

## Evidence

Only derived results are included here. The user’s original video, frame
extractions, audio track and MIDI remain local. For capture requirements see
the [physical timing procedure](2026-12-03_306-browser-audio.md#physical-latency-and-dynamics-capture).

## Deviations and Observations

The pilot supports basic acoustic delivery and same-take MIDI export for
representative notes. For the next measurement, isolate one clearly labeled key
in a tight side view and record synchronized contact and speaker sound at a
verified higher frame rate or through a shared two-channel capture. Include
screen evidence for feedback, count-in and recovery, and separate labeled
slow/normal/fast groups for dynamics.

## Defects Raised

None. Short MIDI events require labeled physical inputs before classifying a defect.

## Sign-off

| Role | Name | Date |
| :--- | :--- | :--- |
| Evidence review | Codex | 2026-12-03 |
| Hardware verification and team review | Pending | — |
