import { validCorners, type CameraSignature } from "../cv/calibration";
import type { Point } from "../cv/types";
import type { BrowserAudio } from "../app/audio/audioEngine";
import { createAudioSink } from "./audioSession";
import { NoteSession, type DispatchResult, type Delivery } from "./noteSession";
import { DEFAULT_LAYOUT, sameLayout, sameKeyboardGeometry, paperOctaves, usableLayout, type KeyboardLayout } from "../cv/keyboardLayout";
import { loadKeyboardLayout, subscribeKeyboardLayout } from "../lib/keyboardSettings";

export type LiveState =
  | "stopped"
  | "starting"
  | "ready"
  | "playing"
  | "interrupted"
  | "error";
export const TRACKING_TIMEOUT_MS = 500;
export type SheetReason = "camera-unavailable" | "layout-changed" | "markers-unavailable";
export type ReadinessReason = SheetReason | "backgrounded" | "tracking-paused" | "tracking-failed" |
  "audio-interrupted" | "audio-error" | "count-in-audio" | "audio-required" | "starting" | "ready" | "playing";
export const RECOVERY_COPY: Record<ReadinessReason, string> = {
  "camera-unavailable": "Camera unavailable. Reconnect or enable the camera to continue.",
  "layout-changed": "Keyboard changed. Move your hands off the paper, then select Scan keyboard.",
  "markers-unavailable": "Move your hands off the paper, then select Scan keyboard.",
  "backgrounded": "Playing stopped in the background. Return and wait for tracking to reconnect.",
  "tracking-paused": "Tracking paused. Keep the camera view clear while tracking reconnects.",
  "tracking-failed": "Tracking could not reconnect. Reload the tracker, then select Turn on sound when tracking is ready.",
  "audio-interrupted": "Audio interrupted. Select Turn on sound to continue.",
  "audio-error": "Audio could not start. Select Turn on sound to retry; check browser audio permissions.",
  "count-in-audio": "Count-in audio could not start. Select Turn on sound to retry.",
  "audio-required": "Tracking ready. Select Turn on sound to continue.",
  "starting": "Turning on sound…", "ready": "Audio ready.", "playing": "Playing",
};
export type LiveStatus = Readonly<{
  state: LiveState;
  reason: ReadinessReason;
  action: "enable-audio" | "reload" | "wait" | "none";
  message: string;
  canStart: boolean;
}>;

/** Readiness owner. Only receive() can deliver detected events to audio. */
export class LiveSession {
  private state: LiveState = "stopped";
  private sheetAt = -Infinity;
  private trackingAt = -Infinity;
  private sheetKey = "";
  private generation = 0;
  private sequence = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private notes: NoteSession;
  private sink: ReturnType<typeof createAudioSink>;
  private hidden = false;
  private resumeOnReturn = false;
  private detectorFailed = false;
  private sheetIssue: SheetReason | null = "markers-unavailable";
  private audioIssue: "audio-interrupted" | "audio-error" | "count-in-audio" | null = null;
  private configuredLayout: Readonly<KeyboardLayout> = DEFAULT_LAYOUT;
  private pitchChangedAt = -Infinity;

  get layout() { return this.configuredLayout; }
  setLayout(layout: KeyboardLayout) {
    if (sameLayout(this.configuredLayout, layout)) return;
    if (sameKeyboardGeometry(this.configuredLayout, layout)) {
      this.pitchChangedAt = this.now();
      if (this.state === "playing") {
        // Silence existing voices but keep their physical press identities until release.
        this.pauseInput();
        this.resumeInput();
      }
      this.configuredLayout = Object.freeze({ ...layout });
      this.emit();
      return;
    }
    this.configuredLayout = Object.freeze({ ...layout });
    this.invalidateLayout();
  }
  private invalidateLayout() {
    this.resumeOnReturn = false;
    this.sheetAt = -Infinity;
    this.sheetIssue = "layout-changed";
    this.interrupt();
  }

  constructor(
    private audio: BrowserAudio,
    private now = () => performance.now(),
  ) {
    this.sink = createAudioSink(audio);
    this.notes = new NoteSession(this.sink, now);
  }

  /** Attach in an effect; construction has no browser resources or subscriptions. */
  attach(canChangePitch = () => true) {
    this.setLayout(loadKeyboardLayout());
    const unsubscribeLayout = subscribeKeyboardLayout((change) => {
      const layout = loadKeyboardLayout();
      if (change === "reset") {
        this.configuredLayout = layout;
        this.invalidateLayout();
      } else if (!sameKeyboardGeometry(this.layout, layout) || canChangePitch()) {
        this.setLayout(layout);
      }
    });
    const unsubscribe = this.audio.subscribeInvalidation(() => {
      // initialize() resets its transport before reporting ready.
      if (this.state === "playing" || this.state === "ready") {
        this.audioIssue = "audio-interrupted";
        this.interrupt();
      }
    });
    return () => {
      this.stop();
      clearTimeout(this.timer);
      unsubscribe();
      unsubscribeLayout();
    };
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private emit() {
    for (const listener of this.listeners) listener();
  }
  private fresh() {
    return (
      !this.hidden &&
      Number.isFinite(this.sheetAt) &&
      this.now() - this.trackingAt < TRACKING_TIMEOUT_MS
    );
  }
  get status(): LiveStatus {
    // Precedence: background, camera/layout/markers, tracking, audio, lifecycle.
    const reason: ReadinessReason = this.hidden ? "backgrounded" :
      this.sheetIssue ?? (this.detectorFailed ? "tracking-failed" : !this.fresh() ? "tracking-paused" :
        this.state === "starting" ? "starting" : this.audioIssue ??
        (this.state === "playing" ? "playing" : this.state === "ready" ? "ready" : "audio-required"));
    return Object.freeze({
      state: this.state, reason,
      action: reason === "tracking-failed" ? "reload" : this.fresh() && !["starting", "playing", "ready"].includes(reason)
        ? "enable-audio" : ["playing", "ready"].includes(reason) ? "none" : "wait",
      message: RECOVERY_COPY[reason],
      canStart: this.fresh(),
    });
  }
  get sessionId() {
    return this.notes.sessionId;
  }

  subscribeNotes(listener: (delivery: Delivery) => void) {
    return this.notes.subscribe(listener);
  }

  flushNotes() {
    this.notes.flushObservers();
  }

  pauseInput() {
    this.notes.pauseInput();
    this.sink.pauseInput();
  }
  resumeInput() {
    this.notes.resumeInput();
    this.audio.resumeInput();
  }

  private expireBeforeRefresh() {
    if (["starting", "ready", "playing"].includes(this.state) && !this.fresh())
      this.interrupt();
  }

  /** A complete live marker scan of the selected layout readies the sheet (#312). */
  observeSheet(
    camera: CameraSignature | null,
    corners: Point[] | null,
  ) {
    this.expireBeforeRefresh();
    if (!camera || !corners || !validCorners(corners, camera) || !usableLayout(this.layout)) {
      this.sheetAt = -Infinity;
      this.sheetIssue = !camera ? "camera-unavailable" :
        !usableLayout(this.layout) ? "layout-changed" : "markers-unavailable";
      this.interrupt();
      return false;
    }
    this.sheetIssue = null;
    return this.acceptSheet(`${this.layout.octaves}:${paperOctaves(this.layout)}:${!!this.layout.paperFitOverride}`);
  }
  private acceptSheet(key: string) {
    if (this.sheetKey && key !== this.sheetKey) {
      this.resumeOnReturn = false;
      this.interrupt();
    }
    this.sheetKey = key;
    const wasFresh = this.fresh();
    this.sheetAt = this.now();
    this.watch(wasFresh);
    return true;
  }
  /** Successful inference, including an empty frame, is usable tracking. */
  observeTracking() {
    this.expireBeforeRefresh();
    this.detectorFailed = false;
    const wasFresh = this.fresh();
    this.trackingAt = this.now();
    this.watch(wasFresh);
  }
  trackingFailed() {
    this.detectorFailed = true;
    this.trackingAt = -Infinity;
    this.interrupt();
  }
  private watch(wasFresh: boolean) {
    clearTimeout(this.timer);
    const remaining = this.trackingAt + TRACKING_TIMEOUT_MS - this.now();
    if (Number.isFinite(this.sheetAt) && remaining > 0)
      this.timer = setTimeout(() => {
        this.interrupt();
      }, remaining);
    if (wasFresh !== this.fresh()) {
      if (this.resumeOnReturn && this.fresh()) {
        this.resumeOnReturn = false;
        void this.resumePlaying();
      } else {
        this.emit();
      }
    }
  }
  setHidden(hidden: boolean) {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    this.sheetAt = this.trackingAt = -Infinity;
    clearTimeout(this.timer);
    if (hidden) {
      this.resumeOnReturn = this.state === "playing";
      this.interrupt();
    } else this.emit();
  }
  private async resumePlaying() {
    const ready = await this.prepareAudio(async () => {
      if (!await this.audio.resumeAfterBackground())
        throw new Error("Piano audio could not resume");
    }, "audio-interrupted");
    if (ready) this.play();
  }
  prepare(): Promise<boolean> {
    return this.prepareAudio(() => this.audio.initialize(), "audio-error");
  }
  private async prepareAudio(
    start: () => Promise<void>,
    failure: "audio-error" | "audio-interrupted",
  ): Promise<boolean> {
    if (!this.fresh() || this.state === "starting" || this.state === "playing")
      return false;
    const request = ++this.generation;
    this.audioIssue = null;
    this.state = "starting";
    this.emit();
    try {
      await start();
      if (request !== this.generation) return false;
      if (!this.fresh() || this.audio.status !== "ready") {
        this.interrupt();
        return false;
      }
      this.state = "ready";
      this.emit();
      return true;
    } catch {
      if (request !== this.generation) return false;
      this.audioIssue = failure;
      this.state = failure === "audio-error" ? "error" : "interrupted";
      this.resumeInput();
      this.emit();
      return false;
    }
  }
  play(): string | null {
    if (
      this.state !== "ready" ||
      !this.fresh() ||
      this.audio.status !== "ready"
    )
      return null;
    const id = this.notes.start();
    this.sequence = 0;
    this.state = "playing";
    this.emit();
    return id;
  }
  acceptsFrame(sessionId: string | null, timestampMs: number) {
    return sessionId !== null && sessionId === this.sessionId && timestampMs >= this.pitchChangedAt;
  }
  /** Local CV producer API; retain the captured identity to reject obsolete input.
   * Use either these methods or receive() for a session, never mixed producers.
   */
  noteOn(sessionId: string, pressId: number, pitch: number, velocity: number, timestampMs = this.now()): DispatchResult {
    if (sessionId !== this.sessionId) return "stale";
    return this.receive({
      version: 1, sessionId, sequence: ++this.sequence,
      timestampMs, type: "note-on", pressId, pitch, velocity,
    });
  }
  noteOff(sessionId: string, pressId: number, pitch: number, timestampMs = this.now()): DispatchResult {
    if (sessionId !== this.sessionId) return "stale";
    return this.receive({
      version: 1, sessionId, sequence: ++this.sequence,
      timestampMs, type: "note-off", pressId, pitch,
    });
  }
  receive(
    value: unknown,
    clock?: { sourceOriginMs: number; mainOriginMs: number },
  ): DispatchResult {
    if (this.state !== "playing") return "stale";
    if (!this.fresh() || this.audio.status !== "ready") {
      this.interrupt();
      return "interrupted";
    }
    const result = this.notes.receive(value, clock);
    if (!this.notes.sessionId)
      this.interrupt();
    return result;
  }
  stop() {
    this.resumeOnReturn = false;
    this.end("stopped");
  }
  interrupt(reason?: "count-in-audio") {
    if (reason) this.audioIssue = reason;
    if (["starting", "ready", "playing"].includes(this.state)) {
      this.end("interrupted");
    } else {
      // Readiness can change while idle without ending another session or take.
      this.emit();
    }
  }
  private end(state: LiveState) {
    this.generation++;
    const changed = this.state !== state;
    this.state = state; // Retire before audio invalidation can reenter.
    this.notes.stop();
    this.resumeInput();
    if (changed) this.emit();
  }
}
