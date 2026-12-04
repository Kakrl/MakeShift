import { DEFAULT_LAYOUT, validLayout, sameLayout, sameKeyboardGeometry, type KeyboardLayout } from "../cv/keyboardLayout";
import { CALIBRATION_KEY } from "../cv/calibration";
import { browserStorage, readStored, writeStored, type WriteResult } from "./storage";

const NAME = "keyboard-layout";
const VERSION = 1;
type KeyboardChange = "layout" | "calibration";
const listeners = new Set<(change: KeyboardChange) => void>();
let snapshot = DEFAULT_LAYOUT;

export function loadKeyboardLayout(): Readonly<KeyboardLayout> {
  const next = readStored(NAME, VERSION, DEFAULT_LAYOUT, validLayout);
  if (!sameLayout(snapshot, next)) snapshot = Object.freeze({ ...next });
  return snapshot;
}
export function subscribeKeyboardLayout(listener: (change: KeyboardChange) => void): () => void {
  listeners.add(listener);
  const storageChanged = (event: StorageEvent) => {
    if (event.key === null || event.key === CALIBRATION_KEY) listener("calibration");
    else if (event.key === `makeshift:${NAME}:v${VERSION}`) listener("layout");
  };
  if (typeof window !== "undefined") window.addEventListener("storage", storageChanged);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", storageChanged);
  };
}
/** Physical changes invalidate calibration before exposing a new layout.
 * Synchronous notifications retire audio sessions before React rerenders. */
export function saveKeyboardLayout(layout: KeyboardLayout): WriteResult {
  if (!validLayout(layout)) return { ok: false, reason: "error" };
  const current = loadKeyboardLayout();
  if (sameLayout(current, layout)) return { ok: true };
  if (sameKeyboardGeometry(current, layout)) {
    const result = writeStored(NAME, VERSION, layout);
    if (result.ok) for (const listener of listeners) listener("layout");
    return result;
  }
  try {
    const area = browserStorage();
    if (!area) return { ok: false, reason: "unavailable" };
    area.removeItem(CALIBRATION_KEY);
    area.removeItem("makeshift.calibration.v1");
    area.removeItem("depthCalibrationLines");
  } catch {
    for (const listener of listeners) listener("calibration");
    return { ok: false, reason: "error" };
  }
  const result = writeStored(NAME, VERSION, layout);
  for (const listener of listeners) listener(result.ok ? "layout" : "calibration");
  return result;
}
