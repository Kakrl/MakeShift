# Browser Architecture RVTM Addendum

This version-controlled addendum reconciles [issue #85](https://github.com/Kakrl/MakeShift/issues/85)
with the existing requirement IDs in the
[verification inventory](../tests/verification_test_inventory.md).
Read alongside the [SDP](sdp.md), archived V&V/design PDFs and linked planning
documents. It records the browser-runtime interpretation; it does not claim to
edit the external documents or replace unrelated requirements.

## Scope interpretation and traceability

Requirement IDs and numerical targets are preserved. Server-to-browser audio
transport is replaced by local browser event delivery and AudioWorklet playback.
Native tests remain native evidence and cannot prove browser integration.

| Requirement | Browser interpretation | Existing test IDs / delivery |
| :--- | :--- | :--- |
| 1.1, 6.2 | Validated versioned calibration with compatibility/invalidation and guided recovery | 1.1.1–1.1.4, 6.2.1–6.2.2; #87, #8, #24 |
| 1.2, 1.3 | Consistent octave/layout configuration and browser MIDI pitch mapping | 1.2.1–1.2.2, 1.3.1; #36, #25, #76 |
| 2.1 | Intentional press/release detection routed through shared browser events | 2.1.1–2.1.2; #34, #29, #39, #86, #28 |
| 2.2 | Local synthesis, volume and velocity, up to ten voices and release behavior | 2.2.1–2.2.3; #35, #27, #28. Native 2.2.4–2.2.12 retain separate evidence |
| 2.3 | Under 50 ms physical press to audible output; bounded frames and local events | 2.3.1 physical verification remains planned; #30 delivers estimation only (2.3.7); #38 software stages (2.3.2), #37 bounded frames. Native 2.3.3–2.3.5 remain native only |
| 2.4 | Timestamp-aware velocity estimation and browser amplitude response | 2.4.1–2.4.2; #34, #35 |
| 3.2 | Feedback consumes the same press/session state as audio and recording | 3.2.1–3.2.2; #28, #24, #88 |
| 3.1, packaging checkpoint | About shows the installed build's product version. The release tag and build package identify that same version and source revision | 3.1.5, REL-01, REL-02; #330 |
| 4.1, 4.2 | Browser MIDI recording lifecycle and actual export | 4.1.1–4.1.7, 4.2.1–4.2.3; #88, #65, #319. Seeded recorder/export and browser-process restart persistence passed locally; physical recording/save and intentional chord import remain pending |
| 5.1, 5.2 | Browser-only playing, HTTPS assets and permissions; no per-note network dependency | 5.1.1, 5.2.1–5.2.3; #89 |
| 5.3 | Application/model readiness measured separately from warm note latency | 5.3.1; #89, #38 |

Calibration guidance is four steps: setup, lighting, paper alignment and five-
position depth capture. The separate hover countdown/sample is removed because
runtime contact logic does not consume it; complete hand detection remains
required at each depth position. The validator accepts legacy records with an
optional hover sample and newly saved records omit it.

This addendum is planning, not execution evidence. Existing owners, test IDs,
implementation status, CI status and historical run links stay distinct.
Implementation PRs must extend appropriate rows and add newly numbered tests
where coverage is missing, including session resets, worklet voices, event clocks
and worker overload. Do not claim those tests already exist.

## #306 completion scope

Issue #306 verifies representative acoustic note delivery and MIDI export,
live volume, pedal recording, audible preview playback, initial count-in,
and tab-return recovery. Its browser checks cover sampled audio output,
volume routing, device readiness, and software diagnostics. The
[verification results](../tests/manual/2026-12-03_306-browser-audio.md#306-completion-scope)
link the recordings, browser runs, and qualitative listening reports.

## Measurement rules

### Piano timbre extension (#175)

PT-1 expands requirement 2.2 with decaying amplitude, independent cutoff and
bounded evolving partials. PT-01 covers offline production-default envelopes,
spectra, pitch, anti-aliasing, continuity, filter stability and voice safety.
Existing 2.2.2/13/14/17 retain explicit legacy-baseline regression coverage;
2.2.16 exercises the new default in a production browser. PT-02 is a paired
synchronous browser DSP benchmark, not a real-time deadline result. PT-03
records a qualitative listening check. Carl Xu owns these three tests.
The proposed worklet gate requires warmed p99 below half the actual quantum
duration and no observed deadline misses/dropouts during sustained live-CV
stress, with maximum, counts, duration, hardware and instrumentation limits.
That gate remains unverified until measured in the actual worklet context.
Physical latency 2.3.1 must include attack and a stated audible-onset threshold;
report p50/p95/max, fraction at or above 50 ms, uncertainty, startup/warm and
camera/output conditions against baseline. The under-50 ms target and 2.4.2
dynamics criterion remain unchanged. No reference recordings are bundled;
reference licensing/listening verification remains pending.

Issue #30's revised scope requires reproducible software estimation, explicit
unknowns/assumptions and sensitivity analysis, with no physical manual test as
a completion prerequisite. Its published baseline simulation yields a 47.67 ms
mean and 63.83 ms p95 at 30 FPS under specified timing assumptions; regression
checks preserve both results and threshold exceedances. [Estimator verification](latency_estimation.md)
maps separately to 2.3.7. Physical verification rules below still apply to
requirement 2.3 and test 2.3.1; estimates cannot substitute for that evidence.

- Preserve the under-3% combined false-positive/false-negative target for 2.1.1.
  #39 must define the denominator, ground-truth matching and tolerances before
  tuning. Report scenario-level wrong notes, duplicates, missed releases, stuck
  notes and chords in addition to the aggregate. Keep held-out data separate.
- Preserve the under-50 ms physical latency target for 2.3.1. Report distributions
  and fraction over the target; do not redefine compliance as an average or p95
  without an explicit requirements change.
- Capture a physical reference and output audio on a shared/calibrated timeline,
  document onset detection and uncertainty, and distinguish software estimates.
  A manual stopwatch is not adequate evidence at this scale.
- Record browser, device, frame rate/resolution, output device, sample count,
  p50/p95 and maximum. Separate startup/warm playback and Bluetooth/baseline.
- Keep the existing dynamics criterion in 2.4.2 (fast presses more than 5 dB
  louder than slow presses over ten trials). Velocity implementation does not
  silently weaken it.
- Supported configurations and inability to meet targets must be explicit.
  No test is marked passed based on an architectural choice.

## Octave layouts (#36)

Requirements 1.2/1.3 retain the one-to-three-octave scope. Starting-note semantics
for the printed C-root white-key pipeline are explicit: the leftmost C maps to
the selected C octave, with the shared final C included once. Black-key
geometry, collision selection and chromatic pitch mapping are implemented;
automated integration and physical verification remain pending (see
[the black-key plan](black_keys_plan.md)). Available starts are bounded so all
emitted notes are MIDI 0–127. Home's **Octaves** controls both the playable
range and the expected printed geometry. Select the count on the assembled
sheet. The single control, legacy preference handling and MIDI bounds are
covered by 1.2.2 and 1.2.5.

#288 places **Lowest C** on Home. Pitch changes preserve calibration and the live
Vision reference. Audio, feedback and new recordings follow the selected range.
Count-in and recordings lock the control, and saved takes retain their pitches.
Verification is mapped to 1.2.2, 1.2.4, 1.3.1 and 4.1.2.

Inventory 1.2.1 and 1.3.1 now cover every supported white-key/start combination
through production DSP offline rendering, audio dispatch, recorder and feedback.
Geometry fixtures check actual-size assembly proportions and matching hit regions.
The physical 1.2.2 workflow remains partially verified: jsdom and production
Chromium checks cover warning/override, persistence and invalidation, while
printer/camera/audible checks remain pending in the manual report. Calibration
6.2.3 follows the three-step Vision setup wizard with explicit empty reference capture and validates
save-before-navigation, replacing #162's expected failures. Software results establish
neither physical contact accuracy nor sensor-to-sound latency.

Issue #236 adds a same-origin ZIP download of the starter and extension PDFs
from the home screen and Tutorial. [Inventory SHEET-02](../tests/verification_test_inventory.md#piano-sheet-download-236)
covers the browser download.

## Recording playback extension (#130)

PB-1: play an existing recording at 0.25x–4x speed with pause, seek, stop, and
cleanup on audio interruption or tab hide. Playback resumes on explicit Play.
Audio dispatch is independent of React rendering.
The timeline supplies position to future piano-tiles views; their visuals/scoring
remain #131/#132. Existing live-CV accuracy/latency requirements are unchanged.

Inventory PB-1.1–PB-1.8 maps timing, lifecycle, input validation, delayed callbacks,
and production audio-owner integration. PB-1.7 measures worklet delivery
under a controlled stall and PB-1.8 verifies the interruption policy in a browser.
The [local procedure and evidence](../tests/README.md#recording-playback-under-main-thread-load-issue-258)
record the timing proposal and the limits of digital measurement. Acoustic
playback and physical live-press latency have separate evidence requirements.

## Sampled piano and register balance (#210)

Requirement 2.2 now uses a locally preloaded stereo Salamander piano as the live
default (#210), replacing procedural modal timbre. Related 2.4 keeps the existing
velocity exponent and shared/MIDI event contract. The live motion mapping now
reaches full velocity at 4 rather than 8 palm lengths/s, retaining the 0.5
noise floor and soft 0.2 fallback; newly captured velocities rise accordingly,
while saved takes retain their values. Register tuning
uses RMS-normalized recordings and a bounded +6 dB bass curve selected through
user listening; it is not a new universal equal-loudness or acoustic SPL claim.
A uniform +6 dB output boost preserves that balance, with a fixed 0.95 output
ceiling for exceptional overloads. SP-01 checks the gain ratio for all MIDI
pitches; SP-02 checks the ceiling and sampled pedal lifecycle after merging #176.
One recorded dynamic layer is in scope; further layers, pedal resonance and
release-noise modeling remain separate. Native reference requirements remain.

Inventory SP-01 maps sample preparation/PCM/assets and loader paths; SP-02 maps
rendering/pitch/velocity/lifecycle and six-rate headroom; 2.2.15 maps owner
loading/cancellation/recovery, and 2.2.16 maps real decoded assets and offline
browser graph checks. SP-03 records qualitative prototype acceptance at +6 dB
and the production listening/device gaps. Historical PT-01/PT-02 and legacy
results retain their original renderer scope. Under-50 ms physical latency and
hardware distortion verification are still pending; preload time and memory
are reported separately. See [the production audio contract](browser_audio.md#sampled-production-piano-and-register-balance-210).

## Document maintenance

For this browser transition, use this addendum with the inventory as the
repository's RVTM update. External planning documents linked by sdp.md remain
historical sources; their remote contents are not changed by this PR.
Future edits to those documents should incorporate this addendum and retain
requirement IDs. Threshold or scope changes require SDP/RVTM updates and test
mappings under AGENTS.md.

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

## Pedal scope (#176)

| Requirement | Scope | Verification | Owner | Status |
| :--- | :--- | :--- | :--- | :--- |
| PD-1 / 2.2, 2.4 | Binary sustain, press-identity sostenuto, soft strikes, bounded lifetime/stealing, ordered session control | PD-01, PD-04, PD-03 | Carl Xu | Deterministic fixtures implemented; manual pedal functionality pass reported 2026-10-23; detailed device/performance evidence pending |
| PD-2 | Four accessible live switches; Hold/Toggle bindings, persistence/conflicts, focus and clear-all suppression | PD-02, PD-03 | Jadden Picardal (UI), Harry Deng (bindings) | Automated UI/state tests implemented; manual functionality/programming pass reported 2026-10-23; specific hardware and recovery scenarios pending |
| PD-3 | Preserve physical MIDI durations with separately recorded controls | PD-02, PD-03, PR-01, PR-02 | Harry Deng | #222 implements v1 controls; hardware/importer verification pending |

Software render/dispatch results do not establish requirement 2.3's physical
latency. Real device/CV tests must report p50/p95/max, fraction >=50 ms, onset
method, uncertainty, sample rate and complete hardware/browser metadata.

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

## Official address and impersonation (#199)

SEC-1 adds a security process requirement alongside 5.2: user-facing links use
one official HTTPS address, a named owner runs periodic lookalike checks, and a
documented procedure covers evidence, provider/registrar reports and official
warnings. HTTPS (5.2) protects the connection but does not prove site identity,
and checks cannot prevent a separate-domain impersonator. Mapped tests SEC-01
and SEC-02. Carl Xu confirmed the address and accepted the primary monitoring
role. Jadden Picardal accepted the backup role. See
[the procedure](deployment.md#official-address-and-impersonation-response-199).

## Piano output volume (#228)

VOL-1 refines 2.2/2.4 with a keyboard-accessible, persisted mute-to-louder
volume control shared by live notes and recording playback. Smooth gain and
post-render compression preserve note data, register balance and velocity
data while controlling peaks. #315 maps 50% to unity and 100% to twice the
signal before peak protection and compression. Loud A4 shares the strongest
camera strike velocity and uses the same sampled-piano gain curve. #346
adds a 2× gain increase over the preceding piano build. Master volume
scales the mix and recorded velocities retain their original values.
VOL-01 covers UI/storage, VOL-02 owner routing
and lifecycle, VOL-03 decoded PCM/keyboard verification, and VOL-04 speaker and
headphone listening. No physical latency or acoustic distortion pass is implied
by digital output. See [implementation and limits](browser_audio.md#piano-volume-228).

## Ordered recorded controls (#222)

| Requirement | Behavior | Verification | Owner | Status |
| :--- | :--- | :--- | :--- | :--- |
| PR-1 | Physical note durations; validated, versioned effective pedal ordering and legacy storage | PR-01, PR-04 | Harry Deng | Automated; Actions pending |
| PR-2 | Binary CC64/66/67, isolated repeated-pitch channels, deterministic physical edges and ten-voice policy | PR-02, PR-05 | Harry Deng | Byte parsing automated; external MIDI import pending |
| PR-3 | Bounded replay, capture/strike semantics, pause/seek/stop/interruption silence and generation rejection | PR-03, PR-05 | Carl Xu | Automated checks and general localhost functional confirmation (PR-05); detailed hardware/scenario checks pending |

See [contract](pedal_recording_followup.md). Seeking into released retained voices
leaves them silent; only spanning physical presses rearticulate. No physical
accuracy, hardware compatibility or latency compliance is claimed.

## Standard piano pitch range (#262)

Requirement 2.2 covers 88 browser audio pitches (MIDI 21–108) at 44.1, 48
and 96 kHz for the accepted live and recording-playback event paths.
[Inventory](../tests/verification_test_inventory.md) cases 2.2.16 and SP-02
cover production-worklet output and sampler safety. PB-1.5 checks endpoint
delivery through the recording timeline and audio owner. SP-03 covers
subjective listening on a physical output device. The ten-voice limit,
printed-keyboard range and physical latency measurement are separate.

## Shared replay recommendations (#290)

REPLAY-1: count shared playback once per normal attempt after 30 seconds of
active wall-clock listening, or half the duration for songs shorter than 30
seconds; round fractional thresholds up. Exclude paused/loading/interrupted
time and skipped positions, preserve accumulation across pause and seek, and
reset on another playback attempt. Zero-duration songs do not qualify.
REPLAY-2: default Shared to Most replays, rank songs of at least 10 seconds by
count with newest/ID ties, then shorter songs by newest/ID without replay rank.
Keep existing filters and alternate sorts, My recordings defaults, six-item
server paging and private playback. Existing rows begin at zero; stored notes
are preserved. Counts are best effort with no automatic retries or claim of
fraud resistance. See [the contract](supabase.md#qualifying-replays-and-recommendations-290)
and inventory REPLAY-01 through REPLAY-05 for simulated, SQL and browser
coverage; hosted database execution remains separate from local verification.

## Inactive shared recording cleanup (#289)

RETAIN-1: delete a shared recording once its latest qualifying replay
(REPLAY-1), or its upload when it has none, is more than 30 days old.
Recordings that existed before the policy get a full 30 days from its
introduction. Cleanup is scheduled, safe to rerun, rechecks eligibility while
deleting so a concurrent replay keeps the recording, and logs each run.
Browser-local takes are untouched. RETAIN-2: both share forms state the 30-day
rule before sharing, and a removed song's link shows "Song not found" with
that rule. See [the contract](supabase.md#inactive-recording-cleanup-289) and
inventory RETAIN-01 and RETAIN-02; hosted scheduling remains unverified.
## Vision-only frontend calibration and replay (#297)

Requirements 1.1/6.2 retain validated calibration and recovery, now using a
three-step Vision setup flow and version 2 camera/layout/geometry record.
Hand-depth capture is removed; saved setup never restores a worker reference.
Requirements 2.1/2.4 retain intentional contact and dynamics targets. The
#346 integration matches Vision-confirmed contact to timestamped MediaPipe
motion that is already available. When
**Velocity** is on and no MediaPipe estimate is usable, velocity falls
back to 0.42. When it is off, each new camera note uses 1.0 for audio and MIDI
(2.4.1). See
[the velocity contract](cv_wasm.md#frontend-worker-integration) and MP-VEL-01 through
MP-VEL-03. Physical soft/fast separation and latency remain pending (2.4.2,
2.3). Replay uses explicit
empty reference frames and chromatic labels, and rejects old sidecars until
reviewed/migrated. Coverage maps to existing 1.1.2, 1.1.4, 1.1.6, 6.2.1,
6.2.2, CV-VIDEO-01 and VISION-REPLAY-01 rows. Historical legacy tests are retired
in the inventory; physical accuracy and latency verification remain pending.

## Key contact targets (#278, #322)

| Requirements | Acceptance | Verification |
| :--- | :--- | :--- |
| 1.2 | Full-width hatched white and black rectangles match the calibrated overlay for one, two and three octaves, including seam Cs. | TIP-01, SHEET-01, TIP-03 |
| 2.1, 2.3 | An onset requires Vision contact and a matched fingertip and anchor in the same rectangle. Moving off releases the note. Simultaneous contacts can play chords. | TIP-01, VISION-TRANSPORT-01, TIP-03 |
| 2.5 | Compare false triggers, misses, wrong notes and observed onset differences across rectangle, previous square and optional full-key regions under matched conditions. | TIP-02, TIP-03 |
| 3.2 | Live feedback highlights the full visible key and draws its accepted fingertip in a contrasting color. Both clear on release or lost tracking. | TIP-01, VISION-BROWSER-01, TIP-03 |
