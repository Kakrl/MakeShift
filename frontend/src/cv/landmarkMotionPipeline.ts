import { acquireResource } from "../diagnostics/performanceMetrics";
import { LandmarkStrikeVelocity, type LandmarkHand } from "./landmarkStrikeVelocity";

const STARTUP_TIMEOUT_MS = 30_000;
const FRAME_TIMEOUT_MS = 1_000;
const MAX_BITMAP_EDGE = 720;
type Pending = {
  id: number;
  generation: number;
  cameraTimeMs: number;
  timestampMs: number;
  width: number;
  height: number;
};
function snapshotForLandmarks(canvas: HTMLCanvasElement) {
  const scale = MAX_BITMAP_EDGE / Math.max(canvas.width, canvas.height);
  if (scale >= 1) return createImageBitmap(canvas);
  return createImageBitmap(canvas, {
    resizeWidth: Math.max(1, Math.round(canvas.width * scale)),
    resizeHeight: Math.max(1, Math.round(canvas.height * scale)),
    resizeQuality: "low",
  });
}

type Reply =
  | { type: "ready" }
  | { type: "error" }
  | { type: "motion"; id: number; hands: LandmarkHand[] };

/** Optional worker with one frame in flight, including the bitmap capture. */
export class LandmarkMotionPipeline {
  readonly motion = new LandmarkStrikeVelocity();
  private worker?: Worker;
  private available = true;
  private ready = false;
  private completedFrames = 0;
  private sessionId: string | null = null;
  private generation = 0;
  private id = 0;
  private pending?: Pending;
  private timer?: ReturnType<typeof setTimeout>;
  private releaseWorker?: () => void;

  constructor(
    private createWorker = () => new Worker("/vision/hand-motion.worker.js"),
    private snapshot = snapshotForLandmarks,
    private acquireWorker = (): (() => void) => acquireResource("workers"),
  ) {}

  get diagnostics() {
    const status: "unavailable" | "ready" | "starting" =
      !this.available ? "unavailable" : this.ready ? "ready" : "starting";
    return { status, completedFrames: this.completedFrames };
  }

  reset() {
    this.generation++;
    this.motion.reset();
  }

  offer(canvas: HTMLCanvasElement, cameraTimeMs: number, timestampMs: number, sessionId: string | null) {
    if (!this.available || !Number.isFinite(cameraTimeMs)) return;
    this.setSession(sessionId);
    if (typeof createImageBitmap !== "function") {
      this.dispose();
      return;
    }
    if (!this.worker) this.start();
    if (!this.ready || !this.worker || this.pending || !sessionId) return;

    const worker = this.worker;
    const pending = {
      id: ++this.id, generation: this.generation, cameraTimeMs, timestampMs,
      width: canvas.width, height: canvas.height,
    };
    this.pending = pending;
    this.timer = setTimeout(() => this.dispose(), FRAME_TIMEOUT_MS);
    let bitmap: Promise<ImageBitmap>;
    try {
      bitmap = this.snapshot(canvas);
    } catch {
      this.dispose();
      return;
    }
    bitmap.then(image => {
      if (this.worker !== worker || this.pending !== pending || pending.generation !== this.generation) {
        image.close();
        if (this.pending === pending) this.finish();
        return;
      }
      try {
        worker.postMessage({ image, id: pending.id, timestampMs: pending.timestampMs }, [image]);
      } catch {
        image.close();
        this.dispose();
      }
    }, () => this.dispose());
  }

  setSession(sessionId: string | null) {
    if (this.sessionId === sessionId) return;
    this.sessionId = sessionId;
    this.reset();
  }

  private start() {
    try {
      const worker = this.createWorker();
      this.worker = worker;
      this.releaseWorker = this.acquireWorker();
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (this.worker !== worker) return;
        if (data.type === "ready" && !this.ready) {
          this.ready = true;
          this.finish();
        } else if (data.type === "motion" && this.pending?.id === data.id) {
          const pending = this.pending;
          this.finish();
          if (pending.generation === this.generation) {
            this.motion.observe(pending.cameraTimeMs, pending.width, pending.height, data.hands);
            this.completedFrames++;
          }
        } else {
          this.dispose();
        }
      };
      worker.onerror = event => {
        event.preventDefault();
        this.dispose();
      };
      worker.onmessageerror = () => this.dispose();
      this.timer = setTimeout(() => this.dispose(), STARTUP_TIMEOUT_MS);
    } catch {
      this.dispose();
    }
  }

  private finish() {
    clearTimeout(this.timer);
    this.pending = undefined;
  }

  dispose() {
    this.available = false;
    this.reset();
    this.finish();
    this.worker?.terminate();
    this.worker = undefined;
    this.releaseWorker?.();
    this.releaseWorker = undefined;
  }
}
