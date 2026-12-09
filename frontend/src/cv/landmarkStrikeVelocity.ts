import { CAMERA_SOFT_VELOCITY, STRONG_STRIKE_VELOCITY } from "../../public/audio/strike-velocity.js";
import type { TargetContact } from "./keyboardGeometry";
import type { Point } from "./types";

const FINGERTIPS = [4, 8, 12, 16, 20];
const WINDOW_MS = 70;
const MAX_RESULT_AGE_MS = 55;
const MIN_SAMPLE_MS = 5;
const MAX_SAMPLES = Math.ceil(WINDOW_MS / MIN_SAMPLE_MS);
const NOISE_SPEED = 0.5;
const STRONG_SPEED = 4;
const REJECT_SPEED = 16;

type Landmark = Point & { z: number };
export type LandmarkHand = { points: Landmark[]; side?: string };
type Speed = { at: number; value: number };
type Tip = { image: Point; relative: Landmark; speeds: Speed[]; palm: number; lastPress: number };
type HandPose = { wrist: Point; palm: number; side?: string };
type Hand = HandPose & { tips: Tip[] };
type Frame = { at: number; hands: Hand[]; width: number; height: number };
type Match = { key: number; tip: Tip };

function localImagePoint(point: Point, aspect: number) {
  return { x: point.x, y: point.y * aspect };
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearestHand<T extends HandPose>(pose: HandPose, candidates: readonly T[]) {
  let nearest: T | undefined;
  let closest = Infinity;
  let second = Infinity;
  for (const candidate of candidates) {
    const gap = distance(pose.wrist, candidate.wrist) / Math.max(pose.palm, candidate.palm);
    if (gap > 0.75) continue;
    // Handedness is helpful but can flip or be duplicated during a chord.
    const score = gap + (pose.side && candidate.side && pose.side !== candidate.side ? 0.15 : 0);
    if (score < closest) {
      second = closest;
      closest = score;
      nearest = candidate;
    } else {
      second = Math.min(second, score);
    }
  }
  return second - closest >= 0.18 ? nearest : undefined;
}

function estimateVelocity(speeds: readonly Speed[], at: number) {
  let peak: number | undefined;
  for (const speed of speeds) {
    // A short approach may occupy one sample. Preserve its peak through
    // contact, and never use a sample newer than the triggering camera frame.
    if (speed.at <= at && at - speed.at <= WINDOW_MS) {
      peak = Math.max(peak ?? 0, speed.value);
    }
  }
  if (peak === undefined) return undefined;
  const amount = Math.max(0, Math.min(1, (peak - NOISE_SPEED) / (STRONG_SPEED - NOISE_SPEED)));
  return CAMERA_SOFT_VELOCITY + amount * (STRONG_STRIKE_VELOCITY - CAMERA_SOFT_VELOCITY);
}

/** Timestamped, palm-relative fingertip motion. Only Vision can declare a press. */
export class LandmarkStrikeVelocity {
  private frame: Frame | undefined;
  private pressed = new Set<number>();

  reset() {
    this.frame = undefined;
    this.pressed.clear();
  }

  observe(at: number, width: number, height: number, detected: readonly LandmarkHand[]) {
    const previous = this.frame;
    const elapsed = previous ? at - previous.at : Infinity;
    if (elapsed >= 0 && elapsed < MIN_SAMPLE_MS) return;
    const sameCamera = previous?.width === width && previous.height === height;
    const aspect = height / width;
    const poses = detected.flatMap(({ side, points }) => {
      if (points.length !== 21 || points.some(({ x, y, z }) => ![x, y, z].every(Number.isFinite))) return [];
      const wrist = localImagePoint(points[0], aspect);
      const palm = distance(wrist, localImagePoint(points[9], aspect));
      return palm >= 0.01 ? [{ side, points, wrist, palm }] : [];
    });
    const prior = sameCamera && elapsed >= MIN_SAMPLE_MS && elapsed <= WINDOW_MS ? previous.hands : [];
    const hands = poses.map((pose): Hand => {
      const { side, points, wrist, palm } = pose;
      const candidate = nearestHand(pose, prior);
      const matched = candidate && nearestHand(candidate, poses) === pose ? candidate : undefined;
      const tips = FINGERTIPS.map((index, finger): Tip => {
        const point = points[index];
        const image = localImagePoint(point, aspect);
        const relative = {
          x: image.x - wrist.x,
          y: image.y - wrist.y,
          z: point.z - points[0].z,
        };
        const last = matched?.tips[finger];
        const speeds: Speed[] = [];
        const lastPress = last?.lastPress ?? -Infinity;
        if (last && at > lastPress && at - elapsed >= lastPress) {
          const dx = relative.x - last.relative.x;
          const dy = relative.y - last.relative.y;
          const dz = relative.z - last.relative.z;
          const scale = 1000 / (elapsed * (palm + last.palm) / 2);
          const rawSpeed = Math.hypot(dx, dy, dz) * scale;
          if (rawSpeed <= REJECT_SPEED) {
            const imageMotion = Math.max(0, Math.hypot(dx, dy) * scale - 0.5) * 0.35;
            // In a camera above the sheet, increasing relative depth approaches
            // the paper. Motion back toward the camera cannot add strike gain.
            const intoDepth = Math.max(0, dz * scale - 0.35);
            speeds.push(...last.speeds.filter(speed => at - speed.at <= WINDOW_MS).slice(-(MAX_SAMPLES - 1)));
            speeds.push({ at, value: Math.hypot(imageMotion, intoDepth) });
          }
        }
        return { image, relative, speeds, palm, lastPress };
      });
      return { side, wrist, palm, tips };
    });
    this.frame = { at, hands, width, height };
  }

  atPress(at: number, contacts: ReadonlyMap<number, readonly TargetContact[]>) {
    const previous = this.pressed;
    this.pressed = new Set(contacts.keys());
    const velocities = new Map<number, number>();
    const frame = this.frame;
    if (!contacts.size || !frame || frame.at > at || at - frame.at > MAX_RESULT_AGE_MS) return velocities;
    const tips = frame.hands.flatMap(hand => hand.tips);
    const matches: Match[] = [];
    for (const [key, points] of contacts) {
      for (const { point } of points) {
        const image = { x: point.x / frame.width, y: point.y / frame.width };
        const candidates = tips.map(tip => ({ tip, gap: distance(image, tip.image) / tip.palm }))
          .sort((a, b) => a.gap - b.gap);
        const [nearest, second] = candidates;
        if (nearest && nearest.gap <= 0.4 && (!second || second.gap - nearest.gap >= 0.12)) {
          matches.push({ key, tip: nearest.tip });
        }
      }
    }
    for (const { key, tip } of matches) {
      if (previous.has(key) || matches.some(other => other.key !== key && other.tip === tip)) continue;
      const velocity = estimateVelocity(tip.speeds, at);
      // A frame already in flight can complete after this press. Motion
      // through this onset belongs to this strike, even if it arrived late.
      tip.lastPress = at;
      tip.speeds = [];
      if (velocity !== undefined) velocities.set(key, Math.max(velocity, velocities.get(key) ?? 0));
    }
    return velocities;
  }
}
