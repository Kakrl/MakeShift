# Running CV video tests

The replay tool sends decoded RGBA frames through the production Vision module
worker. It does not load a separate hand model or marker detector.

For the sheet discovery, accuracy and software latency suite, use
[`npm run test:cv-verification`](cv_verification.md) and the
[fixture folders and compact key-interval examples](../tests/frontend/fixtures/cv-verification/README.md).
The replay page also accepts those compact labels. Existing v2 sidecars remain
supported. The older automatic clip command below still scans its historical
directory and requires version 2 sidecars.

## Make a test case

1. Record constant-frame-rate footage with all four markers visible. Include
   an empty-keyboard frame before the fully labeled interval.
2. Copy [`cv_video_test_template.json`](cv_video_test_template.json). Set
   `schemaVersion: 2`, the filename and the actual source frame rate.
3. Set `calibration.keyboard.octaves` (1–3) and `startingMidiNote` (a supported
   C root). Set `referenceFrame` to a manually verified empty-keyboard frame,
   strictly before `fullyLabeledRange.startFrame`.
4. Annotate each press/release and its earliest/latest plausible source frames.
   `keyIndex` now means a chromatic offset: C=0, C#=1, D=2, through final C at
   `12 * octaves`. `midiNote` must equal `startingMidiNote + keyIndex`.
   Hand/finger fields remain annotation metadata; attribution is not scored.
5. Review every frame in the labeled interval, including silence. A reference
   frame containing hands produces an unsuitable baseline even if accepted.

Version 1 sidecars use depth captures and white-strip indexes. The tool rejects
them explicitly; convert pitches and choose an empty reference by reviewing the
clip. Do not infer a reference frame or reinterpret old indexes automatically.
Checked-in old sidecars/reports remain historical evidence; the automatic runner
reports that they need migration before replaying them.

## Run it

Run all checked-in clips in sequence with one command:

```sh
cd frontend
npm run test:cv-video:auto
```

This builds and starts the production app once, runs each replay in sequence,
then shuts the app down. It prints each full report and a combined score and
performance summary. Per-clip reports and the summary are saved under
`frontend/test-results/cv-video/`. On Apple Silicon Macs the runner uses
installed Google Chrome automatically because Playwright Chromium is not
available for macOS 13 arm64. On other platforms, install Playwright Chromium
once with `cd frontend && npx playwright install chromium`. Pass
`-- --clip 2` to run only video 2, `-- --browser chrome` to choose Chrome, or
`-- --browser chromium` to choose bundled Chromium.

For custom clips, use the manual steps below.

Start the production app in one terminal:

```sh
cd frontend
npm run build
npm start
```

To inspect frames interactively, open `http://localhost:3000/cv-video-replay`
in Chrome. Choose the video and its JSON sidecar, then click **Run replay**.
**Pause** stops after the in-flight frame finishes; **Next frame** processes
exactly one more frame while paused. You can also press Pause before Run replay
to begin with manual stepping. **Resume** continues ordered replay, and
**Cancel replay** ends it. The frame counter uses zero-based source indexes.

**Detection overlay** shows the selected key/contact regions (yellow), accepted
keys (blue), pressed fingertips (green), other fingertips (white), and native
press anchors/ranges (purple). Accepted keys use the same selected contact mode
as scoring. Fingertip press state alone does not mean a key passed target
matching. The overlay is drawn separately from worker input.

Click **Choose project folder** and select the repository root once. Chrome
creates or opens its `images_test_cases/` child directory. **Save picture** writes
three corresponding PNGs there: the displayed video frame (including its caption
and optional overlay), clean shadow classification, and clean shadow heatmap.
Filenames share a clip name, zero-based frame index and unique capture ID, with
`overlay`/`raw`, `shadow-classes`, or `shadow-heatmap` suffixes. If native
diagnostics are unavailable, only the video frame is saved and the shadow
panels explicitly report unavailable. Directory access requires Chrome on localhost (or
HTTPS) and the browser's folder permission. Refreshing the page requires choosing
the folder again. PNG encoding and the selected-directory write are exercised by
the automated check with a stubbed OS picker; the actual OS permission dialog
requires manual confirmation. Pause before saving for deliberate frame selection.

The two shadow panels underneath the video use diagnostic planes from the same
worker response as the displayed frame. Their analysis resolution is at most
640 pixels per side; they scale to the source aspect ratio. Classification uses
the native inclusive upper boundaries 5, 20, 40, 60, 70, 85, 95 and >95, with
application palette tokens rather than the desktop viewer's exact BGR colors.
The continuous heatmap maps effective score 0 to blue, 50 to yellow, and 100 or
above to red; negative scores clamp to zero. Effective scores are encoded luma
drops on both white and black keys; neither uses percentage normalization.
Purple identifies finger-mask pixels and black identifies invalid measurements;
fingers take precedence in both panels. Shadow classes are measurements, not
contact decisions. Replay opts into native diagnostics; live camera and paced
latency requests retain their existing compact replies. No WASM rebuild is needed.

Inspection pauses and drawing add to replay elapsed time, so interactive
throughput is not a live performance measurement. Vision reference refresh still
uses wall time, including time spent paused. Use unattended runs for comparable
throughput reports.

In another terminal, run the clip and sidecar through Playwright:

```sh
cd frontend
CV_VIDEO_FILE=/path/to/clip.mp4 \
CV_SIDECAR_FILE=/path/to/clip.json \
npm run test:cv-video
```

The app URL defaults to `http://127.0.0.1:3000`; set `MAKE_SHIFT_URL` to use a
different server. Playwright uses its Chromium browser by default. If that
browser is unavailable but Google Chrome is installed, set
`CV_BROWSER_CHANNEL=chrome`. Set `CV_RESULT_FILE=/path/to/result.json` to save
the report; otherwise it is printed to the terminal.

## Read the report

Replay seeks each frame in order from the reference through the labeled end,
transfers its pixels, and waits for the worker response before submitting the
next frame. Capture must succeed on the designated reference frame. Lost
reference/geometry fails the run. Navigation terminates the worker and cancels
pending video waits. Video and worker operations have bounded timeouts.

The report scores press and release transitions by chromatic key, one-to-one,
with the existing one-frame matching tolerance. It includes frame seek time,
combined worker processing time, main-thread readback/worker round-trip time,
and processing distributions. Reference/pre-roll frames are processed for state,
but only transitions in the labeled interval are scored.

This is offline ordered throughput, not live camera FPS, physical contact
accuracy certification or physical press-to-sound latency. Browser seeking must
be checked against the intended encoded frames. Vision's automatic reference
refresh uses worker wall time, not source-video time; long replays can refresh
at a different source frame than live playback. Reports state that limitation.
See the [measurement plan](cv_automated_testing.md) and verification inventory.

## Compare contact targets

Run the same version 2 sidecar and clip with `CV_REGION_MODE=targets`
and `CV_REGION_MODE=legacy-squares` to compare the new rectangles and previous
square geometry with the same contact filter. The legacy mode uses 16 mm white
squares and 10 mm black squares, both inset 2 mm from the key tip.
Use `CV_REGION_MODE=full-keys`
to compare Vision's unfiltered key output as well. Use separate `CV_RESULT_FILE` paths.
The replay page offers the same options under **Contact regions**, and each
report includes its `regionMode`. All modes use Vision contact evidence.
Both target modes require the confirmed anchor and matching pressed fingertip
inside the same region.

Compare missed and extra presses/releases, wrong pitches, and matched onset
frame offsets. Record camera resolution, source frame rate, lighting, paper
size and position, and the hardware/browser used. For a webcam check, print at
actual size and verify the overlay for one, two and three octaves, including
the shared Cs. Try rectangle centers and edges, gaps and key bodies, held
presses, releases and chords. Check that the full key and marked contact point
clear when the tip exits the target or the camera stops tracking. Measure
physical press-to-sound with a shared timebase
that captures the physical press and audio output.
