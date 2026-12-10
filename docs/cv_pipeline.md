# Native finger and shadow pipeline

The native and browser WASM builds share one pinch contact pipeline. The native
build also provides a side-by-side live camera viewer. Start at
[`Vision::processFrame`](../backend/src/CV/Vision.cpp) for native-frame/reference
ownership, then [`Pipeline::processFrame`](../backend/src/CV/Pipeline.cpp) for
detection stage order. Shared settings live in
[`Constants.hpp`](../backend/src/CV/Constants.hpp). Pinch settings live beside the detector in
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
| `ProcessingRegion` | Cached press neighborhoods, sampling halo and reference print-edge cleanup bands |
| `MaskCleanup` | Vertical then horizontal three-pixel repair only in selected print bands |
| `ContactDetection` | Keyboard eligibility and fingertip width limits for shadow evaluation |
| `ContactGeometry` | Distal finger boundary geometry |
| `PinchContact` | Near-tip pinch and outward-opening detection |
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

## Contact pipeline

[`PinchContact.cpp`](../backend/src/CV/PinchContact.cpp) evaluates unmatched,
eligible fingertips using calibrated shadow measurements. A matched fingertip
retains its press anchor and bypasses the shadow search. Native changes require
a matching WASM rebuild and asset preparation.

1. Saturating encoded RGB drops seed fingers when channel spread is at least 30
   and fewer than two drops are below 15. All keys use reference-minus-current
   drops; brightening over black ink has no special finger recovery.
2. Extract initial fingertip geometry. Keep only tips passing
   `KeyboardGeometry::withinHomography(Point nativePoint)` as refinement inputs;
   without geometry none are eligible. Freeze seeds/candidates, and add one
   exterior 8-neighbor ring from tip-minus-8 when the **current**, sum-normalized
   linear RGB spread is at least 0.25. Original pixels stay; growth does not
   recurse. Normal playing restricts subtraction and extraction to cached press
   neighborhoods; retained sample pixels still supply occlusion evidence.
   Reject artificial tips where a finger ends at the processing boundary.
3. Measure reference-minus-current encoded luma in the cached press neighborhoods. `rawDrop`
   always keeps the measured signed change. Direct samples require valid alpha
   and reference brightness at least 40. Reference ink does not alter these direct scores or validity. The sole
   directional recovery runs afterward; no averaging or ink clearing precedes it. This is based on the reference image,
   independent of white/black key geometry. See the exact recovery rules below.
4. Clean only small bands around reference print edges inside those neighborhoods,
   as described below. Re-extract tips only when the finger mask actually changed. Recheck each final tip with the same `withinHomography` helper before
   matching or contact searches. Outside tips, and all tips without valid
   geometry, return Released. For eligible tips, `alreadyPressed` loops over
   last frame's `prevPressed`: the first anchor in range is consumed once and
   copied unchanged to `nextPressed`. The current tip is reported Pressed and
   skips `detectContacts`. Only unmatched eligible tips run the shadow rules.
   New accepted presses add their own position to `nextPressed`; they cannot
   be inherited by another tip during this frame. Unmatched old anchors are
   discarded when `nextPressed` replaces `prevPressed`.
5. Trace cyan-or-darker (>20), green-or-darker (>40), and
   yellow-or-darker (>60) contours in a bounded fingertip neighborhood. A band
   must pass the complete pinch/opening test; brightness alone never accepts.
   Shadow calculations cap the estimated width at 75% of a white-key width
   using the calibrated image scale at the finger shaft. Fingertip measurements,
   the mask and the distal arc retain their detected geometry.

### Pinch contact rule

Select the nearest touching contour for each side of the fingertip in each
shadow band, then check that outline for an opening. The ten-row and ten-step
bounds and three-pixel minimum are settings in `PinchContactSettings`.

1. **Prerequisites.** Keyboard eligibility and the distal-geometry gate apply.
   Geometry first tries the finger-mask cross-section at `(tip.x, tip.y - 4)`,
   then at `(tip.x, tip.y - 7)`. It needs both edges within one tip width of
   that column, away from the image side edges. The distal flood must end above
   `tip.y + 6` and the last image row. Unusable geometry yields Unknown. The
   arc's minimum and maximum x define the projection target.
2. **Bands and bounds.** Independently form strict >20, >40 and >60 masks from
   valid finite scores, excluding finger pixels. Trace eight-connected pixel
   outlines. The search window starts at `max(0, tip.y - 10)`, extends sideways
   and forward by `max(2 * tip.width + 3, 11)`, and is clipped to the frame.
   On each row at or behind the tip, measure the horizontal gap from the
   contiguous finger run nearest the tip column, searching up to one tip width
   (left wins ties). Intervening finger pixels block the trace.
3. **First contour per side and band.** Skip contours with fewer than three
   distinct pixels. Choose the touching pixel closest to the tip by Euclidean
   distance, preferring larger y on a tie. A side pinch needs a gap of at most
   1.5 horizontal pixels from the finger edge on its row. A front pinch can
   start at `tip.y + 1` within 1.5 Euclidean pixels of the distal arc.
4. **Forward veto.** The selected contour fails if its connected shadow band
   extends more than two analysis pixels ahead of the tip anywhere in the
   search window. Either side and other brightness bands can still qualify.
5. **Opening.** Walk at most ten steps from the selected pinch in either
   contour direction. On the side, look for a same-row gap increase of at
   least one pixel between consecutive rows toward the hand. In front, look
   for two consecutive steps sideways away from `tip.x` on one row. Prefer the
   opening with greater y, then more projection rows, then smaller x.
6. **Acceptance.** An opening at the tip, one row behind it, or directly in
   front qualifies directly. A delayed side opening uses the first two to
   four distinct rows within the ten-step trace. Keep the outermost point
   while the contour moves toward the hand or stays level with a constant or
   increasing gap. Fit `x = a*y + b` and accept when x at the tip row is inside
   the inclusive distal arc span.
7. **Decision.** Either side can establish a fresh press. If neither accepts,
   a relevant trace interrupted by missing measurements yields Unknown.
   Otherwise the fingertip is Released. Compared points require valid finite
   non-finger measurements in their 3×3 neighborhoods. Optional native
   diagnostics record the selected side, band, pinch, opening and projection
   where available, and decision.

Spatial anchor retention, browser target filtering and reference policy are
unchanged. An eligible tip within 5.875 mm of an existing anchor still bypasses
new contact searches and shadow-based release checks. The paper-area and
three-second recent-press guards govern refresh independently. Reference ink now uses only the centered vertical/horizontal recovery described
below; the former frozen-donor box averaging is removed.

See the [previous experiment record](../tests/README.md#bounded-contour-projection-2026-12-09)
for the earlier 15-row search and its counterexamples.

### Processing regions and classified-mask cleanup

[`ProcessingRegion.cpp`](../backend/src/CV/ProcessingRegion.cpp) projects the actual
white and black contact patches using accepted geometry and the printable sheet's
32 mm white / 22.4 mm black patch depths. White patches reach the key bottom;
black patches exclude the 1 mm side rails and 2 mm bottom strip. Expand their union
by **20 analysis pixels on each image axis** for subtraction and shadow measurements.
A further three-pixel sampling halo preserves the existing finger-processing context.
These are analysis pixels, independent of native camera resolution.

Capture caches these regions, pixel-index lists, reference luma and reference ink
classification. They are committed atomically with reference/geometry and discarded
on reset, size/layout invalidation or replacement. Normal frames subtract RGB only
at sample indices, start component extraction there, and measure luma only there.
Skipped diagnostic scores stay zero with `valid=0`, meaning unavailable, not clear
paper. Raw drops outside the sample region are zero/unmeasured. Full-sized output
storage remains for the existing diagnostic protocol; resizing the input frame
still runs on the full image. Region rasterization uses nearest-integer rounding
with a 1e-6-pixel tolerance at half-pixel ties for native/WASM consistency.

Full-frame RGB subtraction and fingertip extraction run separately **only during
reference-refresh attempts**, preserving the guard against detected fingers on the
entire old/new paper footprints. They do not supply normal playing detections.
The no-geometry internal pipeline retains full-frame measurement for component tests;
production Vision captures always have geometry.

[`MaskCleanup.cpp`](../backend/src/CV/MaskCleanup.cpp) runs after classification and
before anchor matching/contact. Its write mask is the **boundary of printed ink in
the accepted empty reference, expanded by two analysis pixels**, intersected with
the measurement neighborhood. Thin printed lines and rails qualify; broad black
interiors and ordinary paper do not. This gives a small tolerance for paper drift;
a larger shift requires a reference refresh. No smoothing occurs elsewhere.

The temporary default is OpenCV `cv::morphologyEx(..., cv::MORPH_CLOSE, ...)`
with a rectangular 3×3 kernel and one iteration (dilation then erosion), at this
same post-classification stage. It closes the binary finger mask and the scalar
shadow-score plane separately, excluding fingers from shadow donors. Shadow inputs
use valid finite scores above 5; other inputs are zero. Only selected, observed,
finite center pixels receive results. Existing fingers and raw drops are preserved;
filled shadow gaps become valid. Closing can raise shadow scores and bridge gaps
up to two pixels; it does not remove isolated shadows. Fingertips are re-extracted
if closing adds finger pixels. The print-band write restriction still applies.
Set `morphologicalClosingEnabled = false` in `Constants.hpp` to restore the
previous recovery below. Representative accuracy for this experiment is pending.

Previous recovery (disabled by default):

- For each selected center pixel, inspect above/center/below first, then
  left/center/right. Each pass reads a frozen snapshot; horizontal sees the
  completed vertical pass. Only selected center pixels are written.
- Treat clear/no-shadow scores (<=5) and unavailable measurements as the same
  unclassified category. Finger pixels count as classified support.
- In either direction, a single unclassified center between two classified
  neighbors takes the arithmetic mean of their shadow scores. With one finger
  neighbor, use the sole shadow score; with two finger neighbors, fill a finger.
- In the horizontal pass only, two unclassified neighbors clear a shadow center
  to score zero. Existing finger pixels are never removed.
- Missing camera alpha and nonfinite samples cannot supply or receive repairs.
  Reconstructed shadow gaps become valid; raw measured drops and pixels outside
  the print band remain unchanged. Repeat fingertip extraction only if fingers
  changed. The previous enclosed-hole and 2x2-thickness operations are removed.

Settings are `pressContextPixels` and `cleanupLineRadius` in `Constants.hpp`.
This local rule can change genuine thin shadows near printing. Representative
accuracy remains pending; see the [three-pixel cleanup record](../tests/README.md#three-pixel-print-cleanup-2026-12-09).

### Reference-ink identification and single recovery stage

Only the accepted empty reference determines the ink mask. Compute encoded luma
and its local maximum in a 7x7 neighborhood. Mark ink when luma is below 40, or
when it is below 97% of the local maximum with an absolute difference of at least
8 luma units. The old 65% cutoff missed thin, blurred page borders and dividers.
The minimum difference rejects small brightness variation; these are development
thresholds, not validated physical ink recognition. The local maximum is used
only at reference capture to identify ink, never to estimate a shadow score.

Both full-frame and regional measurement paths retain measured `rawDrop` and
classify all observed reference pixels of luma at least 40 directly, including ink.
The reference ink mask selects the later recovery region and never clears or
changes preliminary classifications. Lower-luma or missing-alpha samples remain
unavailable under the original measurement rules. There is no 7x7
shadow averaging, donor interpolation, enclosed-hole filling or thickness pruning.
The selected cleanup mode above is the only recovery stage.
Recovered shadows become valid; unsupported gaps remain unavailable. Existing
anchored notes still bypass onset checks.

Reference luma and ink flags are cached at capture. Settings are `referenceFloor`,
`inkRadius`, `inkReferenceRatio` and `inkMinimumContrast` in `Constants.hpp`.
See the [single-recovery verification](../tests/README.md#single-ink-recovery-and-faint-reference-lines-2026-12-09).

### Keyboard mapping and press retention

Black rectangles follow the printed 13.7×90 mm layout at white boundaries
1/2/4/5/6 per octave, with one to three octaves. Their geometry remains available
for chromatic note lookup, but does not select different pixel processing.
Processing remains in camera coordinates; native-tip mapping preserves the
reference conventions. Keyboard eligibility uses the white-strip
paper footprint (inclusive edges), rather than just the marker-center unit
square. Analysis tips are scaled back to native coordinates before either gate.
This prevents missing edge keys beyond marker centers. The helper rejects invalid
transforms and nonfinite points. It does not assign chromatic MIDI pitches.
Normal RGB subtraction, proposal starts and shadow measurements are now restricted
to press neighborhoods. The side-by-side class view marks unmeasured pixels black.
Only reference-refresh attempts request full-frame finger evidence.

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
