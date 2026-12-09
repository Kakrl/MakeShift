import { CAMERA_SOFT_VELOCITY, STRONG_STRIKE_VELOCITY } from "../../public/audio/strike-velocity.js";

const LOOKBACK_MS = 250;
const MAX_SETTLED_MS = 90;
const MIN_APPROACH_MS = 25;
const SOFT_TRACKED_VELOCITY = 0.2;
const FAST_TRACKED_VELOCITY = 0.47;
const FAST_OUTPUT_VELOCITY = 0.9;
const STRIKE_RESPONSE = [
  { travel: 1, velocity: SOFT_TRACKED_VELOCITY },
  { travel: 5, velocity: 0.4 },
  { travel: 10.5, velocity: 0.57 },
  { travel: 20, velocity: 0.88 },
  { travel: 32, velocity: STRONG_STRIKE_VELOCITY },
];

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

export function strikeVelocity(speed: number) {
  const travel = speed * 25 / 1000;
  for (let i = 1; i < STRIKE_RESPONSE.length; i++) {
    const upper = STRIKE_RESPONSE[i];
    if (travel <= upper.travel) {
      const lower = STRIKE_RESPONSE[i - 1];
      const fraction = Math.max(0, (travel - lower.travel) / (upper.travel - lower.travel));
      const tracked = lower.velocity + fraction * (upper.velocity - lower.velocity);
      // Stretch the range observed during playing while retaining headroom above it.
      if (tracked <= FAST_TRACKED_VELOCITY) {
        const progress = (tracked - SOFT_TRACKED_VELOCITY) / (FAST_TRACKED_VELOCITY - SOFT_TRACKED_VELOCITY);
        return CAMERA_SOFT_VELOCITY + progress * (FAST_OUTPUT_VELOCITY - CAMERA_SOFT_VELOCITY);
      }
      const progress = (tracked - FAST_TRACKED_VELOCITY) / (STRONG_STRIKE_VELOCITY - FAST_TRACKED_VELOCITY);
      return FAST_OUTPUT_VELOCITY + progress * (STRONG_STRIKE_VELOCITY - FAST_OUTPUT_VELOCITY);
    }
  }
  return STRONG_STRIKE_VELOCITY;
}

/** Average the observed descent, bounded by the confirmed contact frame. */
export function averageApproach(
  segments: readonly ApproachSegment[],
  contactMs: number,
  axis: "depth" | "sheet",
): number | undefined {
  const limit = contactMs - LOOKBACK_MS;
  const tolerance = 0.75;
  const quietSpeed = 8;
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
  // One very short camera interval can amplify landmark jitter into a peak.
  return start.distance * 1000 / Math.max(MIN_APPROACH_MS, start.duration);
}
