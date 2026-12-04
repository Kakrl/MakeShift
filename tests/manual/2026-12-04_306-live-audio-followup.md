# Manual Test Report — Live audio, playback and recovery, #306

## Summary

| Field | Value |
| :--- | :--- |
| Test cases | 1.2.1, 2.1.2, 2.2.1, 2.2.3, 2.3.1–2.3.2, 2.4.2, VOL-04, PB-1.5, PD-03, PR-05, METER-04, CI-04, REC-04 |
| Requirements | 1.2, 2.1–2.4, 3.2, 4.1, VOL-1, PD-1/2/3, PR-1/2/3, CI-1/2 |
| Level | System |
| Tester | Carl Xu supplied the physical take and same-take MIDI. Codex reviewed both. |
| Date reviewed | 2026-12-04 |
| Commit / branch tested | The capture's deployed revision and URL were not established. |
| Overall result | Partial. Initial count-in and representative live input gating, volume response, pedal export, audible preview playback and tab-return recovery were observed. |
| Linked issue | [#306](https://github.com/Kakrl/MakeShift/issues/306) |

## Objective

Observe live camera playing, control changes, recording playback and a tab
switch on one physical setup. Compare the capture against its MIDI export.

## Environment

| Item | Value |
| :--- | :--- |
| Video and sound capture | 210.775 s MOV, 1920×1080 H.264, 12631 video frames at approximately 60 FPS, stereo AAC at 48 kHz |
| Layout and lighting | One printed single-octave sheet on a desk with visible supplemental lighting. The capture camera alternates between the paper and the display. |
| App environment | MakeShift Home in a desktop browser on Windows. Browser version, webcam mode, physical output device and recorder gain were not documented. |
| Clock | Phone video and microphone tracks are in the same file. An independently calibrated A/V offset was unavailable. |

## Preconditions

The camera preview is already active at the start. The supplied MIDI is the
export from the take being recorded and previewed in the video. This recording
follows the [earlier physical pilot](2026-12-03_306-pilot-capture.md).

## Test Data

Review used PyAV timestamps and frames, mido to parse the MIDI, and NumPy to
compare pitch-related microphone energy and align representative MIDI events
with both the live and replay passages. Source files remain local.

## Steps and Results

| Video time | Action and expected result | Observed result | Status |
| :--- | :--- | :--- | :--- |
| 2.70–7.5 s | Start recording. During count-in, touch the sheet. Only fresh input after the beats should be accepted. | Four audible clicks, near 2.70, 3.58, 4.58 and 5.58 s, with an accented first beat and the on-screen countdown. The finger is down near 4.1 and 5.3 s. No matching piano attack was identified during those contacts. The first aligned saved note is around 7.2 s, after the count-in. | Pass for initial audible count-in and the observed piano contacts. Pedal gating, Resume and the meter matrix are unverified. |
| 7–31 s and 37–51 s | Play live notes before and after changing the volume. Audible piano should follow the setting. | The slider shows 200% near 34 s and 67% near 36 s. Repeated B3 notes have lower recorded levels in the lower-setting passage. The slider returns to the upper endpoint around 54–55 s and the later live passage is audible. | Partial. Live volume response observed. Mute, fixed mic placement, playback volume adjustment and loopback were not verified in this take. |
| 55–86 s | Exercise sustain, soft and sostenuto. Changes should be recorded and notes should close. | The controls and separate pedal changes are visible. Export contains the three on/off control sequences. A B3 played under sustain has a tonal tail after MIDI note-off in both live and preview audio. | Pass for the observed export controls and representative retained output. Full pedal semantics and independent importer behavior remain partial. |
| 91–177 s | Stop and preview the same take. The player should play the recording to the end. | The 1:23 piano roll opens in the post-stop **Keep this recording?** dialog. Playhead progresses from zero to about 1:22 with audible output. Representative G3, F3 and E3 events recur in order in the live recording and preview. | Pass for audible post-stop preview playback. Library reopening, pause/resume and seeking were not demonstrated. |
| 198–208 s | Play, switch away and return, then make a fresh press. The app should resume audio for fresh input without replaying the old note on tab return. | G3 harmonics before the switch, another tab visible around 200.0 s, Home visible again around 200.5 s. The old G3 harmonics are absent around the switch and return. New finger approaches produce G3 harmonics around 206–208 s. | Pass for fresh sound after the observed tab return. The old note had already decayed by the switch, so interruption-driven cutoff was not isolated. |

## Measurements

- MIDI timeline 82.719 s, 4/4 at 60 quarter-note BPM, 128 ticks per
  quarter note. All 128 attacks had matching releases, with seven MIDI
  pitches, velocities 38–121, five paired and two triple simultaneous
  onsets. This export contains natural pitches only. The earlier pilot
  includes black-key pitches.
- Pedal state changes in MIDI time: sustain (CC64) on at 49.547 s and
  off at 69.359 s, soft (CC67) on at 70.125 s and off at 82.719 s,
  sostenuto (CC66) on at 70.867 s and off at 82.102 s. These global
  transitions use values 0/127 across 15 melodic channels. Some repeated
  sostenuto messages reapply state to individual export channels.
- Estimated MIDI-to-video alignment is approximately +6.6 s for live
  playing and +93.6 s for preview. These are alignment offsets for pitch
  comparisons. They are not press-to-sound delays.
- Compared only B3 events lasting over 140 ms with exported velocity 57.
  A 75 ms Hann-windowed measurement over the first four B3 harmonics
  gave median microphone levels of −48.4 dBFS before the volume reduction
  (five strikes) and −55.3 dBFS at the lower setting (three strikes).
  The roughly 7 dB difference is descriptive. The phone moved between
  passages, so this is not a calibrated gain measurement.
- For the selected sustained B3, MIDI note-off occurs at 53.320 s while
  sustain remains on. B3 harmonics were still identifiable about 250 ms
  after aligned note-off in both live and replay microphone audio. This
  spot check does not measure the decay in an otherwise identical
  pedal-off control.

## Evidence

Derived observations only. The video, MIDI, audio extraction and cropped
frames were kept local. See the [verification inventory](../verification_test_inventory.md)
and [PR #326](https://github.com/Kakrl/MakeShift/pull/326).

## Deviations and Observations

- The 60 FPS video improved contact visibility, but no independently
  calibrated onset error or set of labeled matched trials was available
  for the under-50 ms distribution. No physical threshold result is reported.
- This take changes gain and camera placement and does not identify ten
  slow/normal/fast triplets at a fixed pitch and gain. It adds acoustic
  volume evidence, while the separate ten-trial dynamics check remains open.
- Post-stop preview ran nearly to its displayed end. The clip does not
  establish exact worklet deadlines, dropout rates or structured
  full-register listening. Before the recovery segment, Home also shows
  a scan retry message. The cause was not reconstructed from the clip.

## Defects Raised

None from this take. The backgrounded recording-save behavior mentioned by
the tester was not exercised on an active recording in this capture.

## Sign-off

| Role | Name | Date |
| :--- | :--- | :--- |
| Evidence review | Codex | 2026-12-04 |
| Hardware verification and team review | Pending | — |
