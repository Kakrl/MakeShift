import { STRONG_STRIKE_VELOCITY } from "../../public/audio/strike-velocity.js";
import { projectPoint, type Homography } from "./homography";
import { MARKER_HEIGHT_MM } from "./keyboardGeometry";
import { keyboardWidthMm, MARKER_INSET_MM, paperOctaves, type KeyboardLayout } from "./keyboardLayout";
import type { Point } from "./types";

const MIN_SAMPLE_MS = 5;
const MAX_SAMPLE_MS = 100;
const MAX_TRACK_SPEED = 650;
const AMBIGUITY_MM = 2;
const SOFT_SPEED = 25;
const STRONG_SPEED = 220;
const SOFT_VELOCITY = 0.3;

type Tip = { point: Point; pressed: boolean };
type Sample = Tip & { sheet: Point; motion?: { speed: number; durationMs: number } };
type Frame = {
  cameraTimeMs: number;
  revision: number;
  sessionId: string;
  tips: Sample[];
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
    ? { tip: nearest, distance: closest }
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
    fingertips: readonly Tip[],
    presses: ReadonlyMap<number, readonly Point[]>,
  ): ReadonlyMap<number, number> {
    const velocities = new Map<number, number>();
    const previous = this.previous;
    this.previous = null;
    if (!sessionId || !frameToSheet || !Number.isFinite(cameraTimeMs)) return velocities;

    const tips: Sample[] = [];
    for (const tip of fingertips) {
      const projected = projectPoint(frameToSheet, tip.point);
      if (projected && Number.isFinite(projected.x) && Number.isFinite(projected.y)) {
        tips.push({ ...tip, sheet: {
          x: projected.x * this.spanMm, y: projected.y * MARKER_HEIGHT_MM,
        } });
      }
    }
    this.previous = { cameraTimeMs, revision, sessionId, tips };
    if (!previous || previous.revision !== revision || previous.sessionId !== sessionId) return velocities;
    const elapsed = cameraTimeMs - previous.cameraTimeMs;
    if (elapsed < MIN_SAMPLE_MS || elapsed > MAX_SAMPLE_MS) return velocities;
    const limit = MAX_TRACK_SPEED * elapsed / 1000;
    const approachSpeeds = new Map<Sample, number>();
    for (const tip of tips) {
      // Vision's fingertip IDs are frame-local. Require an unambiguous match
      // in both directions so two fingertips cannot borrow the same history.
      const match = nearestTip(tip.sheet, previous.tips, limit);
      if (!match || match.tip.pressed || nearestTip(match.tip.sheet, tips, limit)?.tip !== tip) continue;
      const speed = match.distance * 1000 / elapsed;
      tip.motion = { speed, durationMs: elapsed };
      if (tip.pressed) {
        const earlier = match.tip.motion;
        const recentSpeed = earlier && earlier.durationMs + elapsed <= MAX_SAMPLE_MS
          ? Math.max(speed, earlier.speed) : speed;
        approachSpeeds.set(tip, recentSpeed);
      }
    }

    for (const [key, anchors] of presses) {
      for (const anchor of anchors) {
        // Onsets and their anchors share the same native-pixel position. A
        // retained anchor may differ from the current tip and needs no update.
        const tip = tips.find(({ point, pressed }) => pressed &&
          Math.abs(point.x - anchor.x) < 1e-6 && Math.abs(point.y - anchor.y) < 1e-6);
        const speed = tip && approachSpeeds.get(tip);
        if (speed === undefined) continue;
        const amount = Math.max(0, Math.min(1, (speed - SOFT_SPEED) / (STRONG_SPEED - SOFT_SPEED)));
        const velocity = SOFT_VELOCITY + amount * (STRONG_STRIKE_VELOCITY - SOFT_VELOCITY);
        velocities.set(key, Math.max(velocity, velocities.get(key) ?? 0));
      }
    }
    return velocities;
  }
}
