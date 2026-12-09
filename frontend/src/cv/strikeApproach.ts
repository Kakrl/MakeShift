import { CAMERA_SOFT_VELOCITY, STRONG_STRIKE_VELOCITY } from "../../public/audio/strike-velocity.js";

const LOOKBACK_MS = 1000;
const MAX_SETTLED_MS = 90;
const MEDIUM_STRIKE_VELOCITY = 0.5;

export type ApproachSegment = {
  startMs: number;
  endMs: number;
  x: number;
  y: number;
  z: number;
};

export function appendApproach(segments: readonly ApproachSegment[], segment: ApproachSegment) {
  return [...segments.filter(previous => previous.endMs > segment.endMs - LOOKBACK_MS), segment];
}

export function strikeVelocity(speed: number, softSpeed: number, mediumSpeed: number, fullSpeed: number) {
  if (speed <= mediumSpeed) {
    const amount = Math.max(0, (speed - softSpeed) / (mediumSpeed - softSpeed));
    return CAMERA_SOFT_VELOCITY + amount * (MEDIUM_STRIKE_VELOCITY - CAMERA_SOFT_VELOCITY);
  }
  const amount = Math.min(1, (speed - mediumSpeed) / (fullSpeed - mediumSpeed));
  return MEDIUM_STRIKE_VELOCITY + amount * (STRONG_STRIKE_VELOCITY - MEDIUM_STRIKE_VELOCITY);
}

/** Average the observed descent, bounded by the confirmed contact frame. */
export function averageApproach(
  segments: readonly ApproachSegment[],
  contactMs: number,
  axis: "depth" | "sheet",
): number | undefined {
  const limit = contactMs - LOOKBACK_MS;
  const tolerance = axis === "depth" ? 0.008 : 0.75;
  const quietSpeed = axis === "depth" ? 0.12 : 8;
  const lastObserved = segments.findLastIndex(segment => segment.endMs <= contactMs);
  if (lastObserved === -1) return undefined;

  // Shadows may register a press a frame or two after the fingertip settles.
  // Don't include that stationary time in the elapsed time of the downstroke.
  const end = segments.findLastIndex(segment => {
    if (segment.endMs > contactMs) return false;
    const distance = axis === "depth" ? Math.abs(segment.z) : Math.hypot(segment.x, segment.y);
    return distance * 1000 > quietSpeed * (segment.endMs - segment.startMs);
  });
  if (end === -1 || contactMs - segments[end].endMs > MAX_SETTLED_MS) return 0;
  let x = 0, y = 0, z = 0;
  let duration = 0;
  let farthest = 0;
  const starts: { distance: number; duration: number }[] = [];

  for (let i = end; i >= 0; i--) {
    const segment = segments[i];
    const elapsed = segment.endMs - Math.max(segment.startMs, limit);
    if (elapsed <= 0) break;

    const fraction = elapsed / (segment.endMs - segment.startMs);
    x += segment.x * fraction;
    y += segment.y * fraction;
    z += segment.z * fraction;
    duration += elapsed;
    const distance = axis === "depth" ? Math.max(0, z) : Math.hypot(x, y);
    farthest = Math.max(farthest, distance);
    starts.push({ distance, duration });
  }

  if (farthest <= tolerance) return 0;
  // Start at the most recent point near the top of the stroke, so still
  // frames while the finger was held high don't dilute the descent.
  const start = starts.find(candidate => candidate.distance >= farthest - tolerance)!;
  return start.distance * 1000 / start.duration;
}
