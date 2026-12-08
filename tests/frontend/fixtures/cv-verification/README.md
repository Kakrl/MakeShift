# Verification inputs

Recorded images and labeled clips are supplied here. See the latest
[CV measurements](../../../../docs/cv_measurements.md) for results and
failed attempts by octave count. Examples are ignored by discovery until
renamed without `.example`. Four-octave fixtures exceed the supported 1–3
octave range; select supported fixtures before running the harness.

| Test | Media | Labels |
| :--- | :--- | :--- |
| Sheet discovery | `sheet-discovery/images/*.png` or `*.jpg` | `sheet-discovery/cases.json` |
| Accuracy | `accuracy/videos/` | `accuracy/labels/*.json` |
| Latency | `latency/videos/` | `latency/labels/*.json` |

Latency automatically reuses accuracy inputs when its own labels directory is
empty. No media needs to be duplicated. Keep tuning sessions separate from
held-out verification sessions.

For sheets, copy the entries in `sheet-discovery/cases.example.json` into
`cases.json`, using your own filenames. Include valid positions/angles/distances
and negatives with missing, wrong, obscured or invalidly arranged markers and
no sheet. Each image runs in a fresh production Vision worker with an explicit
reference capture. Pass images need a clear, empty keyboard: the production
capture policy can reject hands as well as missing markers.

For videos, copy `accuracy/labels/take-01.example.json` to `take-01.json`.
Supported videos are whatever the selected browser can decode (MP4 recommended).
Use constant frame rate and set `fps` to the actual source rate (e.g. 29.97,
not a rounded 30). Use zero-based frame indexes. Frame 0 is the first frame.

Each key contains `[start, end)` intervals: start is its first pressed frame,
end is its first released frame. A `[40, 55]` JSON pair means pressed during
frames 40–54 and released at frame 55. Overlapping intervals on different keys
are chords. Use scientific pitch names (`C4`, `C#4`, `E4`); C4 is MIDI 60.
`startingNote` defaults to C4 and must be a supported C root. `octaves` is 1–3.
Every pitch must be within the configured keyboard's inclusive final C.
Hand/finger attribution is not scored.

`referenceFrame` must show an empty keyboard with all four markers and precede
`labeledRange`. `labeledRange` is also `[start, end)`: review ALL frames there,
including silence/hover. Omitted keys are released. Both edges of every interval
must lie inside the range, so include at least one released frame afterward.
Repeated presses of one key need at least one intervening released frame.
Label complete taps, holds, releases, chords and hover negatives. Keep uncertainty
in mind: contact between two video frames cannot be localized exactly. The
existing version 2 format in `docs/cv_video_test_template.json` remains supported
when earliest/latest uncertainty bounds are needed.

Run from `frontend/`:

```sh
npm run test:cv-verification
npm run test:cv-verification -- --suite sheet-discovery
npm run test:cv-verification -- --suite accuracy
npm run test:cv-verification -- --suite latency
```

The runner builds/starts/stops the production app when inputs exist. Set
`MAKE_SHIFT_URL` to reuse a server. `CV_BROWSER_CHANNEL=chrome` selects installed
Chrome; it is the default on macOS arm64. Otherwise install Playwright Chromium.
`CV_VERIFICATION_DIR` overrides this fixture root; `CV_RESULT_DIR` overrides
`frontend/test-results/cv-verification/`. `--require-fixtures` fails if any
selected suite is missing inputs. By default missing inputs produce
`pending-fixtures`, with zero evaluated reports and no pass claim.

Reports contain each sheet result, event matches and unmatched edges, the
accuracy denominator, source-frame press/release offsets, end-of-clip held keys,
per-press audio-render positions, missing acknowledgments, clock uncertainty,
dropped source frames, initialization duration and startup/warm timing summaries.
See [the measurement contract](../../../../docs/cv_verification.md).
