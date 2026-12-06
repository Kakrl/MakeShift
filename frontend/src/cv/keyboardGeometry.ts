import type { Point } from "./types";
import { projectPoint, type Homography } from "./homography";
import { DEFAULT_LAYOUT, MARKER_INSET_MM, WHITE_KEY_PITCH_MM, keyboardWidthMm, paperOctaves, validLayout, type KeyboardLayout } from "./keyboardLayout";
import keyTargets from "./keyTargets.json";
import { blackKeyIndexToMidi, keyIndexToMidi } from "./noteMap";

const BLACK_KEY_WIDTH_MM = 13.7;
const BLACK_KEY_LENGTH_MM = 90;
const WHITE_KEY_LENGTH_MM = 150;
const KEY_TOP = 0.1;
const KEY_BOTTOM = 0.9;
export const MARKER_HEIGHT_MM = WHITE_KEY_LENGTH_MM / (KEY_BOTTOM - KEY_TOP);
const BLACK_KEY_BOUNDARIES = [1, 2, 4, 5, 6] as const;
// Preserve the printed target dimensions used by legacy-squares replay.
const LEGACY_SQUARES = { whiteSizeMm: 16, blackSizeMm: 10, tipInsetMm: 2 };
const PRESS_MATCH_RADIUS_MM = WHITE_KEY_PITCH_MM / 4;
const EDGE_EPSILON = 1e-10;

export const PIANO_CORNERS = getPianoCorners(DEFAULT_LAYOUT);

export const WHITE_KEY_COUNT = DEFAULT_LAYOUT.whiteKeys;

export function getPianoCorners(layout: KeyboardLayout = DEFAULT_LAYOUT): Point[] {
  if (!validLayout(layout)) return [];
  const markerSpan = keyboardWidthMm(paperOctaves(layout)) - 2 * MARKER_INSET_MM;
  const left = -MARKER_INSET_MM / markerSpan;
  const right = left + keyboardWidthMm(layout.octaves) / markerSpan;
  return [{ x: left, y: KEY_TOP }, { x: right, y: KEY_TOP },
    { x: right, y: KEY_BOTTOM }, { x: left, y: KEY_BOTTOM }];
}

function pointOnPiano(u: number, v: number, corners: Point[]): Point {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners;
  const top = {
    x: topLeft.x + (topRight.x - topLeft.x) * u,
    y: topLeft.y + (topRight.y - topLeft.y) * u,
  };
  const bottom = {
    x: bottomLeft.x + (bottomRight.x - bottomLeft.x) * u,
    y: bottomLeft.y + (bottomRight.y - bottomLeft.y) * u,
  };

  return {
    x: top.x + (bottom.x - top.x) * v,
    y: top.y + (bottom.y - top.y) * v,
  };
}

export function getWhiteKeyPolygons(layout: KeyboardLayout = DEFAULT_LAYOUT): Point[][] {
  const corners = getPianoCorners(layout);
  if (corners.length !== 4) return [];
  return Array.from({ length: layout.whiteKeys }, (_, index) => {
    const left = index / layout.whiteKeys;
    const right = (index + 1) / layout.whiteKeys;

    return [
      pointOnPiano(left, 0, corners),
      pointOnPiano(right, 0, corners),
      pointOnPiano(right, 1, corners),
      pointOnPiano(left, 1, corners),
    ];
  });
}

/** Black-key polygons in the same canonical space as the white-key regions. */
export function getBlackKeyPolygons(
  layout: KeyboardLayout = DEFAULT_LAYOUT,
): Point[][] {
  const corners = getPianoCorners(layout);
  if (corners.length !== 4) return [];

  const keyboardWidth = keyboardWidthMm(layout.octaves);
  const halfWidth = BLACK_KEY_WIDTH_MM / (2 * keyboardWidth);
  const blackKeyLength = BLACK_KEY_LENGTH_MM / WHITE_KEY_LENGTH_MM;
  return Array.from(
    { length: layout.octaves * BLACK_KEY_BOUNDARIES.length },
    (_, index) => {
      const octave = Math.floor(index / BLACK_KEY_BOUNDARIES.length);
      const boundary = BLACK_KEY_BOUNDARIES[
        index % BLACK_KEY_BOUNDARIES.length
      ];
      const center = (octave * 7 + boundary) / layout.whiteKeys;
      const left = center - halfWidth;
      const right = center + halfWidth;

      return [
        pointOnPiano(left, 0, corners),
        pointOnPiano(right, 0, corners),
        pointOnPiano(right, blackKeyLength, corners),
        pointOnPiano(left, blackKeyLength, corners),
      ];
    },
  );
}

/** Canonical targets, in the same pitch order as the corresponding outlines. */
export function getKeyTargets(layout: KeyboardLayout = DEFAULT_LAYOUT, legacySquares = false) {
  const corners = getPianoCorners(layout);
  if (corners.length !== 4) return { white: [], black: [] };

  const tipInsetMm = legacySquares ? LEGACY_SQUARES.tipInsetMm : 0;

  function target(center: number, keyLength: number, widthMm: number, depthMm: number) {
    const halfWidth = widthMm / (2 * keyboardWidthMm(layout.octaves));
    const bottom = (keyLength - tipInsetMm) / WHITE_KEY_LENGTH_MM;
    const top = bottom - depthMm / WHITE_KEY_LENGTH_MM;
    return [
      pointOnPiano(center - halfWidth, top, corners),
      pointOnPiano(center + halfWidth, top, corners),
      pointOnPiano(center + halfWidth, bottom, corners),
      pointOnPiano(center - halfWidth, bottom, corners),
    ];
  }

  return {
    white: Array.from({ length: layout.whiteKeys }, (_, index) =>
      target((index + 0.5) / layout.whiteKeys, WHITE_KEY_LENGTH_MM,
        legacySquares ? LEGACY_SQUARES.whiteSizeMm : WHITE_KEY_PITCH_MM,
        legacySquares ? LEGACY_SQUARES.whiteSizeMm : keyTargets.whiteDepthMm),
    ),
    black: Array.from({ length: layout.octaves }, (_, octave) =>
      BLACK_KEY_BOUNDARIES.map((boundary) =>
        target((octave * 7 + boundary) / layout.whiteKeys, BLACK_KEY_LENGTH_MM,
          legacySquares ? LEGACY_SQUARES.blackSizeMm : BLACK_KEY_WIDTH_MM,
          legacySquares ? LEGACY_SQUARES.blackSizeMm : keyTargets.blackDepthMm),
      ),
    ).flat(),
  };
}

/** Physical diagonal strokes, projected separately so they follow perspective. */
export function projectTargetHatching(
  homography: Homography, target: Point[], layout: KeyboardLayout,
): string {
  const [left, , right] = target;
  const span = keyboardWidthMm(paperOctaves(layout)) - 2 * MARKER_INSET_MM;
  const width = (right.x - left.x) * span;
  const depth = (right.y - left.y) * MARKER_HEIGHT_MM;
  const vertex = (x: number, y: number) => projectPoint(homography, {
    x: left.x + x / span, y: left.y + y / MARKER_HEIGHT_MM,
  });
  const lines: string[] = [];
  const spacing = keyTargets.hatchSpacingMm;
  for (let offset = spacing; offset < width + depth - EDGE_EPSILON; offset += spacing) {
    const a = vertex(Math.max(0, offset - depth), Math.min(depth, offset));
    const b = vertex(Math.min(width, offset), Math.max(0, offset - width));
    if (a && b) lines.push(`M${a.x},${a.y}L${b.x},${b.y}`);
  }
  return lines.join(" ");
}

export function projectKeyRegions(
  homography: Homography,
  { white, black }: ReturnType<typeof getKeyTargets>,
) {
  const project = (keys: Point[][]) => keys.map((key) =>
    key.map((point) => projectPoint(homography, point)),
  );
  const projectedWhite = project(white);
  const projectedBlack = project(black);
  const validPolygon = (key: (Point | null)[]): key is Point[] =>
    key.every((point) => point !== null && Number.isFinite(point.x) && Number.isFinite(point.y));
  return white.length && projectedWhite.every(validPolygon) && projectedBlack.every(validPolygon)
    ? { white: projectedWhite, black: projectedBlack }
    : null;
}

export type TargetContact = { anchor: Point; point: Point };

/** Keep a Vision-confirmed press only while its current tip is in the same target. */
export function createTargetPressMatcher(layout: KeyboardLayout, legacySquares = false) {
  const { white, black } = getKeyTargets(layout, legacySquares);
  const targets = [
    ...black.map((polygon, index) => ({ polygon, midi: blackKeyIndexToMidi(index, layout) })),
    ...white.map((polygon, index) => ({ polygon, midi: keyIndexToMidi(index, layout) })),
  ];
  const span = keyboardWidthMm(paperOctaves(layout)) - 2 * MARKER_INSET_MM;
  const targetAt = (sheet: Point) => targets.find(({ polygon: [left, , right] }) =>
    sheet.x >= left.x - EDGE_EPSILON && sheet.x <= right.x + EDGE_EPSILON &&
    sheet.y >= left.y - EDGE_EPSILON && sheet.y <= right.y + EDGE_EPSILON);
  return ({ geometry, pressedKeys, pressRanges, fingertips }: {
    geometry: { frameToSheet: Homography } | null;
    pressedKeys: readonly number[];
    pressRanges: readonly { anchor: Point }[];
    fingertips: readonly { point: Point; pressed: boolean }[];
  }) => {
    const matches = new Map<number, TargetContact[]>();
    if (!geometry || !pressedKeys.length) return matches;
    const anchors = pressRanges.flatMap(({ anchor }) => {
      const sheet = projectPoint(geometry.frameToSheet, anchor);
      return sheet ? [{ anchor, sheet, target: targetAt(sheet) }] : [];
    });
    const contacts = new Map<number, TargetContact[]>();
    for (const { point, pressed } of fingertips) {
      if (!pressed) continue;
      const sheet = projectPoint(geometry.frameToSheet, point);
      const target = sheet && targetAt(sheet);
      if (!sheet || !target || target.midi === null) continue;
      const key = target.midi - layout.startingMidi;
      if (!pressedKeys.includes(key)) continue;
      let closest: Point | undefined;
      let distance = PRESS_MATCH_RADIUS_MM + EDGE_EPSILON;
      for (const candidate of anchors) {
        if (candidate.target !== target) continue;
        const gap = Math.hypot((sheet.x - candidate.sheet.x) * span,
          (sheet.y - candidate.sheet.y) * MARKER_HEIGHT_MM);
        if (gap < distance) {
          closest = candidate.anchor;
          distance = gap;
        }
      }
      if (!closest) continue;
      const existing = contacts.get(key);
      if (existing) existing.push({ anchor: closest, point });
      else contacts.set(key, [{ anchor: closest, point }]);
    }
    for (const key of pressedKeys) {
      const contact = contacts.get(key);
      if (contact) matches.set(key, contact);
    }
    return matches;
  };
}

export function drawKeyPolygon(
  context: CanvasRenderingContext2D,
  key: Point[],
  fillStyle: string,
  fillOpacity: number,
): void {
  context.beginPath();
  key.forEach((corner, index) => {
    if (index === 0) context.moveTo(corner.x, corner.y);
    else context.lineTo(corner.x, corner.y);
  });
  context.closePath();
  if (fillOpacity > 0) {
    context.save();
    context.globalAlpha = fillOpacity;
    context.fillStyle = fillStyle;
    context.fill();
    context.restore();
  }
  context.stroke();
}

export function pressWhiteKey(
  context: CanvasRenderingContext2D,
  key: Point[],
  fillStyle: string,
): void {
  drawKeyPolygon(context, key, fillStyle, 0.78);
}

export function releaseWhiteKey(
  context: CanvasRenderingContext2D,
  key: Point[],
  fillStyle: string,
): void {
  drawKeyPolygon(context, key, fillStyle, 0.3);
}

/** Draw the black-key caps over the white-key regions. */
export function drawBlackKey(
  context: CanvasRenderingContext2D,
  key: Point[],
  fillStyle: string,
): void {
  context.strokeStyle = fillStyle;
  drawKeyPolygon(context, key, fillStyle, 0.68);
}
