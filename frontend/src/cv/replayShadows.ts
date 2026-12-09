import type { Diagnostics } from "../../../backend/src/CV/wasm/dist/makeshift-vision.mjs";

// Same inclusive upper bounds as native ShadowView.cpp / Constants.hpp.
export const SHADOW_CUTOFFS = [5, 20, 40, 60, 70, 85, 95];
export const SHADOW_TOKENS = ["white", "blue-soft", "accent-light", "green", "yellow", "yellow-strong", "red", "danger"];
export type RGB = readonly [number, number, number];
export function shadowClass(score: number) {
  const index = SHADOW_CUTOFFS.findIndex(cutoff => score <= cutoff);
  return index < 0 ? 7 : index;
}

/** Effective native score, not an inferred contact decision. Fixed 0..100 scale. */
export function shadowPixels(d: Diagnostics, palette: readonly RGB[], heat: boolean) {
  const pixels = new Uint8ClampedArray(d.width * d.height * 4);
  for (let i = 0; i < d.score.length; i++) {
    let rgb: RGB = [0, 0, 0];
    if (d.fingerMask[i]) rgb = palette[8];
    else if (d.valid[i] && Number.isFinite(d.score[i])) {
      if (!heat) rgb = palette[shadowClass(d.score[i])];
      else {
        const t = Math.max(0, Math.min(100, d.score[i])) / 100;
        const from = t < 0.5 ? palette[2] : palette[4];
        const to = t < 0.5 ? palette[4] : palette[6];
        const mix = t < 0.5 ? t * 2 : (t - 0.5) * 2;
        for (let channel = 0; channel < 3; channel++) pixels[i * 4 + channel] = Math.round(from[channel] + (to[channel] - from[channel]) * mix);
        pixels[i * 4 + 3] = 255;
        continue;
      }
    }
    pixels[i * 4] = rgb[0];
    pixels[i * 4 + 1] = rgb[1];
    pixels[i * 4 + 2] = rgb[2];
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

export function drawShadowPanels(d: Diagnostics | null) {
  const styles = getComputedStyle(document.documentElement);
  const palette = [...SHADOW_TOKENS, "purple"].map(token => {
    const color = styles.getPropertyValue(`--color-${token}`).trim();
    // Palette tokens are six-digit sRGB hex colors from globals.css.
    return [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16)) as unknown as RGB;
  });
  for (const [id, heat] of [["shadow-classes", false], ["shadow-heatmap", true]] as const) {
    const canvas = document.getElementById(id) as HTMLCanvasElement;
    canvas.width = d?.width ?? 1;
    canvas.height = d?.height ?? 1;
    if (d) canvas.getContext("2d")?.putImageData(new ImageData(shadowPixels(d, palette, heat), d.width, d.height), 0, 0);
  }
}
