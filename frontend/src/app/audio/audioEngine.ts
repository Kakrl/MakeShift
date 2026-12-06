import {
  acquireResource,
  trackAudioContext,
  closeTrackedAudioContext,
} from "../../diagnostics/performanceMetrics";
import { loadPianoSamples, type PianoSample } from "./pianoSamples";
import { createPianoOutput, loadVolume, validVolume, volumeGain } from "./volume";
export type AudioStatus = "idle" | "loading" | "ready" | "suspended" | "error";
export interface RenderReceipt {
  type: "rendered-note";
  session: number;
  press: number;
  sampleFrame: number;
  blockFrames: number;
}
const FOREGROUND_RESUME_TIMEOUT_MS = 1500;
export type PedalState = { sustain: boolean; sostenuto: boolean; soft: boolean };
type AudioCommand =
  | ({ type: "pedals"; version: 1; session: number } & PedalState)
  | { type: "reset" | "release-all"; session: number }
  | {
      type: "note-on";
      session: number;
      press: number;
      note: number;
      velocity: number;
    }
  | { type: "note-off"; session: number; press: number };

/** Owns one context. Call initialize only from a user gesture. */
export class BrowserAudio {
  /** The verification runner always supplies this observer. Ordinary playback
   * uses the same graph without generating measurement messages. */
  constructor(private readonly renderObserver?: (receipt: RenderReceipt) => void) {}

  renderClock() {
    if (!this.context || this.context.state !== "running") throw new Error("Audio clock is not running");
    const before = performance.now();
    const audioSeconds = this.context.currentTime;
    const after = performance.now();
    return { performanceMs: (before + after) / 2, audioSeconds, bracketMs: after - before,
      sampleRate: this.context.sampleRate, state: this.context.state };
  }
  private outputGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private releaseOutput: (() => void) | undefined;
  private volume: number | null = null;

  setVolume(value: number) {
    if (!validVolume(value)) return;
    this.volume = value;
    const param = this.node?.parameters.get("volume");
    if (param && this.context) {
      const now = this.context.currentTime;
      param.cancelAndHoldAtTime(now);
      param.linearRampToValueAtTime(volumeGain(value), now + 0.03);
    }
  }

  private disconnectOutput() {
    this.outputGain?.disconnect();
    this.compressor?.disconnect();
    this.outputGain = null;
    this.compressor = null;
    this.releaseOutput?.();
    this.releaseOutput = undefined;
  }
  private releaseNode: (() => void) | undefined;
  private context: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private initializing: Promise<void> | null = null;
  private samples: PianoSample[] | null = null;
  private loading: AbortController | null = null;
  private session = 0;
  private press = 0;
  private outstanding = 0;
  private recovering = false;
  private onDrained: (() => void) | null = null;
  private inputPaused = false;
  private generation = 0;
  private invalidationListeners = new Set<() => void>();
  status: AudioStatus = "idle";
  error = "";

  /** Shared sessions retire their presses whenever this transport invalidates them. */
  subscribeInvalidation(listener: () => void): () => void {
    this.invalidationListeners.add(listener);
    return () => {
      this.invalidationListeners.delete(listener);
    };
  }

  private invalidate() {
    for (const listener of this.invalidationListeners) {
      try {
        listener();
      } catch {
        /* One owner cannot prevent transport recovery. */
      }
    }
  }

  private reset() {
    this.session++;
    this.press = 0;
    if (this.node) {
      this.node.port.postMessage({ type: "reset", session: this.session });
      this.outstanding++;
    }
    this.invalidate();
  }

  initialize(): Promise<void> {
    if (this.initializing) return this.initializing;
    if (this.status === "ready" && this.context?.state === "running")
      return Promise.resolve();
    const generation = ++this.generation;
    const task = this.start(generation);
    this.initializing = task;
    void task
      .finally(() => {
        if (this.initializing === task) this.initializing = null;
      })
      .catch(() => {});
    return task;
  }

  /** Reuse a graph previously initialized by a gesture. */
  async resumeAfterBackground(): Promise<boolean> {
    const { context, node } = this;
    if (!context || !node || context.state === "closed" || this.initializing)
      return false;

    const generation = this.generation;
    let finished = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let drained: (() => void) | undefined;
    const resume = async () => {
      if (context.state !== "running") await context.resume();
      if (finished || generation !== this.generation || node !== this.node ||
          context.state !== "running")
        return false;
      // The suspended worklet may still owe an acknowledgement for the reset.
      if (this.recovering) await new Promise<void>(resolve => {
        drained = resolve;
        this.onDrained = resolve;
      });
      return true;
    };
    try {
      const ready = await Promise.race([
        resume(),
        new Promise<false>(resolve => {
          timeout = setTimeout(() => resolve(false), FOREGROUND_RESUME_TIMEOUT_MS);
        }),
      ]);
      if (!ready || generation !== this.generation || node !== this.node ||
          context.state !== "running" || this.recovering) return false;
      this.status = "ready";
      return true;
    } catch {
      return false;
    } finally {
      finished = true;
      clearTimeout(timeout);
      if (this.onDrained === drained) this.onDrained = null;
    }
  }

  private async start(generation: number) {
    this.status = "loading";
    this.error = "";
    try {
      if (!this.context || this.context.state === "closed") {
        this.samples = null;
        this.context = trackAudioContext(
          new AudioContext({ latencyHint: "interactive" }),
        );
      }
      const context = this.context;
      const loading = new AbortController();
      this.loading = loading;
      // Invoke resume before any await to retain user activation.
      const resumed = context.resume();
      const loaded = this.node
        ? Promise.resolve()
        : context.audioWorklet.addModule("/audio/piano-worklet.js");
      const [, , samples] = await Promise.all([
        resumed,
        loaded,
        this.samples
          ? Promise.resolve(this.samples)
          : loadPianoSamples(context, loading.signal),
      ]);
      if (generation !== this.generation) return;
      this.samples = samples;
      if (context.state !== "running")
        throw new Error("Audio is suspended. Select Turn on sound to retry.");
      if (!this.node) {
        const node = new AudioWorkletNode(context, "makeshift-piano", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { samples, measureOutput: !!this.renderObserver },
          parameterData: { volume: volumeGain(this.volume ?? loadVolume()) },
        });
        this.node = node;
        this.releaseNode = acquireResource("audioNodes");
        this.outstanding = 0;
        this.recovering = false;
        let ready: () => void;
        let failed: (error: Error) => void;
        const prepared = new Promise<void>((resolve, reject) => {
          ready = resolve;
          failed = reject;
        });
        const timeout = setTimeout(
          () =>
            failed(
              new Error(
                "Piano initialization timed out. Select Turn on sound to retry.",
              ),
            ),
          10000,
        );
        const aborted = () =>
          failed(new Error("Piano initialization cancelled"));
        loading.signal.addEventListener("abort", aborted, { once: true });
        node.port.onmessage = ({ data }) => {
          if (this.node !== node) return;
          if (data === "ready") {
            ready();
            return;
          }
          if (data?.type === "rendered-note") {
            if (data.session === this.session && Number.isSafeInteger(data.press) && data.press > 0 &&
                Number.isSafeInteger(data.sampleFrame) && data.sampleFrame >= 0 &&
                Number.isSafeInteger(data.blockFrames) && data.blockFrames > 0)
              this.renderObserver?.(data);
            return;
          }
          if (!Number.isSafeInteger(data) || data < 1) return;
          this.outstanding = Math.max(0, this.outstanding - data);
          if (this.outstanding === 0) {
            this.recovering = false;
            this.onDrained?.();
          }
        };
        node.onprocessorerror = () => {
          if (this.node !== node) return;
          failed(
            new Error("Audio processing failed. Select Turn on sound to retry."),
          );
          this.status = "error";
          this.error = "Audio processing failed. Select Turn on sound to retry.";
          node.disconnect();
          this.disconnectOutput();
          node.port.close();
          this.releaseNode?.();
          if (this.node === node) this.node = null;
          this.outstanding = 0;
          this.recovering = false;
          this.invalidate();
        };
        try {
          await prepared;
        } finally {
          clearTimeout(timeout);
          loading.signal.removeEventListener("abort", aborted);
        }
        if (generation !== this.generation) return;
        if (context.state !== "running")
          throw new Error("Audio is suspended. Select Turn on sound to retry.");
        const { gain, compressor } = createPianoOutput(context);
        this.outputGain = gain;
        this.compressor = compressor;
        const releaseGain = acquireResource("audioNodes");
        const releaseCompressor = acquireResource("audioNodes");
        this.releaseOutput = () => { releaseGain(); releaseCompressor(); };
        node.connect(gain);
        context.onstatechange = () => {
          if (context !== this.context || context.state === "running") return;
          this.status = "suspended";
          this.releaseAll();
        };
      }
      if (!this.recovering) this.reset();
      this.status = "ready";
    } catch (error) {
      if (generation !== this.generation) return;
      this.loading?.abort();
      this.samples = null;
      this.status = "error";
      this.error =
        error instanceof Error ? error.message : "Audio initialization failed.";
      this.node?.disconnect();
      this.disconnectOutput();
      this.node?.port.close();
      this.releaseNode?.();
      this.node = null;
      this.invalidate();
      const context = this.context;
      this.context = null;
      if (context) {
        context.onstatechange = null;
        await closeTrackedAudioContext(context).catch(() => {});
      }
      throw new Error(this.error);
    }
  }

  private send(event: AudioCommand): boolean {
    if (
      !this.node ||
      this.context?.state !== "running" ||
      this.status !== "ready" ||
      this.recovering
    )
      return false;
    if (this.outstanding >= 64) {
      this.recovering = true;
      this.reset(); // Reject input until the reset is consumed; never drop only a release.
      return false;
    }
    this.node.port.postMessage(event);
    this.outstanding++;
    return true;
  }

  setPedals(state: PedalState) {
    if (!state || [state.sustain, state.sostenuto, state.soft].some(value => typeof value !== "boolean")) return false;
    if (this.inputPaused && (state.sustain || state.sostenuto || state.soft)) return false;
    return this.send({ type: "pedals", version: 1, session: this.session, sustain: state.sustain, sostenuto: state.sostenuto, soft: state.soft });
  }

  /** Retire live/other-player identities while preserving the loaded audio graph. */
  claimPlayback() {
    if (this.status !== "ready" || this.recovering) return false;
    if (this.outstanding >= 64) { this.releaseAll(); return false; }
    this.recovering = true;
    this.reset(); // Reentrant live-session releaseAll is suppressed by recovering.
    this.inputPaused = false;
    this.recovering = false;
    return true;
  }

  silencePlayback() { return this.send({ type: "release-all", session: this.session }); }

  /** Ordered voice/pedal clear without transport invalidation or context restart. */
  pauseInput() {
    this.inputPaused = true;
    if (this.status === "ready") this.send({ type: "release-all", session: this.session });
  }
  resumeInput() { this.inputPaused = false; }
  get isInputPaused() { return this.inputPaused; }

  noteOn(
    note: number,
    velocity = 0.8,
  ): { session: number; press: number } | null {
    if (
      this.inputPaused ||
      !Number.isInteger(note) ||
      note < 0 ||
      note > 127 ||
      !Number.isFinite(velocity) ||
      velocity <= 0 ||
      velocity > 1
    )
      return null;
    const token = { session: this.session, press: ++this.press };
    return this.send({ type: "note-on", ...token, note, velocity })
      ? token
      : null;
  }

  noteOff(token: { session: number; press: number }) {
    if (token.session !== this.session) return false;
    return this.send({ type: "note-off", ...token });
  }

  releaseAll() {
    if (!this.recovering) {
      this.recovering = true;
      this.reset();
    }
  }

  async close() {
    const generation = ++this.generation;
    this.loading?.abort();
    this.loading = null;
    this.samples = null;
    this.initializing = null;
    this.node?.disconnect();
    this.disconnectOutput();
    this.node?.port.close();
    this.releaseNode?.();
    this.node = null;
    this.invalidate();
    const context = this.context;
    this.context = null;
    if (context) {
      context.onstatechange = null;
      await closeTrackedAudioContext(context);
    }
    if (generation !== this.generation) return;
    this.status = "idle";
    this.outstanding = 0;
    this.recovering = false;
  }
}

export const browserAudio = new BrowserAudio();
