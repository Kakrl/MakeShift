const LOOKBACK_MS = 240;
const RECENT_MOTION_MS = 90;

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

/** Average the observed descent ending at the latest sample available at contact. */
export function averageApproach(
  segments: readonly ApproachSegment[],
  contactMs: number,
  axis: "depth" | "sheet",
): number | undefined {
  const limit = contactMs - LOOKBACK_MS;
  const tolerance = axis === "depth" ? 0.008 : 0.75;
  let x = 0, y = 0, z = 0;
  let recentX = 0, recentY = 0, recentZ = 0;
  let duration = 0;
  let farthest = 0;
  const starts: { distance: number; duration: number }[] = [];

  for (let i = segments.length - 1; i >= 0; i--) {
    const segment = segments[i];
    if (segment.endMs > contactMs) continue;
    const elapsed = segment.endMs - Math.max(segment.startMs, limit);
    if (elapsed <= 0) break;

    const fraction = elapsed / (segment.endMs - segment.startMs);
    x += segment.x * fraction;
    y += segment.y * fraction;
    z += segment.z * fraction;
    const recentFraction = Math.max(0, segment.endMs - Math.max(segment.startMs, contactMs - RECENT_MOTION_MS)) /
      (segment.endMs - segment.startMs);
    recentX += segment.x * recentFraction;
    recentY += segment.y * recentFraction;
    recentZ += segment.z * recentFraction;
    duration += elapsed;
    const distance = axis === "depth" ? Math.max(0, z) : Math.hypot(x, y);
    farthest = Math.max(farthest, distance);
    starts.push({ distance, duration });
  }

  if (!starts.length) return undefined;
  // A long dwell near the paper before confirmation isn't a new descent.
  const recentDistance = axis === "depth" ? recentZ : Math.hypot(recentX, recentY);
  if (farthest <= tolerance || recentDistance <= tolerance) return 0;
  // Start at the most recent point near the top of the stroke, so still
  // frames while the finger was held high don't dilute the descent.
  const start = starts.find(candidate => candidate.distance >= farthest - tolerance)!;
  return start.distance * 1000 / start.duration;
}
