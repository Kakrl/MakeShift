/** Test-only browser page for replaying labeled clips through the CV pipeline.
 * It is opened by the Playwright runner; it is not part of normal piano play.
 * See docs/cv_video_tests.md for setup and usage.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { scoreTransitions, summarizeFramePerformance, transitionsFromFrames,
  type ActiveKeyFrame, type TimedFrameResult } from "../../cv/videoEvaluation";
import { drawShadowPanels, SHADOW_TOKENS } from "../../cv/replayShadows";
import { drawReplayOverlay } from "../../cv/replayOverlay";
import type { VisionResult } from "../../cv/visionCameraPipeline";
import type { KeyboardLayout } from "../../cv/keyboardLayout";
import { VisionReplay } from "../../cv/visionReplay";
import { createTargetPressMatcher } from "../../cv/keyboardGeometry";
import { parseVerificationClip, accuracyReport } from "../../../../tests/frontend/cvVerification";

function waitForEvent(target: EventTarget, name: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new Error("Replay cancelled")); return; }
    const timer = setTimeout(() => { cleanup(); reject(new Error(`Video ${name} timed out`)); }, 30_000);
    const abort = () => { cleanup(); reject(new Error("Replay cancelled")); };
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error(`Video ${name} failed`)); };
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      target.removeEventListener(name, done);
      target.removeEventListener("error", fail);
    };
    signal.addEventListener("abort", abort, { once: true });
    target.addEventListener(name, done, { once: true });
    target.addEventListener("error", fail, { once: true });
  });
}

async function seekFrame(video: HTMLVideoElement, timeMs: number, signal: AbortSignal) {
  const target = Math.min(timeMs / 1000, Math.max(0, video.duration - 0.001));
  // Seek even at time zero: loadeddata/currentTime alone can precede a drawable
  // first frame. Waiting for seeked also synchronizes initial canvas readback.
  const seeked = waitForEvent(video, "seeked", signal);
  video.currentTime = target;
  await seeked;
}

// Chrome's local directory access is deliberately confined to a user-picked folder.
interface SnapshotDirectory {
  getDirectoryHandle(name: string, options: { create: boolean }): Promise<SnapshotDirectory>;
  getFileHandle(name: string, options: { create: boolean }): Promise<{
    createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
  }>;
}
type DirectoryWindow = Window & { showDirectoryPicker?: (options: { mode: "readwrite" }) => Promise<SnapshotDirectory> };

export default function CvVideoReplayPage() {
  const [status, setStatus] = useState("Choose an MP4 and its JSON sidecar.");
  const [result, setResult] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [regionMode, setRegionMode] = useState<"targets" | "legacy-squares" | "full-keys">("targets");
  const [paused, setPaused] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [frameNumber, setFrameNumber] = useState<number | null>(null);
  const [overlay, setOverlay] = useState(true);
  const [hasShadows, setHasShadows] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [folderReady, setFolderReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const pausedRef = useRef(false);
  const stepRef = useRef(false);
  const wakeRef = useRef<(() => void) | null>(null);
  const overlayRef = useRef(true);
  const folderRef = useRef<SnapshotDirectory | null>(null);
  const snapshotRef = useRef<{ frame: number; clip: string; result: VisionResult; layout: KeyboardLayout; active: number[]; hasShadows: boolean; mode: "targets" | "legacy-squares" | "full-keys" } | null>(null);
  const replayRef = useRef<VisionReplay | null>(null);
  const generation = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => { generation.current++; abortRef.current?.abort(); replayRef.current?.dispose(); }, []);

  function pause(value: boolean) {
    pausedRef.current = value;
    stepRef.current = false;
    setPaused(value);
    wakeRef.current?.();
  }

  async function waitForAdvance(signal: AbortSignal) {
    while (pausedRef.current && !stepRef.current) {
      await new Promise<void>((resolve) => {
        const done = () => { signal.removeEventListener("abort", done); wakeRef.current = null; resolve(); };
        wakeRef.current = done;
        signal.addEventListener("abort", done, { once: true });
        if (signal.aborted) done();
      });
      signal.throwIfAborted();
    }
    stepRef.current = false;
  }

  function drawSnapshot() {
    const snapshot = snapshotRef.current;
    const canvas = document.querySelector("#detection") as HTMLCanvasElement;
    const raw = document.querySelector("#processed-frame") as HTMLCanvasElement;
    const context = canvas.getContext("2d");
    if (!snapshot || !context) return;
    canvas.width = raw.width;
    canvas.height = raw.height;
    context.drawImage(raw, 0, 0);
    if (overlayRef.current) drawReplayOverlay(context, snapshot.result, snapshot.layout, snapshot.active, snapshot.mode);
    context.font = `${Math.max(16, canvas.width / 60)}px monospace`;
    const caption = `${snapshot.clip} | frame ${snapshot.frame} | keys: ${snapshot.active.join(", ") || "none"}`;
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--color-ink").trim();
    context.fillRect(0, 0, canvas.width, Math.max(28, canvas.width / 40));
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--color-white").trim();
    context.fillText(caption, 8, Math.max(20, canvas.width / 55));
  }

  async function chooseFolder() {
    try {
      const picker = (window as DirectoryWindow).showDirectoryPicker;
      if (!picker) throw new Error("Use Chrome on localhost to choose a save folder.");
      const parent = await picker.call(window, { mode: "readwrite" });
      folderRef.current = await parent.getDirectoryHandle("images_test_cases", { create: true });
      setFolderReady(true);
      setSaveStatus("Ready to save in images_test_cases.");
    } catch (error) {
      setSaveStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function savePicture() {
    const snapshot = snapshotRef.current;
    const folder = folderRef.current;
    if (!snapshot || !folder || saving) return;
    setSaving(true);
    const savedWithOverlay = overlayRef.current;
    try {
      // Capture the displayed pixels before any await; playback may continue.
      const panels = [["detection", savedWithOverlay ? "overlay" : "raw"],
        ...(snapshot.hasShadows ? [["shadow-classes", "shadow-classes"], ["shadow-heatmap", "shadow-heatmap"]] : [])];
      const stem = snapshot.clip.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_");
      const prefix = `${stem}-frame-${String(snapshot.frame).padStart(6, "0")}-${crypto.randomUUID()}`;
      const captures = await Promise.all(panels.map(([id, kind]) => {
        const canvas = document.getElementById(id) as HTMLCanvasElement;
        return new Promise<{ name: string; blob: Blob }>((resolve, reject) => canvas.toBlob(
          blob => blob ? resolve({ name: `${prefix}-${kind}.png`, blob }) : reject(new Error("PNG capture failed")), "image/png"));
      }));
      for (const { name, blob } of captures) {
        const file = await folder.getFileHandle(name, { create: true });
        const writer = await file.createWritable();
        await writer.write(blob);
        await writer.close();
      }
      setSaveStatus(`Saved ${captures.length} PNG(s) in images_test_cases/${prefix}-*.png`);
    } catch (error) {
      setSaveStatus(`Save failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally { setSaving(false); }
  }

  async function runReplay() {
    if (busy) return;
    const videoFile = (document.querySelector("#clip") as HTMLInputElement).files?.[0];
    const sidecarFile = (document.querySelector("#sidecar") as HTMLInputElement).files?.[0];
    if (!videoFile || !sidecarFile) { setStatus("Replay failed: Choose both files first"); return; }
    const run = ++generation.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setFrameNumber(null);
    setHasShadows(false);
    snapshotRef.current = null;
    stepRef.current = false;
    setStatus("Loading replay…");
    setResult("");
    let url: string | undefined;
    let replay: VisionReplay | undefined;
    const video = document.querySelector("#video") as HTMLVideoElement;
    const active = () => { controller.signal.throwIfAborted(); if (run !== generation.current) throw new Error("Replay cancelled"); };
    try {
      const videoCase = parseVerificationClip(JSON.parse(await sidecarFile.text()));
      const { octaves, startingMidiNote } = videoCase.calibration.keyboard;
      const matchTargets = createTargetPressMatcher({
        octaves, startingMidi: startingMidiNote, whiteKeys: 7 * octaves + 1,
      }, regionMode === "legacy-squares");
      active();
      url = URL.createObjectURL(videoFile);
      const metadataLoaded = waitForEvent(video, "loadeddata", controller.signal);
      video.src = url;
      await metadataLoaded;
      active();
      video.pause();
      if (!Number.isFinite(video.duration) || !video.videoWidth || !video.videoHeight) throw new Error("Video metadata is invalid");
      replay = new VisionReplay();
      replayRef.current = replay;
      const canvas = document.querySelector("#frame") as HTMLCanvasElement;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Unable to create video frame canvas");
      const lastFrame = Math.floor((video.duration - 0.001) * videoCase.framesPerSecond);
      const { startFrame: labeledStart, endFrame: labeledEnd } = videoCase.annotation.fullyLabeledRange;
      if (labeledEnd > lastFrame) throw new Error(`Labeled end frame ${labeledEnd} exceeds clip frame ${lastFrame}`);
      const keys: ActiveKeyFrame[] = [];
      const timings: TimedFrameResult<null>[] = [];
      const frameStages: { frame: number; seekMs: number; workerMs: number; roundTripMs: number }[] = [];
      const replayStartedMs = performance.now();
      for (let frame = videoCase.calibration.referenceFrame; frame <= labeledEnd; frame++) {
        await waitForAdvance(controller.signal);
        active();
        setProcessing(true);
        const mediaTimeMs = frame * 1000 / videoCase.framesPerSecond;
        const seekStart = performance.now();
        await seekFrame(video, mediaTimeMs, controller.signal);
        active();
        const seekMs = performance.now() - seekStart;
        const wallStartMs = performance.now();
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const { data: rgba } = context.getImageData(0, 0, canvas.width, canvas.height);
        const capture = frame === videoCase.calibration.referenceFrame;
        const { result, processMs, diagnostics } = await replay.process(rgba, canvas.width, canvas.height,
          videoCase.calibration.keyboard.octaves, capture, true);
        active();
        if (capture && (result.referenceScan.status !== "captured" || !result.referenceReady || !result.homographyReady))
          throw new Error("Reference frame was not accepted. Choose an empty keyboard frame with all four markers.");
        if (!result.referenceReady || !result.homographyReady) throw new Error("Vision reference was lost during replay");
        const wallEndMs = performance.now();
        const activeKeyIndexes = regionMode === "full-keys" ? result.pressedKeys : [...matchTargets(result).keys()];
        keys.push({ frame, mediaTimeMs, activeKeyIndexes });
        const processed = document.querySelector("#processed-frame") as HTMLCanvasElement;
        processed.width = canvas.width;
        processed.height = canvas.height;
        const processedContext = processed.getContext("2d");
        if (!processedContext) throw new Error("Unable to retain processed frame");
        processedContext.drawImage(canvas, 0, 0);
        snapshotRef.current = { frame, clip: videoFile.name, result,
          layout: { octaves, startingMidi: startingMidiNote, whiteKeys: 7 * octaves + 1 }, active: activeKeyIndexes, hasShadows: diagnostics !== null, mode: regionMode };
        drawSnapshot();
        drawShadowPanels(diagnostics);
        setHasShadows(diagnostics !== null);
        for (const id of ["shadow-classes", "shadow-heatmap"]) document.getElementById(id)!.dataset.frame = String(frame);
        setFrameNumber(frame);
        setProcessing(false);
        timings.push({ frame, mediaTimeMs, wallStartMs, wallEndMs,
          processMs: wallEndMs - wallStartMs, inferenceMs: null, result: null });
        frameStages.push({ frame, seekMs, workerMs: processMs, roundTripMs: wallEndMs - wallStartMs });
        if (frame % 10 === 0 || frame === labeledEnd) setStatus(`Processed frame ${frame + 1} / ${labeledEnd + 1}`);
      }
      const transitions = transitionsFromFrames(keys).filter(t => t.frame >= labeledStart && t.frame <= labeledEnd);
      const replayElapsedMs = performance.now() - replayStartedMs;
      setResult(JSON.stringify({ schemaVersion: 2, clip: videoCase.video, processedFrames: keys.length,
        runtime: { detector: "Vision WASM module worker" },
        referenceFrame: videoCase.calibration.referenceFrame,
        transitions, scores: scoreTransitions(videoCase.events, transitions, 1),
        accuracy: accuracyReport(videoCase, transitions, keys),
        performance: { ...summarizeFramePerformance(timings), replayElapsedMs,
          replayFps: keys.length * 1000 / replayElapsedMs, includesInspectionPauses: true, frameStages },
        replayMode: "ordered-paused-frame-stepping", regionMode,
        limitation: "Offline replay throughput and source-frame errors; not live FPS or physical latency. Vision automatic refresh uses worker wall time, not clip time.",
      }, null, 2));
      setStatus("Replay complete");
    } catch (error) {
      if (run === generation.current)
        setStatus(`Replay failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      replay?.dispose();
      if (replayRef.current === replay) replayRef.current = null;
      if (url) URL.revokeObjectURL(url);
      if (abortRef.current === controller) abortRef.current = null;
      if (run === generation.current) { setBusy(false); setProcessing(false); }
    }
  }

  return <main style={{ padding: 24 }}>
    <h1>CV video replay</h1>
    <p>Paused frame stepping through the production Vision worker. Use compact key intervals or a version 2 sidecar, with a verified empty reference frame.</p>
    <label>Video <input id="clip" type="file" accept="video/mp4,video/*" disabled={busy} /></label>
    <label style={{ marginLeft: 16 }}>Sidecar <input id="sidecar" type="file" accept="application/json,.json" disabled={busy} /></label>
    <label>Contact regions <select value={regionMode} disabled={busy}
      onChange={({ target: { value } }) => {
        if (value === "targets" || value === "legacy-squares" || value === "full-keys") setRegionMode(value);
      }}>
      <option value="targets">Contact rectangles</option>
      <option value="legacy-squares">Previous contact squares</option>
      <option value="full-keys">Full keys</option>
    </select></label>
    <button type="button" disabled={busy} onClick={() => void runReplay()}>
      Run replay
    </button>
    <button type="button" onClick={() => pause(!paused)}>{paused ? "Resume" : "Pause"}</button>
    <button type="button" disabled={!busy || !paused || processing} onClick={() => {
      stepRef.current = true; setProcessing(true); wakeRef.current?.();
    }}>Next frame</button>
    <button type="button" disabled={!busy} onClick={() => { abortRef.current?.abort(); replayRef.current?.dispose(); }}>Cancel replay</button>
    <label><input type="checkbox" checked={overlay} onChange={event => {
      overlayRef.current = event.target.checked; setOverlay(event.target.checked);
      drawSnapshot();
    }} />Detection overlay</label>
    <button type="button" onClick={() => void chooseFolder()}>Choose project folder</button>
    <button type="button" disabled={frameNumber === null || !folderReady || saving} onClick={() => void savePicture()}>Save picture</button>
    <p>Choose your repository folder once to save PNGs in its images_test_cases subfolder.</p>
    <p aria-live="polite">{saveStatus}</p>
    <p role="status">{status}</p>
    <p>Frame (zero-based): <span data-testid="current-frame">{frameNumber ?? "none"}</span>{busy && paused ? (processing ? " — finishing frame…" : " — paused") : ""}</p>
    <p>Overlay: yellow = key regions; blue = accepted keys; green = pressed tips; white = other tips; purple = press anchors/ranges. Key numbers are semitone offsets from the starting note.</p>
    <canvas id="detection" aria-label="Current replay frame with optional detection overlay" style={{ display: frameNumber === null ? "none" : "block", width: "100%", maxWidth: 960 }} />
    <section hidden={frameNumber === null} aria-label="Shadow diagnostics">
      <h2>Shadow classification — frame {frameNumber}</h2>
      <p>{hasShadows ? "Native effective-shadow score bands; purple = finger mask; black = invalid/unavailable pixels." : "Shadow diagnostics unavailable for this frame."}</p>
      <p>{["≤5", "5–20", "20–40", "40–60", "60–70", "70–85", "85–95", ">95"].map((label, i) => <span key={label} style={{ display: "inline-block", marginRight: 12 }}>
        <span aria-hidden="true" style={{ display: "inline-block", width: 16, height: 16, verticalAlign: "middle", background: `var(--color-${SHADOW_TOKENS[i]})`, border: "1px solid var(--color-ink)" }} /> {label}
      </span>)}</p>
      <canvas id="shadow-classes" aria-label="Shadow classification" hidden={!hasShadows} style={{ width: "100%", maxWidth: 960, imageRendering: "pixelated" }} />
      <h2>Shadow heatmap — frame {frameNumber}</h2>
      <p>Effective score: blue = 0, yellow = 50, red = 100 or greater. Negative scores clamp to 0. Purple = fingers; black = invalid. White-key scores are luma drops; black-key scores are normalized percentages. These are shadow measurements, not contact classifications.</p>
      <canvas id="shadow-heatmap" aria-label="Shadow heatmap" hidden={!hasShadows} style={{ width: "100%", maxWidth: 960, imageRendering: "pixelated" }} />
    </section>
    <video id="video" muted playsInline hidden />
    <canvas id="frame" hidden />
    <canvas id="processed-frame" hidden />
    <pre>{result}</pre>
  </main>;
}
