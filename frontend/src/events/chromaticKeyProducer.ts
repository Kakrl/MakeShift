import { CAMERA_FALLBACK_VELOCITY, CAMERA_SOFT_VELOCITY } from "../../public/audio/strike-velocity.js";
import type { LiveSession } from "./liveSession";
import type { CameraStrikeEstimate, CameraStrikeSource } from "./noteEvents";

const RAPID_REPEAT_MS = 250;

/** One complete chromatic snapshot per frame, with the session ID captured before processing. */
export function createChromaticKeyProducer(session: LiveSession) {
  let owner: string | null = null;
  let press = 0;
  let previousStart: number | undefined;
  const recent = new Map<number, { timestampMs: number; velocity: number; source: CameraStrikeSource }>();
  const active = new Map<number, { pressId: number; pitch: number }>();
  const observe = (
    keys: readonly number[],
    timestampMs: number,
    capturedSessionId: string | null,
    velocities?: ReadonlyMap<number, CameraStrikeEstimate>,
    onStrike?: (pitch: number, velocity: number, source: CameraStrikeSource, repeated: boolean) => void,
  ) => {
    const id = capturedSessionId;
    if (!id || !session.acceptsFrame(id, timestampMs)) return;
    if (owner !== id) {
      owner = id;
      active.clear();
      recent.clear();
      press = 0;
    }
    if (
      keys.some(
        (key) =>
          !Number.isInteger(key) ||
          key < 0 ||
          key > 12 * session.layout.octaves,
      )
    ) {
      session.trackingFailed();
      return;
    }
    const current = new Set(keys);
    const start = session.layout.startingMidi;
    if (previousStart !== start) recent.clear();
    previousStart = start;
    for (const [key, { pressId, pitch }] of active) {
      if (current.has(key)) continue;
      const result = session.noteOff(id, pressId, pitch, timestampMs);
      if (result !== "accepted" && result !== "suppressed") return;
      active.delete(key);
    }
    for (const key of current) {
      if (active.has(key)) continue;
      const previous = recent.get(key);
      const repeated = previous !== undefined && timestampMs >= previous.timestampMs &&
        timestampMs - previous.timestampMs <= RAPID_REPEAT_MS;
      const estimate = velocities?.get(key);
      const valid = estimate && estimate.velocity > 0 && estimate.velocity <= 1;
      const velocity = repeated ? previous.velocity
        : valid ? Math.max(CAMERA_SOFT_VELOCITY, estimate.velocity) : CAMERA_FALLBACK_VELOCITY;
      const source = repeated ? previous.source : valid ? estimate.source : "Default";
      const pressId = ++press;
      const pitch = start + key;
      const result = session.noteOn(
        id,
        pressId,
        pitch,
        velocity,
        timestampMs,
      );
      if (result !== "accepted" && result !== "suppressed") return;
      active.set(key, { pressId, pitch });
      if (result === "accepted") {
        recent.set(key, { timestampMs, velocity, source });
        onStrike?.(pitch, velocity, source, repeated);
      } else {
        recent.delete(key);
      }
    }
  };
  return Object.assign(observe, { clearRepeatHistory: () => recent.clear() });
}
