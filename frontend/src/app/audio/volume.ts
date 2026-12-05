import { readStored, writeStored } from "../../lib/storage";

export const DEFAULT_VOLUME = 50;
export const MAX_VOLUME = 100;

function inVolumeRange(value: unknown, maximum: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maximum;
}

export function validVolume(value: unknown): value is number {
  return inVolumeRange(value, MAX_VOLUME);
}

// The midpoint is unity and the maximum doubles the signal before compression.
export function volumeGain(value: number): number {
  return value / DEFAULT_VOLUME;
}

export function loadVolume() {
  const stored = readStored<number | null>("piano-volume", 2, null, validVolume);
  if (stored !== null) return stored;

  const legacy = readStored("piano-volume", 1, 100, (value): value is number => inVolumeRange(value, 200));
  if (legacy === 0) return 0;

  // Use the closest audible slider position to the old full-velocity gain.
  const migrated = Math.round(DEFAULT_VOLUME * (legacy / 100) ** 2);
  return Math.min(MAX_VOLUME, Math.max(1, migrated));
}

export const saveVolume = (value: number) => writeStored("piano-volume", 2, value);

/** Stereo-linked compression after gain; the sample renderer retains its headroom. */
export function createPianoOutput(context: BaseAudioContext) {
  const gain = context.createGain();
  const compressor = context.createDynamicsCompressor();
  gain.gain.value = 1;
  compressor.threshold.value = -6;
  compressor.knee.value = 6;
  compressor.ratio.value = 20;
  compressor.attack.value = 0;
  compressor.release.value = 0.15;
  gain.connect(compressor);
  compressor.connect(context.destination);
  return { gain, compressor };
}

let current: number | undefined;
const listeners = new Set<() => void>();
export const volumeSnapshot = () => current ?? loadVolume();
export const serverVolumeSnapshot = () => DEFAULT_VOLUME;
export function subscribeVolume(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function changeVolume(value: number) {
  if (!validVolume(value)) return { ok: false } as const;
  current = value;
  const result = saveVolume(value);
  for (const listener of listeners) listener();
  return result;
}
