// Synthetic Vision output for recording UI tests. These tests do not exercise CV.
import type { CameraStrikeEstimate } from "../../frontend/src/events/noteEvents";
import { getKeyTargets, getWhiteKeyPolygons } from "../../frontend/src/cv/keyboardGeometry";
import { pianoKeyIndexToMidi } from "../../frontend/src/cv/noteMap";
import {
  computeHomography,
  invertHomography,
  projectPoint,
} from "../../frontend/src/cv/homography";
import type {
  VisionCameraOptions,
  VisionResult,
} from "../../frontend/src/cv/visionCameraPipeline";

export function recordingVisionFixture(fixtures: {
  keys: null | ((keys: number[]) => void);
  keyVelocities: ReadonlyMap<number, CameraStrikeEstimate>;
  markerShift: number;
  missNextDetection: boolean;
}) {
  return class Fixture {
    readonly diagnostics = { visionFrames: 0, landmarks: { status: "ready" as const, completedFrames: 0 } };
    private keys: number[] = [];
    private disposed = false;
    private geometry: VisionResult["geometry"] = null;
    private shift = NaN;
    private revision = 0;
    private requested = false;
    constructor(private options: VisionCameraOptions) {}
    start() {
      fixtures.keys = (keys) => {
        this.keys = keys;
        this.tick();
      };
      this.options.onStatus("Ready. Select Scan keyboard.", false);
    }
    setReference() {
      this.requested = true;
    }
    reset() {
      this.options.onUnavailable();
    }
    dispose() {
      this.disposed = true;
      fixtures.keys = null;
      this.options.onUnavailable();
    }
    tick() {
      if (this.disposed) return;
      const camera = this.options.camera();
      if (!camera || this.options.video()!.readyState < 2) {
        this.options.onUnavailable();
        return;
      }
      const captured = this.requested;
      this.requested = false;
      const blocked = fixtures.missNextDetection;
      fixtures.missNextDetection = false;
      if (!blocked && (this.shift !== fixtures.markerShift || captured)) {
        this.shift = fixtures.markerShift;
        this.revision++;
        const centers = [
          { x: 100, y: 100 },
          { x: 900, y: 100 },
          { x: 900, y: 900 },
          { x: 100, y: 900 },
        ].map((p) => ({ x: p.x + this.shift, y: p.y })) as NonNullable<
          VisionResult["geometry"]
        >["markerCenters"];
        const sheet = [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ];
        const sheetToFrame = computeHomography(sheet, centers)!;
        this.geometry = {
          sheetToFrame,
          frameToSheet: invertHomography(sheetToFrame)!,
          markerCenters: centers,
          keyboardOutline: centers,
          whiteKeyPolygons: getWhiteKeyPolygons(this.options.layout).map(
            (polygon) => polygon.map((p) => projectPoint(sheetToFrame, p)!),
          ) as NonNullable<VisionResult["geometry"]>["whiteKeyPolygons"],
        };
      }
      const result: VisionResult = {
        width: 1000,
        height: 1000,
        referenceReady: true,
        referenceRevision: this.revision,
        homographyReady: true,
        geometry: this.geometry,
        pressedKeys: captured ? [] : [...new Set(this.keys)].sort((a, b) => a - b),
        fingertips: [],
        pressRanges: [],
        referenceScan: blocked
          ? { status: "blocked", reason: "markers-missing-or-invalid" }
          : {
              status: captured || this.revision === 1 ? "captured" : "idle",
              reason: null,
            },
      };
      // Subsequent snapshots retain contacts; only explicit capture empties keys.
      if (!captured && !blocked)
        result.referenceScan = { status: "idle", reason: null };
      const layout = this.options.layout;
      const { white, black } = getKeyTargets(layout);
      const contacts = new Map([...white, ...black].flatMap((target, index) => {
        const midi = pianoKeyIndexToMidi(index, layout);
        if (midi === null || !result.pressedKeys.includes(midi - layout.startingMidi) || !this.geometry) return [];
        const [left, , right] = target;
        const point = projectPoint(this.geometry.sheetToFrame,
          { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 });
        return point ? [[midi - layout.startingMidi, [{ anchor: point, point }]] as const] : [];
      }));
      this.options.onFrame({
        result,
        camera,
        timestampMs: performance.now(),
        sessionId: this.options.sessionId(),
        velocities: fixtures.keyVelocities,
        contacts,
      });
    }
  };
}
