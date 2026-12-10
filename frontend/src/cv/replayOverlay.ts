import { drawKeyPolygon, getBlackKeyPolygons, getKeyTargets, getWhiteKeyPolygons, projectKeyRegions } from "./keyboardGeometry";
import type { KeyboardLayout } from "./keyboardLayout";
import { blackKeyIndexToMidi, keyIndexToMidi } from "./noteMap";
import type { VisionResult } from "./visionCameraPipeline";

/** Replay-only drawing in source pixels. Never draw into the worker input. */
export function drawReplayOverlay(
  context: CanvasRenderingContext2D, result: VisionResult, layout: KeyboardLayout,
  active: readonly number[], mode: "targets" | "legacy-squares" | "full-keys",
) {
  const color = (token: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${token}`).trim();
  context.save();
  context.lineWidth = Math.max(2, result.width / 500);
  if (result.geometry) {
    const regions = mode === "full-keys"
      ? { white: getWhiteKeyPolygons(layout), black: getBlackKeyPolygons(layout) }
      : getKeyTargets(layout, mode === "legacy-squares");
    const projected = projectKeyRegions(result.geometry.sheetToFrame, regions);
    if (projected) for (const kind of ["white", "black"] as const) {
      projected[kind].forEach((polygon, index) => {
        const midi = kind === "white" ? keyIndexToMidi(index, layout) : blackKeyIndexToMidi(index, layout);
        const pressed = midi !== null && active.includes(midi - layout.startingMidi);
        context.strokeStyle = color(pressed ? "blue" : "yellow");
        drawKeyPolygon(context, polygon, color("blue"), pressed ? 0.5 : 0);
      });
    }
  }
  context.strokeStyle = color("purple");
  for (const range of result.pressRanges) {
    drawKeyPolygon(context, range.outline, color("purple"), 0);
    context.beginPath();
    context.arc(range.anchor.x, range.anchor.y, 4, 0, Math.PI * 2);
    context.stroke();
  }
  for (const tip of result.fingertips) {
    context.beginPath();
    context.arc(tip.point.x, tip.point.y, 6, 0, Math.PI * 2);
    context.fillStyle = color(tip.pressed ? "green" : "white");
    context.fill();
    context.strokeStyle = color("ink");
    context.stroke();
  }
  context.restore();
}
