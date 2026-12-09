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
  downPx: number;
};

export function appendApproach(segments: readonly ApproachSegment[], segment: ApproachSegment) {
  const last = segments.at(-1);
  const current = last && segment.startMs - last.endMs <= MAX_SETTLED_MS ? segments : [];
  return [...current.filter(previous => previous.endMs > segment.endMs - LOOKBACK_MS), segment];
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
export function averageApproach(segments: readonly ApproachSegment[], contactMs: number) {
  const end = segments.findLastIndex(segment => segment.endMs <= contactMs);
  if (end === -1 || contactMs - segments[end].endMs > MAX_SETTLED_MS) return undefined;

  const limit = contactMs - LOOKBACK_MS;
  let startMs = segments[end].endMs;
  let distance = 0;
  for (let i = end; i >= 0; i--) {
    const segment = segments[i];
    const start = Math.max(segment.startMs, limit);
    const elapsed = segment.endMs - start;
    if (elapsed <= 0) break;
    startMs = start;
    distance += segment.downPx * elapsed / (segment.endMs - segment.startMs);
  }

  if (distance <= 0.75) return undefined;
  // Fit to observed motion time. A delayed contact adds no stationary time.
  return distance * 1000 / Math.max(MIN_APPROACH_MS, segments[end].endMs - startMs);
}
