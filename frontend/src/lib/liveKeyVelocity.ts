import { readStored, writeStored } from "./storage";

export const DEFAULT_LIVE_KEY_VELOCITY = 45;
const SETTING_NAME = "live-key-velocity";
const SETTING_VERSION = 1;

function validVelocity(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100;
}

let current: number | undefined;
const listeners = new Set<() => void>();

export const serverLiveKeyVelocity = () => DEFAULT_LIVE_KEY_VELOCITY;
export function liveKeyVelocitySnapshot() {
  if (typeof window === "undefined") return serverLiveKeyVelocity();
  return current ??= readStored(
    SETTING_NAME, SETTING_VERSION, DEFAULT_LIVE_KEY_VELOCITY, validVelocity,
  );
}

export function subscribeLiveKeyVelocity(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function changeLiveKeyVelocity(value: number) {
  if (!validVelocity(value)) return { ok: false } as const;
  current = value;
  const result = writeStored(SETTING_NAME, SETTING_VERSION, value);
  for (const listener of listeners) listener();
  return result;
}
