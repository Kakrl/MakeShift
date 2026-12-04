"use client";

import { useMemo, useSyncExternalStore } from "react";
import { DEFAULT_LAYOUT, type KeyboardLayout } from "../cv/keyboardLayout";
import { loadKeyboardLayout, subscribeKeyboardLayout } from "../lib/keyboardSettings";

export function useKeyboardLayout() {
  return useSyncExternalStore(subscribeKeyboardLayout, loadKeyboardLayout, () => DEFAULT_LAYOUT);
}

/** Vision uses semitone offsets. Keep its configuration stable on pitch edits. */
export function useVisionLayout({ octaves, whiteKeys, paperOctaves, paperFitOverride }: KeyboardLayout) {
  return useMemo(() => ({ octaves, whiteKeys, paperOctaves, paperFitOverride, startingMidi: 0 }),
    [octaves, whiteKeys, paperOctaves, paperFitOverride]);
}
