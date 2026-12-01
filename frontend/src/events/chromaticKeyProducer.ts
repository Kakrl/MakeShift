import type { LiveSession } from "./liveSession";

const FALLBACK_VELOCITY = 0.45;

/** One complete chromatic snapshot per frame, with the session ID captured before processing. */
export function createChromaticKeyProducer(session: LiveSession) {
  let owner: string | null = null;
  let press = 0;
  const active = new Map<number, number>();
  return (
    keys: readonly number[],
    timestampMs: number,
    capturedSessionId: string | null,
    velocities?: ReadonlyMap<number, number>,
  ) => {
    const id = session.sessionId;
    if (!id || capturedSessionId !== id) return;
    if (owner !== id) {
      owner = id;
      active.clear();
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
    for (const [key, pressId] of active) {
      if (current.has(key)) continue;
      const result = session.noteOff(id, pressId, start + key, timestampMs);
      if (result !== "accepted" && result !== "suppressed") return;
      active.delete(key);
    }
    for (const key of current) {
      if (active.has(key)) continue;
      const measured = velocities?.get(key);
      const velocity = measured !== undefined && measured > 0 && measured <= 1
        ? measured : FALLBACK_VELOCITY;
      const pressId = ++press;
      const result = session.noteOn(
        id,
        pressId,
        start + key,
        velocity,
        timestampMs,
      );
      if (result !== "accepted" && result !== "suppressed") return;
      active.set(key, pressId);
    }
  };
}
