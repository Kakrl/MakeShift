import { DEFAULT_LAYOUT, validLayout, sameLayout, sameKeyboardGeometry, type KeyboardLayout } from "../cv/keyboardLayout";
import { readStored, writeStored, type WriteResult } from "./storage";

const NAME = "keyboard-layout";
const VERSION = 1;
/** "reset" means storage was cleared or could not be written. */
type KeyboardChange = "layout" | "reset";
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
    if (event.key === null) listener("reset");
    else if (event.key === `makeshift:${NAME}:v${VERSION}`) listener("layout");
  };
  if (typeof window !== "undefined") window.addEventListener("storage", storageChanged);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", storageChanged);
  };
}
/** Synchronous notifications retire audio sessions before React rerenders. */
export function saveKeyboardLayout(layout: KeyboardLayout): WriteResult {
  if (!validLayout(layout)) return { ok: false, reason: "error" };
  const current = loadKeyboardLayout();
  if (sameLayout(current, layout)) return { ok: true };
  const result = writeStored(NAME, VERSION, layout);
  // A failed pitch-only change leaves the scanned sheet usable.
  if (result.ok || !sameKeyboardGeometry(current, layout))
    for (const listener of listeners) listener(result.ok ? "layout" : "reset");
  return result;
}
