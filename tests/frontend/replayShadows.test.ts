import { expect, it } from "vitest";
import { shadowClass, shadowPixels, type RGB } from "../../frontend/src/cv/replayShadows";

it("uses native inclusive shadow boundaries, including the strict >85 dark band", () => {
  expect([-10, 5, 5.01, 20, 20.01, 40, 60, 70, 85, 85.01, 95, 95.01, 255].map(shadowClass))
    .toEqual([0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 6, 7, 7]);
});

it("keeps invalid samples black and gives the finger mask precedence over valid shadows", () => {
  const palette = Array.from({ length: 9 }, (_, i) => [i * 10, i * 10, i * 10] as RGB);
  const d = { width: 5, height: 1, fingerMask: new Uint8Array([1, 0, 0, 0, 0]),
    valid: new Uint8Array([0, 0, 1, 1, 1]), rawDrop: new Float32Array(5),
    score: new Float32Array([100, 100, NaN, 85, 95.1]) };
  const pixels = shadowPixels(d, palette, false);
  expect([...pixels]).toEqual([80, 80, 80, 255, 0, 0, 0, 255, 0, 0, 0, 255,
    50, 50, 50, 255, 70, 70, 70, 255]);
  d.score = new Float32Array([-1, 0, 50, 100, 255]);
  d.fingerMask.fill(0); d.valid.fill(1);
  expect([...shadowPixels(d, palette, true)]).toEqual([20, 20, 20, 255, 20, 20, 20, 255,
    40, 40, 40, 255, 60, 60, 60, 255, 60, 60, 60, 255]);
});
