# Manual Test Report — Physical playing and MIDI pilot, #306

## Summary

| Field | Value |
| :--- | :--- |
| Test cases | 1.2.1, 1.3.1, 2.1.2, 2.2.3, 2.3.1, 2.4.2, VISION-BROWSER-01, METER-04, CI-04 |
| Requirements | 1.2, 1.3, 2.1–2.4 |
| Level | System pilot |
| Tester | Carl Xu |
| Date reviewed | 2026-12-03 |
| Commit / branch tested | The capture's deployed revision and URL were not supplied. |
| Overall result | Pilot reviewed. The recording shows physical playing, representative acoustic pitch matches, and a MIDI export. [#306 verification results](2026-12-03_306-browser-audio.md#306-completion-scope) |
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

Carl Xu supplied the recording and its exported MIDI. Codex analyzed the
evidence with PyAV for stream decoding and presentation timestamps, mido for
MIDI parsing, and NumPy for audio spectra. Times below are measured from
the start of their respective files.

## Steps and Results

| # | Action | Expected result | Actual result | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Inspect the recording and parse the MIDI event stream. | Key playing visible; exported attacks have matching releases. | Physical single-finger and multi-finger playing is visible. The MIDI has 96 matched note-on/off pairs with zero unmatched edges. | PASS for these pilot checks |
| 2 | Compare representative isolated pitches against the soundtrack. | The soundtrack contains the MIDI pitches at the corresponding point in the take. | The first G3 and two E3 notes have prominent pitch components in the aligned audio. C4 also matches a later isolated window. The final MIDI onset contains C3/E3/G3. The corresponding soundtrack window contains strong C3/E3 components; G3 was not independently verified in the mix. | PARTIAL |
| 3 | Check representative black-key output and release coverage. | The export and microphone track contain the same black-key pitch and MIDI presses have releases. | C♯3 and D♯3 appear in the MIDI. C♯3 is identified in microphone audio near 13.64–13.96 s. Exact intended key labels and highlights could not be read. | PASS for representative acoustic pitch and MIDI pairing |
| 4 | Inspect one isolated press for physical timing. | A known contact edge and identifiable audio onset support a bounded delay. | The video gives a rough contact interval for a representative E3 press. No calibrated onset uncertainty or distribution can be established. | PARTIAL |
| 5 | Check evidence for dynamics, pedals, count-in, recovery and listening. | Labeled speed groups, multiple playback scenarios and independently identifiable controls. | Frame timing supports two faster approaches and one slower approach. Four opening audio pulses match the count-in. The MIDI has no control-change events, and recovery and replay could not be identified. | PARTIAL |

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
| C♯3 | 6.844 s | 13.64–13.96 s | Energy near 277, 416 and 554 Hz, consistent with harmonics 2–4 of MIDI 49. The same bands dominate over the adjacent pitches in this window. |

For the first E3 spot check, frame inspection places plausible contact around
8.50–8.57 s. E3 harmonic energy rose near 8.60 s using a 40 ms centered analysis
window with 5 ms steps. At 30 FPS each video frame spans about 33 ms. Contact
ambiguity, unmeasured A/V skew, and the audio window prevent a defensible
individual latency classification at 50 ms. No latency percentile or
pass/fail result is reported.

### Inferred timeline

Times in this table are video times. Movement labels are visual
interpretations. Pitches come from the approximately aligned MIDI unless
an audio match is stated. The counts group MIDI attacks by estimated
video time and cannot serve as counts of intentional physical presses.

| Video time | Visual label | MIDI and audio evidence |
| :--- | :--- | :--- |
| 0.0–5.4 s | Mouse interaction, then hands away from the sheet | Four opening count-in clicks from about 2.37 to 5.33 s. No aligned MIDI notes. The app state is unreadable. |
| 5.4–6.3 s | Hand approaches and hovers over the sheet | No aligned MIDI attack in this interval. |
| 6.3–8.4 s | Two press/hold/lift sequences, with a single finger clearly extended on the second | Two G3 onsets near 6.55 and 7.66 s, held about 648 and 586 ms in MIDI. G3 harmonics match the first. |
| 8.4–10.1 s | Repeated single-finger strikes with visible lifts between presses | Three E3 onsets near 8.62, 9.29 and 9.82 s, followed by the first short D♯3 event. The first two E3 pitches match the audio. |
| 10.1–15.8 s | Single-finger taps, brief holds and repositioning around the printed black-key strips | 29 MIDI attacks include C♯3 and D♯3 amid short neighboring white-key events. The view cannot resolve each intended key or distinguish every lift from a tracking retrigger. |
| 15.8–19.0 s | Transition to multiple fingers, with staggered taps and lifts | 14 attacks, including synchronized C3/E3 near 17.12 s and E3/G3 near 18.92 s. |
| 19.0–26.0 s | Repeated multi-finger presses and holds | 19 attacks. Several pitches overlap, including a held D3/F3 pair under a short A3 near 20.0 s. |
| 26.0–32.65 s | Mixed single-finger and multi-finger presses, with a visible brief lift toward the end | 18 attacks. C4 near 26.25 s has a matching sound component. |
| 32.65–35.2 s | Two apparent chord attempts, separated by a lift, with the final chord visibly held and released | Both C3/E3/G3 groups share a MIDI onset, near 32.90 and 33.98 s. In the final group the three notes close after about 1.11–1.14 s. Ten-note listening and dropout scenarios are outside this sample. |
| 35.2–39.0 s | Hand leaves the sheet and returns to the mouse | No further aligned MIDI attacks. E3-band audio returned close to the pre-playing background by the 35.3–35.8 s analysis window. The exact app action is unclear. |

### Exploratory level comparison

For the three E3 events, compare the same 65 ms microphone window starting
30 ms after each aligned MIDI onset. Sum the first four E3 harmonic
components in quadrature and express the result in dBFS relative to the
recorded digital full scale. Use the harmonic level to reduce the influence
of broadband background sound. This provides a relative level comparison
within this clip.

| Estimated video onset | Inferred label | Exported velocity | Recorded E3 harmonic level |
| ---: | :--- | ---: | ---: |
| 8.615 s | Stronger-sounding repeated strike | 121 | −52.7 dBFS |
| 9.287 s | Stronger-sounding repeated strike | 121 | −52.9 dBFS |
| 9.818 s | Weaker E3 candidate | 57 | −69.3 dBFS |

The higher-velocity windows were about 16 dB stronger in this comparison.
Moving the windows by 20 ms in either direction preserved the ordering.
The third event has weak pitch evidence and the previous E3 contributes
energy nearby. The recorder's gain was not documented. The comparison covers
three approaches and does not satisfy the ten-trial 2.4.2 criterion.

### Relative approach speed

Tracked the lowest visible fingertip pixels in a separate crop around each
approach. Interpolated the video timestamps at rows 830 and 890 of the
1920×1080 image to compare the same 60-pixel vertical band before contact.
Alternate bands (rows 825–900 and 835–885) preserved the faster/slower
ordering. The near-identical first two estimates are indistinguishable at
the source frame rate.

| Estimated MIDI onset in video | Time to cross the band | Approximate projected speed | Inferred category |
| ---: | ---: | ---: | :--- |
| 8.615 s | 56 ms | 1080 px/s | Faster |
| 9.287 s | 55 ms | 1080 px/s | Faster |
| 9.818 s | 93 ms | 640 px/s | Slower |

The first two approaches were about 1.7 times as fast as the third in the
camera projection. The third approached another position on the sheet,
although all three events appear as E3 in MIDI. These estimates describe
motion in the phone image. Physical speed in world units, speed at contact,
and a distinct normal-speed trial were not established.

### Opening count-in

Short-window spectrum checks in the microphone track found the strongest
matching pulses at approximately 2.37 s (1050 Hz) and 3.33, 4.33 and
5.33 s (820 Hz). This matches the [production metronome's accent and regular
click frequencies](../../frontend/public/audio/metronome-worklet.js) and the
exported 4/4 meter at 60 BPM. The timestamps are peak observations. The
first piano note appears around 6.55 s on the video after alignment.
The clip verifies four initial audible beats. It cannot establish input
gating because no deliberate piano or pedal press is identifiable during
those beats, and it does not show a Resume count-in.

### Observations from the pilot

| Check | What the existing recording contributes | What the capture establishes |
| :--- | :--- | :--- |
| Volume, synthesis and audible output | Isolated recorded pitches and a post-release return toward the background level | The isolated notes provide an acoustic spot check. The [live follow-up](2026-12-04_306-live-audio-followup.md) records the slider comparison. |
| Physical note delivery | Inferred taps, holds, lifts and chords, paired MIDI edges, two accidental pitches in MIDI, and representative pitch matches in the microphone track | The recording supports representative pitch matches. Highlights and intended pitches could not be read reliably. |
| Press-to-sound latency | One identifiable contact and E3-energy interval on the MOV timeline | The MOV timing supports an exploratory interval. A calibrated target measurement requires a separate setup. |
| Runtime timing and replay | Sustained multi-note playing and matched MIDI closures on the final chord | The [live follow-up](2026-12-04_306-live-audio-followup.md) records audible replay. The pilot shows live playing. |
| Physical dynamics | Same-pitch recorded level differences, corresponding MIDI velocities, and two relatively faster and one slower image-plane approach | The comparison covers three observed strikes. |
| Cold startup and readiness | Mouse interaction before playing | Separate [production browser measurements](2026-12-03_306-browser-audio.md#measurements) cover the documented emulated profile. |
| Structured listening | Recorded midrange single notes and a chord release | The pilot documents midrange audio. The [live follow-up](2026-12-04_306-live-audio-followup.md) records changes to volume and pedals and audible preview. |
| Live count-in and recovery | Four initial audible count-in beats and first piano sound after the count-in | The pilot documents initial count-in. The [live follow-up](2026-12-04_306-live-audio-followup.md) records representative piano gating and tab-return recovery. |
| Official-address monitoring | This concerns a hosting and team procedure | **Outside capture.** The [SEC-02 search and ownership record](2026-12-03_306-browser-audio.md#sec-02-initial-search) records the initial search and both role confirmations. |

## Evidence

Only derived results are included here. The user’s original video, frame
extractions, audio track and MIDI remain local. See the
[#306 completion record](2026-12-03_306-browser-audio.md#306-completion-scope)
for the assignment's evidence and scope.

## Deviations and Observations

The pilot supports representative acoustic delivery and same-take MIDI export.
The [live follow-up](2026-12-04_306-live-audio-followup.md) adds acoustic
volume, pedal recording, preview playback and tab-return recovery.

## Defects Raised

None. Short MIDI events require labeled physical inputs before classifying a defect.

## Sign-off

| Role | Name | Date |
| :--- | :--- | :--- |
| Test owner | Carl Xu | 2026-12-03 |
