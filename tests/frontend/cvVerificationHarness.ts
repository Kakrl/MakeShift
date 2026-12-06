/** Browser integration helpers for /cv-verification; fixtures stay local. */
import { VisionReplay } from "../../frontend/src/cv/visionReplay";
import { createTargetPressMatcher } from "../../frontend/src/cv/keyboardGeometry";
import { BrowserAudio, type RenderReceipt } from "../../frontend/src/app/audio/audioEngine";
import { transitionsFromFrames, type ActiveKeyFrame } from "../../frontend/src/cv/videoEvaluation";
import { accuracyReport, distribution, evaluateSheet, mapAudioFrame,
  parseSheetCases, parseVerificationClip } from "./cvVerification";

function bounded<T>(promise: Promise<T>, signal: AbortSignal, ms = 30_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const finish = (error?: unknown, value?: T) => {
      clearTimeout(timer); signal.removeEventListener("abort", abort);
      if (error) reject(error); else resolve(value as T);
    };
    const abort = () => finish(new Error("Verification cancelled"));
    const timer = setTimeout(() => finish(new Error("Verification operation timed out")), ms);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    promise.then(value => finish(undefined, value), finish);
  });
}
function mediaEvent(video: HTMLVideoElement, name: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const clean = () => {
      clearTimeout(timer);
      video.removeEventListener(name, done); video.removeEventListener("error", fail);
      signal.removeEventListener("abort", abort);
    };
    const done = () => { clean(); resolve(); };
    const fail = () => { clean(); reject(new Error(`Video ${name} failed`)); };
    const abort = () => { clean(); reject(new Error("Verification cancelled")); };
    const timer = setTimeout(() => { clean(); reject(new Error(`Video ${name} timed out`)); }, 30_000);
    video.addEventListener(name, done, { once: true });
    video.addEventListener("error", fail, { once: true });
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

export async function runSheetDiscovery(files: readonly File[], manifest: unknown, signal: AbortSignal) {
  const cases = parseSheetCases(manifest);
  const results = [];
  for (const entry of cases) {
    signal.throwIfAborted();
    const file = files.find(f => f.name === entry.image);
    if (!file) throw new Error(`Missing image: ${entry.image}`);
    const bitmap = await bounded(createImageBitmap(file), signal);
    const replay = new VisionReplay(); // A new worker/reference for EVERY image.
    const abort = () => replay.dispose();
    signal.addEventListener("abort", abort, { once: true });
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas unavailable");
      context.drawImage(bitmap, 0, 0);
      const reply = await replay.process(context.getImageData(0, 0, canvas.width, canvas.height).data,
        canvas.width, canvas.height, entry.octaves, true);
      results.push({ image: entry.image, reason: entry.reason, width: canvas.width, height: canvas.height,
        ...evaluateSheet(reply.result, entry.expected), processMs: reply.processMs });
    } finally {
      bitmap.close(); replay.dispose(); signal.removeEventListener("abort", abort);
    }
  }
  return { suite: "sheet-discovery", status: cases.length ? "complete" : "pending-fixtures",
    passed: cases.length ? results.every(r => r.passed) : null, cases: results,
    unexpectedAccepts: results.filter(r => r.accepted && r.expected === "fail").map(r => r.image),
    unexpectedRejects: results.filter(r => !r.accepted && r.expected === "pass").map(r => r.image),
    coordinateConvention: "Unmirrored x-right/y-down, clockwise IDs 0,1,2,3; minimum area 400 px²",
    coverage: "Sheet detection and basic geometry validity; precise overlay alignment excluded" };
}

type Trial = { session: number; press: number; frame: number; keyIndex: number;
  frameAvailableMs: number; phase: "startup" | "warm"; receipt?: RenderReceipt; ackReceivedMs?: number };

/** Normal-speed decoding, newest available frame, at most one Vision request.
 * Start is callback entry BEFORE draw/readback. Video decode is outside boundary. */
export async function runLatency(video: HTMLVideoElement, file: File, labels: unknown,
  signal: AbortSignal, progress: (message: string) => void) {
  const clip = parseVerificationClip(labels);
  if (clip.video !== file.name) throw new Error("Labels must name the supplied video");
  const { octaves, startingMidiNote } = clip.calibration.keyboard;
  const { startFrame, endFrame } = clip.annotation.fullyLabeledRange;
  if (endFrame > 100_000) throw new Error("Split recordings into clips below 100,000 frames");
  const trials: Trial[] = [];
  const pending = new Map<string, Trial>();
  const audio = new BrowserAudio(receipt => {
    const key = `${receipt.session}:${receipt.press}`;
    const trial = pending.get(key);
    if (!trial) return; // Old/duplicate session and press acknowledgments cannot mix.
    trial.receipt = receipt;
    trial.ackReceivedMs = performance.now();
    pending.delete(key);
  });
  audio.setVolume(50); // Fixed unity volume; ignore saved mute/volume settings.
  const audioStartedMs = performance.now();
  // Called synchronously from Run's click, retaining user activation.
  const initialized = audio.initialize();
  void initialized.catch(() => {});
  const replay = new VisionReplay();
  const url = URL.createObjectURL(file);
  const abort = () => { replay.dispose(); video.pause(); void audio.close(); };
  signal.addEventListener("abort", abort, { once: true });
  const unsubscribe = audio.subscribeInvalidation(() => {
    if (playing) interrupted = true;
  });
  let playing = false, interrupted = false, callbackId = 0;
  try {
    const loaded = mediaEvent(video, "loadeddata", signal);
    video.src = url;
    await loaded;
    await bounded(initialized, signal);
    const initializationMs = performance.now() - audioStartedMs;
    if (!video.requestVideoFrameCallback) throw new Error("requestVideoFrameCallback is required");
    if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) ||
        endFrame / clip.framesPerSecond >= video.duration) throw new Error("Labeled range exceeds video duration");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas unavailable");
    const seeked = mediaEvent(video, "seeked", signal);
    video.currentTime = clip.calibration.referenceFrame / clip.framesPerSecond;
    await seeked;
    context.drawImage(video, 0, 0);
    const reference = await replay.process(context.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width, canvas.height, octaves, true);
    if (!evaluateSheet(reference.result, "pass").passed) throw new Error("Empty reference capture failed");
    const referenceRevision = reference.result.referenceRevision;
    const clock = audio.renderClock();
    const matchTargets = createTargetPressMatcher({ octaves, startingMidi: startingMidiNote, whiteKeys: 7 * octaves + 1 });
    const active = new Map<number, { session: number; press: number }>();
    const frames: ActiveKeyFrame[] = [];
    const stages: { frame: number; availableMs: number; deliveredMs: number; processMs: number; mediaTime: number }[] = [];
    let busy = false, lastFrame = clip.calibration.referenceFrame, skippedFrames = 0;
    let completed = false, inFlight: Promise<void> = Promise.resolve();
    const playbackStartedMs = performance.now();
    playing = true;
    await bounded(new Promise<void>((resolve, reject) => {
      const finish = () => {
        if (completed) return;
        completed = true;
        video.cancelVideoFrameCallback(callbackId);
        video.removeEventListener("ended", ended);
        video.pause();
        void inFlight.then(resolve, reject);
      };
      const ended = () => finish();
      video.addEventListener("ended", ended, { once: true });
      const tick: VideoFrameRequestCallback = (_now, metadata) => {
        const availableMs = performance.now();
        if (completed || signal.aborted) return;
        callbackId = video.requestVideoFrameCallback(tick);
        const frame = Math.round(metadata.mediaTime * clip.framesPerSecond);
        if (frame > endFrame) { finish(); return; }
        if (busy || frame <= lastFrame) return;
        skippedFrames += Math.max(0, frame - lastFrame - 1);
        lastFrame = frame;
        busy = true;
        inFlight = (async () => {
          if (interrupted || audio.status !== "ready" || document.hidden) throw new Error("Audio/playback interrupted; run again");
          context.drawImage(video, 0, 0);
          const reply = await replay.process(context.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width, canvas.height, octaves, false);
          signal.throwIfAborted();
          const deliveredMs = performance.now();
          if (deliveredMs - availableMs >= 500) throw new Error("Stale Vision result (>=500 ms)");
          if (!reply.result.referenceReady || !reply.result.homographyReady || reply.result.referenceRevision !== referenceRevision)
            throw new Error("Reference lost or refreshed during latency run; shorten clip");
          const keys = [...matchTargets(reply.result).keys()];
          frames.push({ frame, mediaTimeMs: metadata.mediaTime * 1000, activeKeyIndexes: keys });
          stages.push({ frame, availableMs, deliveredMs, processMs: reply.processMs, mediaTime: metadata.mediaTime });
          // Same release-before-onset ordering and production BrowserAudio owner.
          for (const [key, token] of active) if (!keys.includes(key)) {
            if (!audio.noteOff(token)) throw new Error("Audio release transport rejected");
            active.delete(key);
          }
          // Fully process pre-roll for CV state, but start musical input at labeledStart.
          if (frame >= startFrame) for (const key of keys) if (!active.has(key)) {
            if (pending.size >= 64) throw new Error("Render acknowledgment queue exceeded 64");
            const token = audio.noteOn(startingMidiNote + key, 0.45);
            if (!token) throw new Error("Audio onset transport rejected");
            const trial: Trial = { ...token, frame, keyIndex: key, frameAvailableMs: availableMs,
              phase: trials.length === 0 ? "startup" : "warm" };
            trials.push(trial); pending.set(`${token.session}:${token.press}`, trial); active.set(key, token);
          }
          if (frame % 10 === 0) progress(`Latency: frame ${frame} / ${endFrame}`);
        })();
        void inFlight.then(() => { busy = false; if (frame === endFrame) finish(); }, error => {
          completed = true; video.cancelVideoFrameCallback(callbackId);
          video.removeEventListener("ended", ended); video.pause(); reject(error);
        });
      };
      callbackId = video.requestVideoFrameCallback(tick);
      void video.play().catch(reject);
    }), signal, Math.max(30_000, video.duration * 1000 + 30_000));
    video.cancelVideoFrameCallback(callbackId);
    // Bounded drain; missing output is retained explicitly instead of inventing a sample.
    const drainEnd = performance.now() + 1000;
    while (pending.size && performance.now() < drainEnd) await bounded(new Promise<void>(resolve => setTimeout(resolve, 10)), signal);
    if (interrupted || audio.status !== "ready") throw new Error("Audio interrupted during render drain");
    const endClock = audio.renderClock();
    const maxBlockFrames = Math.max(128, ...trials.map(t => t.receipt?.blockFrames ?? 0));
    const quantumMs = maxBlockFrames * 1000 / clock.sampleRate;
    const offset = (c: typeof clock) => c.performanceMs - c.audioSeconds * 1000;
    const clockDriftMs = Math.abs(offset(endClock) - offset(clock));
    const uncertaintyMs = quantumMs + Math.max(clock.bracketMs, endClock.bracketMs) / 2;
    const clockValid = clockDriftMs <= 2 * uncertaintyMs;
    const rendered = trials.map(t => ({ ...t, latencyMs: t.receipt
      ? mapAudioFrame(t.receipt.sampleFrame, clock.sampleRate, clock) - t.frameAvailableMs : null }));
    if (rendered.some(t => t.latencyMs !== null && t.latencyMs < -uncertaintyMs)) throw new Error("Audio clock mapping produced impossible negative latency");
    const transitions = transitionsFromFrames(frames).filter(t => t.frame >= startFrame && t.frame <= endFrame);
    const detection = accuracyReport(clip, transitions, frames);
    // Wider matching exposes slow detections; still one-to-one by pitch, with misses retained.
    const timingMatches = accuracyReport(clip, transitions, frames, Math.ceil(clip.framesPerSecond));
    const matchedOnsets = new Set(timingMatches.scores.press.matches.map(m => `${m.predicted.frame}:${m.predicted.keyIndex}`));
    const population = rendered.filter(t => matchedOnsets.has(`${t.frame}:${t.keyIndex}`));
    const durations = (phase?: string) => population.filter(t => t.latencyMs !== null && (!phase || t.phase === phase)).map(t => t.latencyMs as number);
    return { suite: "latency", status: "complete", clip: clip.video,
      passed: null, // Measurement report; no physical-output requirement is asserted.
      initializationMs, sampleRate: clock.sampleRate, width: canvas.width, height: canvas.height,
      nominalFps: clip.framesPerSecond, skippedFrames, processedFrames: frames.length,
      playbackElapsedMs: performance.now() - playbackStartedMs, detection,
      detectionTiming: { ...timingMatches.sourceTiming, toleranceFrames: Math.ceil(clip.framesPerSecond),
        unmatchedPresses: timingMatches.scores.press.unmatchedExpected, unmatchedReleases: timingMatches.scores.release.unmatchedExpected },
      frameToAudioWorklet: { all: distribution(durations()), startup: distribution(durations("startup")), warm: distribution(durations("warm")),
        clockValid, clockDriftMs, uncertaintyMs, startClock: clock, endClock,
        complete: clockValid && population.length > 0 && pending.size === 0,
        missingAcknowledgments: rendered.filter(t => !t.receipt).map(t => ({ session: t.session, press: t.press, frame: t.frame })),
        unmatchedDetectedPresses: rendered.length - population.length,
        endpoint: "First nonzero contribution of the matched voice after sample offset, attack and unity volume, before output compressor",
        start: "requestVideoFrameCallback entry before canvas readback; decoding and camera capture excluded",
        clockMethod: "Bracketed AudioContext.currentTime anchor; quantum plus bracket uncertainty; end-anchor drift validation; ack receipt is diagnostic only",
        phases: "First detected onset is startup (loaded graph); subsequent onsets warm. Initialization reported separately.",
        trials: rendered },
      stages, limitation: "Normal-speed recorded video, not live camera. Test event bridge uses production contact matcher and BrowserAudio, bypassing Home readiness/count-in/React/MIDI. No OS/device/output latency or physical test." };
  } finally {
    playing = false; unsubscribe(); video.cancelVideoFrameCallback?.(callbackId);
    signal.removeEventListener("abort", abort);
    video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
    replay.dispose(); await audio.close();
  }
}
