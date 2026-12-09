import type { TargetContact } from "./keyboardGeometry";
import type { Point } from "./types";
import type { CameraStrikeEstimate } from "../events/noteEvents";
import { appendApproach, averageApproach, strikeVelocity, type ApproachSegment } from "./strikeApproach";

// Thumb MCP/IP/tip, then MCP/DIP/tip for the other four fingers.
const FINGER_JOINTS = [[2, 3, 4], [5, 7, 8], [9, 11, 12], [13, 15, 16], [17, 19, 20]];
const MAX_SAMPLE_GAP_MS = 150;
const MAX_RESULT_AGE_MS = 90;
const MAX_PREDICTION_MS = 60;
const MIN_SAMPLE_MS = 5;
const REJECT_SPEED = 16;
const MAX_IMAGE_SPEED = 2400;

type Landmark = Point & { z: number };
export type LandmarkHand = { points: Landmark[]; worldPoints?: Landmark[]; side?: string };
type DistalDepth = { joint: number; tip: number };
type ImageStep = Point & { elapsedMs: number };
type Tip = {
  image: Point;
  joint: Point;
  imageStep?: ImageStep;
  forecast?: ImageStep;
  depth?: DistalDepth;
  motion: ApproachSegment[];
  imageMotion: ApproachSegment[];
  palm: number;
  lastContact: number;
};
type HandPose = { wrist: Point; palm: number; side?: string };
type Hand = HandPose & { tips: Tip[] };
type Frame = { at: number; hands: Hand[]; width: number; height: number };
type Match = { key: number; tip: Tip; predicted: boolean };

function localImagePoint(point: Point, aspect: number) {
  return { x: point.x, y: point.y * aspect };
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function consistentImageMotion(current: ImageStep, previous: ImageStep | undefined, palm: number) {
  if (!previous) return undefined;
  const speed = Math.hypot(current.x, current.y);
  const priorSpeed = Math.hypot(previous.x, previous.y);
  const dot = current.x * previous.x + current.y * previous.y;
  if (speed * current.elapsedMs < palm * 0.015 ||
      speed < priorSpeed / 2 || speed > priorSpeed * 2 || dot < 0.75 * speed * priorSpeed)
    return undefined;
  return {
    x: (current.x + previous.x) / 2,
    y: (current.y + previous.y) / 2,
    elapsedMs: Math.min(current.elapsedMs, previous.elapsedMs),
  };
}

function predictTip(tip: Tip, ageMs: number) {
  const forecast = tip.forecast;
  if (!forecast || ageMs <= 0 || ageMs > forecast.elapsedMs || ageMs > MAX_PREDICTION_MS)
    return undefined;
  const x = forecast.x * ageMs;
  const y = forecast.y * ageMs;
  if (Math.hypot(x, y) > tip.palm * 0.45) return undefined;
  return { x: tip.image.x + x, y: tip.image.y + y };
}

function palmFrame(points: readonly Landmark[]) {
  const wrist = points[0];
  const index = { x: points[5].x - wrist.x, y: points[5].y - wrist.y, z: points[5].z - wrist.z };
  const pinky = { x: points[17].x - wrist.x, y: points[17].y - wrist.y, z: points[17].z - wrist.z };
  const normal = {
    x: index.y * pinky.z - index.z * pinky.y,
    y: index.z * pinky.x - index.x * pinky.z,
    z: index.x * pinky.y - index.y * pinky.x,
  };
  const length = Math.hypot(points[9].x - wrist.x, points[9].y - wrist.y, points[9].z - wrist.z);
  const area = Math.hypot(normal.x, normal.y, normal.z);
  if (length <= 0 || area < 0.08 * length ** 2 || Math.abs(normal.z) < 0.2 * area) return undefined;

  // Orient the palm normal away from an overhead camera. Its sign is
  // unreliable when the hand is nearly edge-on, so those poses use image joints.
  const scale = Math.sign(normal.z) / (area * length);
  return { x: normal.x * scale, y: normal.y * scale, z: normal.z * scale };
}

function palmDepth(point: Landmark, knuckle: Landmark, normal: Landmark) {
  return (point.x - knuckle.x) * normal.x + (point.y - knuckle.y) * normal.y +
    (point.z - knuckle.z) * normal.z;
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

/** Timestamped distal-joint motion in the hand's coordinate frame. Only Vision confirms contact. */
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
    const poses = detected.flatMap(({ side, points, worldPoints }) => {
      if (points.length !== 21 || points.some(({ x, y, z }) => ![x, y, z].every(Number.isFinite))) return [];
      const wrist = localImagePoint(points[0], aspect);
      const palm = distance(wrist, localImagePoint(points[9], aspect));
      return palm >= 0.01 ? [{ side, points, worldPoints, wrist, palm }] : [];
    });
    const prior = sameCamera && elapsed >= MIN_SAMPLE_MS && elapsed <= MAX_SAMPLE_GAP_MS ? previous.hands : [];
    const hands = poses.map((pose): Hand => {
      const { side, points, worldPoints, wrist, palm } = pose;
      const normal = worldPoints?.length === 21 && worldPoints.every(({ x, y, z }) => [x, y, z].every(Number.isFinite))
        ? palmFrame(worldPoints) : undefined;
      const candidate = nearestHand(pose, prior);
      const matched = candidate && nearestHand(candidate, poses) === pose ? candidate : undefined;
      const tips = FINGER_JOINTS.map(([base, joint, tip], finger): Tip => {
        const image = localImagePoint(points[tip], aspect);
        const imageJoint = localImagePoint(points[joint], aspect);
        const depth = normal && worldPoints ? {
          joint: palmDepth(worldPoints[joint], worldPoints[base], normal),
          tip: palmDepth(worldPoints[tip], worldPoints[base], normal),
        } : undefined;
        const last = matched?.tips[finger];
        let motion: ApproachSegment[] = [];
        let imageMotion: ApproachSegment[] = [];
        const lastContact = last?.lastContact ?? -Infinity;
        const contiguous = last && at > lastContact && at - elapsed >= lastContact;
        if (contiguous && matched) {
          const x = ((imageJoint.x - last.joint.x) * 0.75 + (image.x - last.image.x) * 0.25
            - (wrist.x - matched.wrist.x)) * width;
          const y = ((imageJoint.y - last.joint.y) * 0.75 + (image.y - last.image.y) * 0.25
            - (wrist.y - matched.wrist.y)) * width;
          if (Math.hypot(x, y) * 1000 <= MAX_IMAGE_SPEED * elapsed) {
            imageMotion = appendApproach(last.imageMotion, { startMs: at - elapsed, endMs: at, x, y, z: 0 });
          }
        }
        if (contiguous && depth && last.depth) {
          const jointDelta = depth.joint - last.depth.joint;
          const tipDelta = depth.tip - last.depth.tip;
          const maxDelta = REJECT_SPEED * elapsed / 1000;
          if (Math.max(Math.abs(jointDelta), Math.abs(tipDelta)) <= maxDelta) {
            // For a large disagreement, count only the smaller corroborated
            // displacement so a jump in either landmark can't drive the gain.
            const shared = Math.abs(jointDelta) <= Math.abs(tipDelta) ? jointDelta : tipDelta;
            const agrees = Math.abs(tipDelta - jointDelta) <= 0.05 + Math.abs(shared);
            const measured = agrees ? jointDelta * 0.75 + tipDelta * 0.25 : shared;
            const delta = jointDelta * tipDelta < 0 ? 0 : measured;
            motion = appendApproach(last.motion, {
              startMs: at - elapsed, endMs: at, x: 0, y: 0,
              z: delta * width * (palm + last.palm) / 2,
            });
          }
        }
        const imageStep = contiguous && elapsed <= MAX_PREDICTION_MS ? {
          x: (image.x - last.image.x) / elapsed,
          y: (image.y - last.image.y) / elapsed,
          elapsedMs: elapsed,
        } : undefined;
        const forecast = imageStep && consistentImageMotion(imageStep, last?.imageStep, palm);
        return { image, joint: imageJoint, imageStep, forecast, depth, motion, imageMotion, palm, lastContact };
      });
      return { side, wrist, palm, tips };
    });
    this.frame = { at, hands, width, height };
  }

  atPress(at: number, contacts: ReadonlyMap<number, readonly TargetContact[]>) {
    const previous = this.pressed;
    this.pressed = new Set(contacts.keys());
    const velocities = new Map<number, CameraStrikeEstimate>();
    const frame = this.frame;
    if (!contacts.size || !frame || frame.at > at || at - frame.at > MAX_RESULT_AGE_MS) return velocities;
    const tips = frame.hands.flatMap(hand => hand.tips);
    const candidates = tips.map(tip => ({ tip, predicted: predictTip(tip, at - frame.at) }));
    const matches: Match[] = [];
    for (const [key, points] of contacts) {
      for (const { point } of points) {
        const image = { x: point.x / frame.width, y: point.y / frame.width };
        const nearby = candidates.map(candidate => ({
          ...candidate, gap: distance(image, candidate.tip.image) / candidate.tip.palm,
        })).sort((a, b) => a.gap - b.gap);
        const [nearest, second] = nearby;
        if (nearest && nearest.gap <= 0.4) {
          if (!second || second.gap - nearest.gap >= 0.12)
            matches.push({ key, tip: nearest.tip, predicted: false });
          continue;
        }
        // Extrapolate only for an otherwise unmatched contact. Keep competing
        // fingertips in the ambiguity check, even if they cannot be projected.
        const [projected, runnerUp] = nearby.map(({ tip, predicted, gap }) => ({
          tip, gap: predicted ? Math.min(distance(image, predicted) / tip.palm, gap) : gap,
        })).sort((a, b) => a.gap - b.gap);
        if (projected && projected.gap <= 0.3 && (!runnerUp || runnerUp.gap - projected.gap >= 0.12))
          matches.push({ key, tip: projected.tip, predicted: true });
      }
    }
    for (const { key, tip, predicted } of matches) {
      if (matches.some(other => other.key !== key && other.tip === tip)) continue;
      const speed = previous.has(key) ? undefined
        : averageApproach(tip.motion, at, "depth") || averageApproach(tip.imageMotion, at, "sheet");
      // Discard downstroke and held motion, including frames still in flight.
      tip.lastContact = at;
      tip.motion = [];
      tip.imageMotion = [];
      tip.imageStep = undefined;
      tip.forecast = undefined;
      if (speed === undefined || speed === 0) continue;
      const velocity = strikeVelocity(speed);
      const current = velocities.get(key);
      if (!current || velocity > current.velocity || (velocity === current.velocity && !predicted))
        velocities.set(key, { velocity, source: predicted ? "MediaPipe predicted" : "MediaPipe" });
    }
    return velocities;
  }
}
