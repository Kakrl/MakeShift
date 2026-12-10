"use client";

import { useMemo, useSyncExternalStore } from "react";
import { DEFAULT_LAYOUT, type KeyboardLayout } from "../cv/keyboardLayout";
import { loadKeyboardLayout, subscribeKeyboardLayout } from "../lib/keyboardSettings";
import {
  DEFAULT_VELOCITY_ENABLED,
  loadVelocityEnabled,
  subscribeVelocityEnabled,
} from "../lib/velocitySetting";

export function useKeyboardLayout() {
  return useSyncExternalStore(subscribeKeyboardLayout, loadKeyboardLayout, () => DEFAULT_LAYOUT);
}

export function useVelocityEnabled() {
  return useSyncExternalStore(subscribeVelocityEnabled, loadVelocityEnabled, () => DEFAULT_VELOCITY_ENABLED);
}

/** Vision uses semitone offsets. Keep its configuration stable on pitch edits. */
export function useVisionLayout({ octaves, whiteKeys, paperOctaves, paperFitOverride }: KeyboardLayout) {
  return useMemo(() => ({ octaves, whiteKeys, paperOctaves, paperFitOverride, startingMidi: 0 }),
    [octaves, whiteKeys, paperOctaves, paperFitOverride]);
}
