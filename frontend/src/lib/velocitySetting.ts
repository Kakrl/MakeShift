import { readStored, storageKey, writeStored, type WriteResult } from "./storage";

const NAME = "velocity";
const VERSION = 1;
/** Off by default: fixed-velocity notes until camera strike speed is reliable. */
export const DEFAULT_VELOCITY_ENABLED = false;
const listeners = new Set<() => void>();

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

export function loadVelocityEnabled(): boolean {
  return readStored(NAME, VERSION, DEFAULT_VELOCITY_ENABLED, isBoolean);
}

export function saveVelocityEnabled(enabled: boolean): WriteResult {
  const result = writeStored(NAME, VERSION, enabled);
  for (const listener of listeners) listener();
  return result;
}

export function subscribeVelocityEnabled(listener: () => void): () => void {
  listeners.add(listener);
  const key = storageKey(NAME, VERSION);
  const storageChanged = (event: StorageEvent) => {
    if (event.key === null || event.key === key) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", storageChanged);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", storageChanged);
  };
}
