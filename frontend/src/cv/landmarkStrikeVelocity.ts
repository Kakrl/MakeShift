import type { TargetContact } from "./keyboardGeometry";
import type { Point } from "./types";
import type { CameraStrikeEstimate } from "../events/noteEvents";
import { appendApproach, averageApproach, strikeVelocity, type ApproachSegment } from "./strikeApproach";

// Thumb IP/tip and DIP/tip for the other four fingers.
const FINGER_JOINTS = [[3, 4], [7, 8], [11, 12], [15, 16], [19, 20]];
const MAX_SAMPLE_GAP_MS = 150;
const MAX_RESULT_AGE_MS = 90;
const MAX_PREDICTION_MS = 60;
const MIN_SAMPLE_MS = 5;
const UPWARD_RESET_PX = 0.75;
const MAX_IMAGE_SPEED = 2400;

export type LandmarkHand = { points: Point[]; side?: string };
type ImageStep = Point & { elapsedMs: number };
type Tip = {
  image: Point;
  joint: Point;
  imageStep?: ImageStep;
  forecast?: ImageStep;
  lowestTipY: number;
  motion: ApproachSegment[];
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

/** Timestamped downward pixel motion of the fingertip and its distal joint. Only Vision confirms contact. */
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
      if (points.length !== 21 || points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) return [];
      const wrist = localImagePoint(points[0], aspect);
      const palm = distance(wrist, localImagePoint(points[9], aspect));
      return palm >= 0.01 ? [{ side, points, wrist, palm }] : [];
    });
    const prior = sameCamera && elapsed >= MIN_SAMPLE_MS && elapsed <= MAX_SAMPLE_GAP_MS ? previous.hands : [];
    const hands = poses.map((pose): Hand => {
      const { side, points, wrist, palm } = pose;
      const candidate = nearestHand(pose, prior);
      const matched = candidate && nearestHand(candidate, poses) === pose ? candidate : undefined;
      const tips = FINGER_JOINTS.map(([joint, tip], finger): Tip => {
        const image = localImagePoint(points[tip], aspect);
        const imageJoint = localImagePoint(points[joint], aspect);
        const last = matched?.tips[finger];
        const lastContact = last?.lastContact ?? -Infinity;
        const next: Tip = { image, joint: imageJoint, lowestTipY: image.y, motion: [], palm, lastContact };
        if (!matched || !last || at <= lastContact || at - elapsed < lastContact) return next;

        const rawTipDelta = image.y - last.image.y;
        const wristDelta = wrist.y - matched.wrist.y;
        const tipDown = (rawTipDelta - wristDelta) * width;
        const jointDown = (imageJoint.y - last.joint.y - wristDelta) * width;
        const progress = (image.y - last.lowestTipY) * width;
        const maxStep = MAX_IMAGE_SPEED * elapsed / 1000;
        // A lift clears the previous stroke, including cumulative subpixel lift.
        // Reject implausible jumps before they can contribute to a new stroke.
        if (progress < -UPWARD_RESET_PX || Math.max(tipDown, jointDown) < -UPWARD_RESET_PX ||
            Math.max(Math.abs(rawTipDelta * width), Math.abs(tipDown), Math.abs(jointDown)) > maxStep)
          return next;

        next.lowestTipY = Math.max(last.lowestTipY, image.y);
        const downPx = Math.min(progress, tipDown, jointDown);
        next.motion = downPx > 0
          ? appendApproach(last.motion, { startMs: at - elapsed, endMs: at, downPx })
          : last.motion;
        if (downPx > 0 && elapsed <= MAX_PREDICTION_MS) {
          next.imageStep = { x: (image.x - last.image.x) / elapsed, y: rawTipDelta / elapsed, elapsedMs: elapsed };
          next.forecast = consistentImageMotion(next.imageStep, last.imageStep, palm);
        }
        return next;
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
      const speed = previous.has(key) ? undefined : averageApproach(tip.motion, at);
      // Discard downstroke and held motion, including frames still in flight.
      tip.lastContact = at;
      tip.motion = [];
      tip.lowestTipY = tip.image.y;
      tip.imageStep = undefined;
      tip.forecast = undefined;
      if (speed === undefined) continue;
      const velocity = strikeVelocity(speed);
      const current = velocities.get(key);
      if (!current || velocity > current.velocity || (velocity === current.velocity && !predicted))
        velocities.set(key, { velocity, source: predicted ? "MediaPipe predicted" : "MediaPipe" });
    }
    return velocities;
  }
}
