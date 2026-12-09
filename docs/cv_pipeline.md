# Native finger and shadow pipeline

The clean implementation on `feature/184-finger-shadow-impl` provides one native
contact pipeline and a side-by-side live camera viewer. Start at
[`Vision::processFrame`](../backend/src/CV/Vision.cpp) for native-frame/reference
ownership, then [`Pipeline::processFrame`](../backend/src/CV/Pipeline.cpp) for
detection stage order; algorithm settings
live in [`Constants.hpp`](../backend/src/CV/Constants.hpp). Experimental pinch
settings live beside the detector in
[`PinchContact.hpp`](../backend/src/CV/PinchContact.hpp).

## Build and run

Requires CMake, a C++17 compiler, Conan 2 with a default profile
(`conan profile detect` once), and a camera for live review. OpenCV is pinned to
4.12.0, with recipe revisions in `backend/src/CV/conan.lock`. The first build may
compile dependencies. This standalone project does not require PortAudio,
nanobind, or the frontend toolchain.

From the repository root:

```sh
sh backend/run_shadow_camera.sh --camera=0 --octaves=1
# Choose --camera=1 if that is the appropriate device.
```

The left panel shows the live frame and accepted/released/unknown tip circles;
pressed keys have a translucent red fill on the live frame, using the chromatic
held-key snapshot (including retained presses). White and black keys are filled
separately with black-key priority, including the final C for 1–3 octaves. The
fill clears when the key releases or the reference resets. The right panel shows
the shadow classes from the same pipeline result without key fills. Each
active press anchor has a magenta cross and a magenta range outline in both
panels. The outline is a circle on the paper projected through the homography,
so it can appear elliptical/perspective-distorted on screen. Its **radius** is
25% of a white-key width: 5.875 mm (11.75 mm diameter). The center stays fixed
while an associated current fingertip moves; green tip circles still mark the
current fingertip. The range setting is `pressMatchKeyFraction` in `Constants.hpp`.

- **B:** request one reference check on the next frame. Before the first capture,
  clear hands and show all four markers; this confirms empty paper. Later forced
  checks obey automatic occupancy guards. Blocked checks keep the old reference
  and report the reason.
- **R:** clear reference and geometry together.
- **S:** save the currently displayed frame's raw full-resolution camera image
  (`case_<timestamp>_frame.png`) and clean analysis-resolution shadow-class image
  (`case_<timestamp>_shadows.png`) to `backend/src/CV/cases/`. Both images come
  from the same processed frame; saved images omit viewer overlays. Capture a
  reference first. The directory is created on demand, independent of the launch
  directory, and existing captures are not overwritten. Save status appears in
  the viewer and successful paths/errors are printed in the terminal. PNG writes
  run synchronously on S for quick local inspection and may briefly pause capture.
- **Q / Escape / close window:** exit and release the camera.

Keep the camera, paper, and lighting fixed. Recapture after changes. B does not
prove that the frame is empty; marker motion is not automatically monitored.
Camera dimensions or octave changes clear reference/geometry/anchors; request
capture again after the change. Automatic checks run every 10 seconds after first
capture. The viewer shows the piano key outlines and last reference-check status.
The viewer does not play notes or generate reports. Local case PNGs are ignored
by Git.

To run the automated checks after building:

```sh
ctest --test-dir build/vision --output-on-failure
```

For the core without a camera executable, after the dependency installation:

```sh
cmake -S backend/src/CV -B build/vision-core \
  -DCMAKE_TOOLCHAIN_FILE="$PWD/build/vision/conan_toolchain.cmake" \
  -DCMAKE_BUILD_TYPE=Release -DMAKESHIFT_LIVE_CAMERA=OFF
cmake --build build/vision-core --parallel 4
ctest --test-dir build/vision-core --output-on-failure
```

## Module overview

| Module | Responsibility |
| :--- | :--- |
| `Vision` | Own native RGBA preprocessing, markers and manual/timed reference policy |
| `Pipeline` | Own accepted reference/geometry revision, anchors and detection stages |
| `Constants` | Algorithm thresholds, physical dimensions, analysis and capture settings |
| `Homography`, `KeyboardGeometry` | Sheet projection, keyboard eligibility and physical press-range geometry |
| `FingerSegmentation` | Uniform positive RGB-drop seeds, frozen exterior-ring refinement |
| `Fingertips` | Connected components, supported lower envelope, plateau/lobe geometry |
| `ShadowMeasurements` | Raw luma drops, effective scores and sample availability |
| `ContactDetection` | Keyboard eligibility and selection of pinch or legacy contact flow |
| `PinchContact` | Separate experimental near-tip pinch and immediate outward-opening detector |
| `DarkShadow`, `LightShadow`, `MidShadow`, `ContactGeometry` | Internal contact rules and distal boundary geometry |
| `MarkerDetection` | ArUco acquisition within Vision, without camera/window dependencies |
| `ShadowView`, `shadow_camera` | Class rendering and desktop capture/window lifecycle, outside the core library |

`Vision::processFrame(nativeRgba, octaves)` accepts a native RGBA camera image
and owns INTER_AREA analysis resizing (longest side at most 640, no enlargement).
The viewer only captures BGR and converts it to RGBA. The inner `Pipeline` takes
matched analysis images and remains available for synthetic/parity tests.
Capture requests 1280×720 at 30 fps with buffer size one; delivery depends on the
camera/backend. There is no application frame queue. The core still allocates
per frame; physical latency is unmeasured. The camera-free Vision build requires
OpenCV objdetect/core/imgproc; highgui/videoio remain viewer-only. Versions unchanged.

### Reference policy

`Vision::setReference()` requests one attempt on the next supplied frame. There
is no automatic first capture. First capture requires four valid ArUco markers
and trusts the user's empty-paper confirmation: fingertip detection needs an
existing reference. A blocked request is consumed; request again to retry now.

After capture, check every 10 seconds using a monotonic clock. Process current
tips/retained anchors against the old reference first. Refresh requires all four
markers, no active presses, at least three seconds since the last frame with a
pressed contact/retained anchor, and no detected fingertip anywhere on the paper.
`withinPaper` projects tips into sheet coordinates and includes the full untrimmed
Letter envelope (279.4 × 215.9 mm for one octave, extended at the existing octave
pitch). This conservatively includes side margins even on trimmed assemblies.
Both the newly scanned and accepted paper footprints guard refresh when the
sheet moves. Tips beyond both paper footprints do not block capture. These
same guards apply to requested refreshes; first capture still relies on the
user's empty-paper confirmation. This detected-tip guard is not proof of an
empty scene. The quiet interval uses the monotonic processing clock, including
in offline replay, rather than the recording's media timestamps.

Blocked automatic checks preserve accepted reference/geometry and normal
detection, retrying after another 10 seconds. Failed forced checks do not postpone
the automatic deadline. Success accepts reference/geometry from the same frame,
clears anchors and restarts the interval. The capture frame has
`referenceReady=true` but no old-reference detections; detection resumes next
frame. Size/layout changes and reset clear geometry, pending requests, timer
and anchors, plus recent-press history, so request B again after the change.

The inner `Pipeline::setReference(image, nativeSize, geometry)` clones the
accepted snapshot and commits geometry together. Failed replacement
preserves previous values. This remains an internal/test entry point, rather
than the proposed frontend capture API. Frame-local IDs are not anatomical
identities. Chromatic lookup lives separately in `ChromaticLookup.cpp`, matching
the frontend physical key dimensions and black-key priority. Vision maps fixed
anchors to sorted unique semitone offsets in `pressedKeys`; musical events,
browser session identities, starting MIDI pitch and audio remain integration work.

## Selected behavior

`constants::pinchContactEnabled = true` selects the experimental onset rule in
[`PinchContact.cpp`](../backend/src/CV/PinchContact.cpp). Set it to `false` and
rebuild to restore the existing dark → light → mid flow. The old rules remain
available for comparison, but do not supply fallback acceptances in pinch mode.
Native changes require a matching WASM rebuild and asset preparation.

Both modes share RGB segmentation, uniform white-space shadow measurements,
keyboard geometry and fixed-anchor retention. Only unmatched fingertips run
new contact searches; matched anchors still bypass shadow checks.

1. Saturating encoded RGB drops seed fingers when channel spread is at least 30
   and fewer than two drops are below 15. All keys use reference-minus-current
   drops; brightening over black ink has no special finger recovery.
2. Extract initial fingertip geometry. Keep only tips passing
   `KeyboardGeometry::withinHomography(Point nativePoint)` as refinement inputs;
   without geometry none are eligible. Freeze seeds/candidates, and add one
   exterior 8-neighbor ring from tip-minus-8 when the **current**, sum-normalized
   linear RGB spread is at least 0.25. Original pixels stay; growth does not
   recurse. Keep the full seed mask, including outside fingers, as occlusion
   evidence. Re-extract final tips; the gate selects fingers, not a pixel crop.
3. Measure reference-minus-current encoded luma across the frame. `rawDrop`
   always keeps the measured signed change. Direct samples require valid alpha
   and reference brightness at least 40. Printed-ink pixels instead estimate
   their effective `score` from nearby original non-finger paper measurements;
   unsupported ink stays unavailable. This is based on the reference image,
   independent of white/black key geometry. See the exact recovery rules below.
4. Recheck each final tip with the same `withinHomography` helper before
   matching or contact searches. Outside tips, and all tips without valid
   geometry, return Released. For eligible tips, `alreadyPressed` loops over
   last frame's `prevPressed`: the first anchor in range is consumed once and
   copied unchanged to `nextPressed`. The current tip is reported Pressed and
   skips `detectContacts`. Only unmatched eligible tips run the shadow rules.
   New accepted presses add their own position to `nextPressed`; they cannot
   be inherited by another tip during this frame. Unmatched old anchors are
   discarded when `nextPressed` replaces `prevPressed`.
5. In pinch mode, trace cyan-or-darker (>20), green-or-darker (>40), and
   yellow-or-darker (>60) contours in a bounded fingertip neighborhood. A band
   must pass the complete pinch/opening test; brightness alone never accepts.

### Experimental pinch rule

The rule is **find the first outward-opening outline on each side, then relate
it to the fingertip**. Search at most 15 analysis pixels behind the tip and
attempt at most two distinct outlines per side. The projection and all other
numeric settings are development choices in `PinchContactSettings`, not
validated physical-contact thresholds.

1. **Prerequisites.** Keyboard eligibility and the existing distal-geometry gate
   still apply. Geometry first tries the finger-mask cross-section at
   `(tip.x, tip.y - 4)`, then at `(tip.x, tip.y - 7)`. It needs both edges within
   one tip width of that column, away from the image side edges. The distal
   flood must not reach `tip.y + 6` or the last image row. Unusable geometry
   yields Unknown. Its arc's minimum/maximum x define the projection target.
2. **Bands.** Independently form strict >20, >40 and >60 masks from valid finite
   effective scores, excluding finger pixels. Eight-neighbor connectivity
   defines each band. Use raw pixel outlines, without simplification.
3. **Bounds and edges.** The local region is clipped to the frame, begins at
   `max(0, tip.y - 15)`, and extends sideways and forward by
   `max(2 * tip.width + 3, 16)`. Band connectivity is also clipped at that upper
   row. Trace opening evidence only through `tip.y + 2`. On each row at/above the tip, use
   the contiguous finger run nearest the tip column, searching at most one tip
   width (left wins a tie). Measure horizontal gap to its facing edge; another
   masked finger between that edge and the outline stops the trace.
4. **Touching.** A side outline must first be within 1.5 horizontal pixels of
   that row's finger edge, anywhere inside the 15-row search. For a front point
   below the tip, retain the existing within-1.5-Euclidean-pixels distal-arc
   contact check and starting-row limit `tip.y + 1`.
5. **Opening.** Trace both outline directions. On a side, find two adjacent
   image rows moving upward along the finger whose horizontal gap increases
   by at least one integer pixel. A front line below the tip retains the
   existing two consecutive horizontal steps away from `tip.x` on the same row.
   This front test still does not require extending beyond the finger's side.
   There is no six-pixel travel minimum, three-pixel gain, or opening deadline.
6. **Candidate order and budget.** Keep the nearest-to-tip opening per outline
   per side. Sort by highest opening y, then highest touch y, then more fitted
   rows, then higher brightness floor, then lowest opening x. Identical pixel
   outlines repeated across thresholds count once. Differently shaped outlines
   count separately, even if a single physical artifact caused both. Try the
   first candidate; if it fails, try the second. Failure of both exhausts that
   side, including when a third candidate would pass. Left and right have
   independent budgets; acceptance on either side establishes an onset.
7. **Forward veto.** An attempted candidate fails if its connected band extends
   more than two analysis pixels ahead of the tip anywhere within the local
   square. Exactly two is allowed. This failure consumes a candidate attempt.
   Disconnected bands and different threshold outlines are separate candidates.
8. **Direct or projected acceptance.** An opening beginning at the tip or at
   most one row behind it uses direct acceptance. Front-line openings also use
   direct acceptance. For a delayed side opening, collect its first two through
   four distinct image rows, keeping the outermost contour point on each row.
   Extend the fit only while the contour moves upward or stays on its row and
   its gap does not decrease; missing evidence ends the fit. Fit `x = a*y + b`
   by least squares and evaluate it at `y = tip.y`. Accept only if projected x
   falls within the inclusive min/max x of the distal finger arc. There is no
   extra projection margin or angular threshold. Two distinct rows suffice;
   four is a fit cap, not an additional minimum-length requirement. Fits never
   use data above the 15-row search limit.
9. **Availability.** Compared points need full 3×3 image neighborhoods with
   valid finite non-finger scores. Missing samples stop that trace. If no
   attempted candidate passes and a relevant trace encountered missing evidence,
   return Unknown; otherwise return Released. The optional native-only
   `PinchContactDiagnostics` records attempted sides, floors, touch/opening
   points, direct/projected decisions and projected x for review. It does not
   alter decisions or the browser protocol.

Spatial anchor retention, browser target filtering and reference policy are
unchanged. An eligible tip within 5.875 mm of an existing anchor still bypasses
new contact searches and shadow-based release checks. The paper-area and
three-second recent-press guards govern refresh independently. The paused
alternate directional ink interpolation/upper-bound experiment is excluded:
measurement code remains the validated frozen-donor box averaging below.

A wider delayed search is not a physical accuracy claim. Reconstructed saved
backend masks accept all nine main tips across the three December 9 captures;
these direct onset calls omit reference history and retained anchors. The
reported 172 pinky hover and 153 ring hover still accept. The strict candidate
budget also rejects the previously accepted 066 index after two outlines on each
side fail the forward veto. These limitations need labeled full-video review;
no extra heuristic was added to tune them away.

### Printed-ink shadow recovery

Only the accepted empty-scene reference determines the ink mask; current shadows
cannot turn ordinary white reference paper into ink. At each analysis pixel:

- Compute encoded reference luma and the brightest reference luma in its 7×7
  neighborhood (radius 3). A pixel is an ink candidate if its reference luma is
  **below 40**, or **below 65% of that local maximum**. The latter catches gray
  or blurred outlines above the old floor. This is a contrast heuristic, not
  recognition of text, keys or a physical black-line shape.
- Keep measured `rawDrop` unchanged. For ink candidates, clear effective
  availability/score first. Recover only when current/reference alpha are valid
  and the current finger mask does not cover the pixel.
- Eligible donors are original, alpha-valid, non-ink reference pixels of luma
  at least 40, excluding every known current finger pixel. Average their signed
  **reference-minus-current drops**, not their raw brightnesses.
- Use donors within that same radius-3 square. Require at least **four** donors
  and donor positions on both left/right or both above/below the target. Assign
  their arithmetic mean as the effective score and mark the sample available.
  Donor sums may include both shadowed and clear paper; mixed boundaries can
  dilute the estimate. Negative estimates remain signed brightening.
- Donors are frozen before any recovery. Recovered pixels cannot donate to one
  another. Wide dark interiors, missing alpha, or inadequate donor support stay
  unavailable. The original RGB finger segmentation is not reconstructed by
  this operation; its mask is only used to exclude donors/targets.

Frozen-donor summed-area tables compute these means and support checks with a
fixed number of lookups per target, avoiding a neighborhood scan at every dark
pixel. Frame-size limits bound the tables.

Settings are `referenceFloor`, `inkRadius`, `inkMinimumDonors` and
`inkReferenceRatio` in `Constants.hpp`. They are initial development tolerances.
Recovery can reconnect a forward tail so the existing band veto sees it, but
cannot guarantee detection through all ink widths or shadow strengths. Existing
anchor retention still bypasses onset checks; fixing measurements does not
retroactively re-evaluate a retained note.

### Legacy contact rule (switch disabled)

Dark contact uses strict score >85 (`darkContactFloor`), paired upward support /
downward veto, support width at least two, and same-seed cancellation. Light
fallback requires two clear front rows across at least two columns plus
substantial shadow on both sides. Mid fallback evaluates >40 and >20 side
floors with thin-front, relative widening, connected-mass and forward-veto
rules. Either mid pass can accept. Failed fallbacks preserve the dark
rejection/unknown decision. `darkShadowEnabled` affects this legacy path only.

Black rectangles follow the printed 13.7×90 mm layout at white boundaries
1/2/4/5/6 per octave, with one to three octaves. Their geometry remains available
for chromatic note lookup, but does not select different pixel processing.
Processing remains in camera coordinates; native-tip mapping preserves the
reference conventions. Keyboard eligibility uses the white-strip
paper footprint (inclusive edges), rather than just the marker-center unit
square. Analysis tips are scaled back to native coordinates before either gate.
This prevents missing edge keys beyond marker centers. The helper rejects invalid
transforms and nonfinite points. It does not assign chromatic MIDI pitches.
Full-frame RGB seeds, proposal extraction and shadow measurements remain available
for mask context and the side-by-side class view; the per-tip refinement and
contact searches alone are gated.

Matching is based on Euclidean paper distance with a radius of 0.25×23.5 mm.
Both native points are projected to sheet coordinates, then X and Y differences
are converted to millimeters separately (horizontal marker span depends on
printed octaves; vertical span is 150/(0.9−0.1)=187.5 mm). The display projects
that same physical-radius circle back into the current camera image. Matching
includes the radius boundary and uses fingertip/anchor array order, not anatomical
tracking or nearest-neighbor assignment. `FrameResult::contacts` remains ordered
by the current candidates; `pressedAnchors` contains the retained native points.

Retention is automatic: a nearby eligible fingertip keeps the original press
without rechecking shadows. Release occurs on a frame with no matching fingertip,
or on reference reset/replacement/frame-size invalidation. There is no timeout,
grace period, or shadow-based release check for a matched anchor. A new press
needs normal detection again after its old anchor disappears.

Shadow classes use upper-inclusive score bounds 5, 20, 40, 60, 70, 85, 95:
white, faint blue, cyan, green, yellow, orange, red, dark red. Final fingers take
precedence in dark blue; unavailable samples are black. All scores use encoded
luma-drop units regardless of key type. Rendering never changes decisions.

## Verification and next step

See the [execution record](../tests/README.md#clean-native-cv-pipeline-2026-11-15)
and [inventory](../tests/verification_test_inventory.md#clean-native-cv-pipeline).
Synthetic tests and matched development inputs establish implementation behavior,
not physical contact truth. Camera review, held-out accuracy, and physical
press-to-sound latency remain pending. Under 3% errors and under 50 ms remain
targets, not claims.

The [JavaScript interface](../backend/cv_wasm_interface.md) now exports this
Vision implementation. See the [WASM build/handoff](cv_wasm.md) for artifacts,
usage and native/WASM parity checks. The module returns chromatic pressed-key
snapshots alongside press points and geometry.
Browser application/worker scheduling and audio/MIDI integration remain separate.
Preserve bounded fresh-frame work, calibration/session invalidation and independent
musical-event dispatch as described in [the architecture](architecture.md).
