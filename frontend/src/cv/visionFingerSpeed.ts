import { CAMERA_SOFT_VELOCITY, STRONG_STRIKE_VELOCITY } from "../../public/audio/strike-velocity.js";
import { projectPoint, type Homography } from "./homography";
import { MARKER_HEIGHT_MM } from "./keyboardGeometry";
import { keyboardWidthMm, MARKER_INSET_MM, paperOctaves, type KeyboardLayout } from "./keyboardLayout";
import type { Point } from "./types";
import { appendApproach, averageApproach, type ApproachSegment } from "./strikeApproach";

const MIN_SAMPLE_MS = 5;
const MAX_SAMPLE_MS = 100;
const MAX_TRACK_SPEED = 650;
const AMBIGUITY_MM = 2;
const SOFT_SPEED = 25;
const STRONG_SPEED = 220;

type Sample = { point: Point; sheet: Point; motion: ApproachSegment[] };
type Frame = {
  cameraTimeMs: number;
  revision: number;
  sessionId: string;
  tips: Sample[];
  pressedKeys: ReadonlySet<number>;
};

function nearestTip(point: Point, tips: readonly Sample[], limit: number) {
  let nearest: Sample | undefined;
  let closest = Infinity;
  let second = Infinity;
  for (const tip of tips) {
    const distance = Math.hypot(tip.sheet.x - point.x, tip.sheet.y - point.y);
    if (distance < closest) {
      second = closest;
      closest = distance;
      nearest = tip;
    } else if (distance < second) {
      second = distance;
    }
  }
  return nearest && closest <= limit && second - closest > AMBIGUITY_MM
    ? nearest
    : null;
}

/** Projected approach speed is a camera-dependent proxy for physical strike speed. */
export class VisionFingerSpeed {
  private previous: Frame | null = null;
  private readonly spanMm: number;

  constructor(layout: KeyboardLayout) {
    this.spanMm = keyboardWidthMm(paperOctaves(layout)) - 2 * MARKER_INSET_MM;
  }

  reset() {
    this.previous = null;
  }

  observe(
    cameraTimeMs: number,
    revision: number,
    sessionId: string | null,
    frameToSheet: Homography | undefined,
    fingertips: readonly { point: Point }[],
    presses: ReadonlyMap<number, readonly Point[]>,
  ): Map<number, number> {
    const velocities = new Map<number, number>();
    const previous = this.previous;
    this.previous = null;
    if (!sessionId || !frameToSheet || !Number.isFinite(cameraTimeMs)) return velocities;

    const tips: Sample[] = [];
    for (const tip of fingertips) {
      const projected = projectPoint(frameToSheet, tip.point);
      if (projected && Number.isFinite(projected.x) && Number.isFinite(projected.y)) {
        tips.push({ point: tip.point, motion: [], sheet: {
          x: projected.x * this.spanMm, y: projected.y * MARKER_HEIGHT_MM,
        } });
      }
    }
    this.previous = { cameraTimeMs, revision, sessionId, tips, pressedKeys: new Set(presses.keys()) };
    if (!previous || previous.revision !== revision || previous.sessionId !== sessionId) return velocities;
    const elapsed = cameraTimeMs - previous.cameraTimeMs;
    if (elapsed < MIN_SAMPLE_MS || elapsed > MAX_SAMPLE_MS) return velocities;
    const limit = MAX_TRACK_SPEED * elapsed / 1000;
    for (const tip of tips) {
      // Vision IDs are frame-local. Match in both directions and track motion
      // independently of the contact flag, which can change during an approach.
      const match = nearestTip(tip.sheet, previous.tips, limit);
      if (!match || nearestTip(match.sheet, tips, limit) !== tip) continue;
      tip.motion = appendApproach(match.motion, {
        startMs: previous.cameraTimeMs,
        endMs: cameraTimeMs,
        x: tip.sheet.x - match.sheet.x,
        y: tip.sheet.y - match.sheet.y,
        z: 0,
      });
    }

    for (const [key, contactPoints] of presses) {
      for (const contactPoint of contactPoints) {
        const tip = tips.find(({ point }) => point === contactPoint);
        if (!tip) continue;
        const speed = previous.pressedKeys.has(key)
          ? undefined : averageApproach(tip.motion, cameraTimeMs, "sheet");
        tip.motion = [];
        if (speed === undefined) continue;
        const amount = Math.max(0, Math.min(1, (speed - SOFT_SPEED) / (STRONG_SPEED - SOFT_SPEED)));
        const velocity = CAMERA_SOFT_VELOCITY + amount * (STRONG_STRIKE_VELOCITY - CAMERA_SOFT_VELOCITY);
        velocities.set(key, Math.max(velocity, velocities.get(key) ?? 0));
      }
    }
    return velocities;
  }
}
