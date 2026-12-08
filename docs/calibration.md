# Sheet setup on Home (#87, #297, #312)

There is no separate calibration page or saved calibration. #312 removed the
three-step `/calibration` flow, the `makeshift.calibration.v2` record and the
sheet-alignment legend. `/calibration` now permanently redirects to `/`.

## Setup on Home

1. Pick the keyboard in Home's **Keyboard** popover
   ([`KeyboardSettings.tsx`](../frontend/src/app/KeyboardSettings.tsx)):
   1 to 3 playable octaves, assembled paper coverage and named profiles. The
   **Lowest C** control sets the starting pitch. Profiles still use
   `makeshift:calibration-profiles:v1` through
   [`calibrationProfiles.ts`](../frontend/src/lib/calibrationProfiles.ts).
2. Home shows a too bright or too dark alert over the camera
   ([`useLighting.ts`](../frontend/src/app/useLighting.ts),
   [`lighting.ts`](../frontend/src/app/lighting.ts)). It samples mean frame
   luminance once a second. This is image brightness, not a lux measurement or
   a guarantee of detector accuracy.
3. Show all four markers, clear the keyboard, and select **Scan keyboard**.
   Vision blocks the scan if a marker is missing or invalid, a key is held, or a
   fingertip is on the keyboard. The status then says what to fix.
4. Select **Turn on sound** once tracking is ready.

The scan relies on the user's empty-keyboard confirmation. Vision cannot
independently prove that its reference contains no fingers. Capture, reference
updates and processing follow the [WASM contract](../backend/cv_wasm_interface.md).
Vision accepts one octave parameter, so paper and playable octave counts must
match. An overridden paper mismatch can still be stored in layout preferences.

## Readiness

[`CVOverlayCoordinator.tsx`](../frontend/src/app/CVOverlayCoordinator.tsx)
passes each Vision frame's camera signature and reference marker centers to
`LiveSession.observeSheet(camera, corners)`
([`liveSession.ts`](../frontend/src/events/liveSession.ts)). A complete live
marker scan of the selected layout readies the sheet. Notes still need fresh
tracking and a separate **Turn on sound** gesture.

`observeSheet` reports one sheet reason when the checks fail:

- `camera-unavailable`: no live camera signature.
- `layout-changed`: a physical layout change, or a layout that is not usable.
- `markers-unavailable`: no valid marker corners yet, or they were lost.

Each reason asks the user to clear the keyboard and select **Scan keyboard**,
or to reconnect the camera. No message sends the user to a calibration step.

## What `cv/calibration.ts` still does

[`calibration.ts`](../frontend/src/cv/calibration.ts) only holds camera and
marker geometry checks:

- `PAGE_CORNERS`: the marker unit square, ordered top-left, top-right,
  bottom-right, bottom-left.
- `CameraSignature`, `cameraSignature` and `validCamera`: device ID, decoded
  frame size and facing mode, read only from a live track with decoded video.
- `validCorners`: four finite in-frame corners, positive convex winding,
  minimum area and a finite homography onto `PAGE_CORNERS`.

It stores nothing.

## Recovery

A reference image and press anchors belong to one Vision instance. Reload,
camera loss, backgrounding, reset and physical layout changes need a new scan.
Pitch-only changes keep the scan and the live reference. Vision retains its
old reference on a blocked periodic refresh. Returned geometry is the accepted
reference geometry, not a fresh independent marker observation.

A successful reference revision clears the producer's old key snapshot.
Camera loss, stale results, worker errors and layout invalidation release held
notes and reject old-session input. MIDI and feedback consume accepted events
after audio.

## Older browser data

Old `makeshift.calibration.v2`, `makeshift.calibration.v1` and
`depthCalibrationLines` keys are ignored. Nothing reads, writes or clears them.
Named profiles and recordings keep their existing formats.

## Verification

`calibration.test.ts` covers camera signatures and marker corners.
`liveSession.test.ts` covers `observeSheet` readiness, reasons and note
release. Home, recording, tutorial and browser suites cover the scan control
and the `/calibration` redirect. See the
[inventory](../tests/verification_test_inventory.md) and the
[#312 record](../tests/README.md#automatic-sheet-setup-on-home-issue-312).
Synthetic tests do not establish physical contact accuracy or acoustic latency.
