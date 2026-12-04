import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, keyboardWidthMm, MARKER_INSET_MM, paperFits, startingNotes, usableLayout, validLayout } from "../../frontend/src/cv/keyboardLayout";
import { createTargetPressMatcher, getKeyTargets, getPianoCorners, getWhiteKeyPolygons, projectKeyRegions, projectTargetHatching } from "../../frontend/src/cv/keyboardGeometry";
import { computeHomography, invertHomography, projectPoint, type Homography } from "../../frontend/src/cv/homography";
import { PAGE_CORNERS } from "../../frontend/src/cv/calibration";
import type { Point } from "../../frontend/src/cv/types";
import { blackKeyIndexToMidi, keyIndexToMidi, pianoKeyIndexToMidi } from "../../frontend/src/cv/noteMap";

describe("actual-size octave layouts", () => {
  it.each([1, 2, 3])("matches printed target edges and angled hit testing for %i octaves", (octaves) => {
    const layout = { octaves, startingMidi: 48, whiteKeys: 7 * octaves + 1 };
    const markerInset = 188 / 22;
    const markerSpan = 188 + (octaves - 1) * 164.5 - 2 * markerInset;
    const homography = computeHomography(PAGE_CORNERS, [
      { x: 180, y: 150 }, { x: 900, y: 110 },
      { x: 1010, y: 750 }, { x: 70, y: 820 },
    ])!;
    const sheetPoint = (x: number, y: number) => ({
      x: (x - markerInset) / markerSpan, y: 0.1 + y / 187.5,
    });
    const regions = getKeyTargets(layout);
    const projected = projectKeyRegions(homography, regions)!;
    const geometry = { frameToSheet: invertHomography(homography)! };
    const match = createTargetPressMatcher(layout);
    const hit = (point: Point, ...keys: number[]) => [...match({
      geometry, pressedKeys: keys, pressRanges: [{ anchor: point }],
      fingertips: [{ point, pressed: true }],
    }).keys()];
    const verify = (polygon: Point[], center: number, length: number, width: number, depth: number, index: number) => {
      const left = center - width / 2;
      const right = center + width / 2;
      const bottom = length;
      const top = bottom - depth;
      const expectedCorners = [
        sheetPoint(left, top), sheetPoint(right, top),
        sheetPoint(right, bottom), sheetPoint(left, bottom),
      ];
      const actual = index < layout.whiteKeys
        ? projected.white[index] : projected.black[index - layout.whiteKeys];
      expectedCorners.forEach((point, i) => {
        expect(polygon[i].x).toBeCloseTo(point.x, 10);
        expect(polygon[i].y).toBeCloseTo(point.y, 10);
        const expected = projectPoint(homography, point)!;
        expect(actual[i].x).toBeCloseTo(expected.x, 8);
        expect(actual[i].y).toBeCloseTo(expected.y, 8);
      });
      const offset = pianoKeyIndexToMidi(index, layout)! - layout.startingMidi;
      for (const [x, y] of [[center, bottom - depth / 2], [left + 0.1, top + 1], [right - 0.1, top + 1]]) {
        const inside = projectPoint(homography, sheetPoint(x, y))!;
        expect(hit(inside, offset)).toEqual([offset]);
        expect(hit(inside, offset === 0 ? 1 : 0)).toEqual([]);
      }
      expect(hit(projectPoint(homography, sheetPoint(center, top - 1))!, offset)).toEqual([]);
      const hatchStart = projectPoint(homography, sheetPoint(left, top + 4))!;
      const hatchEnd = projectPoint(homography, sheetPoint(left + 4, top))!;
      const hatch = projectTargetHatching(homography, polygon, layout);
      const coordinates = hatch.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      [hatchStart.x, hatchStart.y, hatchEnd.x, hatchEnd.y].forEach((value, i) =>
        expect(coordinates[i]).toBeCloseTo(value, 8));
    };
    expect(regions.white).toHaveLength(layout.whiteKeys);
    expect(regions.black).toHaveLength(octaves * 5);
    regions.white.forEach((key, i) => verify(key, (i + 0.5) * 23.5, 150, 23.5, 32, i));
    regions.black.forEach((key, i) => verify(key,
      (Math.floor(i / 5) * 7 + [1, 2, 4, 5, 6][i % 5]) * 23.5, 90, 13.7, 22.4, layout.whiteKeys + i));
    const betweenCAndD = projectPoint(homography, sheetPoint(23.5, 130))!;
    expect(hit(betweenCAndD, 0, 2)).toEqual([0]);
    const blackTip = projectPoint(homography, sheetPoint(23.5, 89))!;
    expect(hit(blackTip, 0, 1, 2)).toEqual([1]);
  });

  it("preserves the original replay square sizes and key-tip inset", () => {
    const layout = DEFAULT_LAYOUT;
    const markerSpan = keyboardWidthMm(layout.octaves) - 2 * MARKER_INSET_MM;
    const { white, black } = getKeyTargets(layout, true);
    const assertSquare = ([topLeft, , bottomRight]: Point[], sizeMm: number, keyLengthMm: number) => {
      expect((bottomRight.x - topLeft.x) * markerSpan).toBeCloseTo(sizeMm);
      expect((bottomRight.y - topLeft.y) * 187.5).toBeCloseTo(sizeMm);
      expect(keyLengthMm - (bottomRight.y - 0.1) * 187.5).toBeCloseTo(2);
    };

    white.forEach((square) => assertSquare(square, 16, 150));
    black.forEach((square) => assertSquare(square, 10, 90));
  });

  it("expands both target shapes without turning hover, movement off the target, or another tip into a press", () => {
    const layout = DEFAULT_LAYOUT;
    const rectangles = createTargetPressMatcher(layout);
    const squares = createTargetPressMatcher(layout, true);
    const { white, black } = getKeyTargets(layout);
    const pick = ([left, , right]: Point[]) => ({ x: (left.x + right.x) / 2, y: left.y + 0.005 });
    const c = pick(white[0]);
    const cSharp = pick(black[0]);
    const frameToSheet: Homography = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const snapshot = {
      geometry: { frameToSheet },
      pressedKeys: [0, 1],
      pressRanges: [{ anchor: c }, { anchor: cSharp }],
    };
    const fingertips = [{ point: c, pressed: true }, { point: cSharp, pressed: true }];
    expect([...rectangles({ ...snapshot, fingertips }).keys()]).toEqual([0, 1]);
    expect(squares({ ...snapshot, fingertips }).size).toBe(0);
    expect(rectangles({ ...snapshot, fingertips: [
      { point: c, pressed: false }, { point: cSharp, pressed: false },
    ] }).size).toBe(0);
    expect(rectangles({ ...snapshot, fingertips: [
      { point: { ...c, y: c.y - 0.01 }, pressed: true },
      { point: { ...cSharp, y: cSharp.y + 0.05 }, pressed: true },
    ] }).size).toBe(0);
  });

  it.each([1, 2, 3])("matches %i assembled octaves to millimeters and hit regions", (octaves) => {
    const layout = { octaves, startingMidi: 48, whiteKeys: 7 * octaves + 1, paperOctaves: octaves };
    const polygons = getWhiteKeyPolygons(layout);
    const markerSpan = keyboardWidthMm(octaves) - 2 * MARKER_INSET_MM;
    expect(polygons).toHaveLength(7 * octaves + 1);
    const corners = getPianoCorners(layout);
    expect((corners[1].x - corners[0].x) * markerSpan).toBeCloseTo(keyboardWidthMm(octaves));
    polygons.forEach((polygon) => {
      expect((polygon[1].x - polygon[0].x) * markerSpan).toBeCloseTo(23.5);
    });
    expect(keyIndexToMidi(layout.whiteKeys - 1, layout)).toBe(48 + 12 * octaves);
  });

  it.each([1, 2, 3])("bounds all starting C choices for %i octaves", (octaves) => {
    for (const startingMidi of startingNotes(octaves)) {
      const layout = { octaves, startingMidi, whiteKeys: 7 * octaves + 1 };
      expect(usableLayout(layout)).toBe(true);
      expect(keyIndexToMidi(0, layout)).toBe(startingMidi);
      for (let index = 0; index < layout.whiteKeys; index++) {
        const midi = keyIndexToMidi(index, layout)!;
        expect(midi).toBeGreaterThanOrEqual(0);
        expect(midi).toBeLessThanOrEqual(127);
      }
      expect(keyIndexToMidi(layout.whiteKeys, layout)).toBeNull();
      for (let index = 0; index < octaves * 5; index++) {
        const expected = startingMidi + Math.floor(index / 5) * 12 +
          [1, 3, 6, 8, 10][index % 5];
        expect(blackKeyIndexToMidi(index, layout)).toBe(expected);
        expect(pianoKeyIndexToMidi(layout.whiteKeys + index, layout)).toBe(expected);
        expect(expected).toBeLessThanOrEqual(127);
      }
      expect(pianoKeyIndexToMidi(layout.whiteKeys + octaves * 5, layout)).toBeNull();
    }
  });

  it.each([null, {}, { ...DEFAULT_LAYOUT, octaves: 4 },
    { ...DEFAULT_LAYOUT, startingMidi: -12 }, { ...DEFAULT_LAYOUT, startingMidi: 49 },
    { ...DEFAULT_LAYOUT, startingMidi: 120 }, { ...DEFAULT_LAYOUT, startingMidi: NaN },
    { ...DEFAULT_LAYOUT, whiteKeys: 15 }, { ...DEFAULT_LAYOUT, paperOctaves: 0 },
    { ...DEFAULT_LAYOUT, paperFitOverride: "yes" }])("rejects invalid layout %j", (layout) => {
    expect(validLayout(layout)).toBe(false);
    expect(keyIndexToMidi(0, layout as typeof DEFAULT_LAYOUT)).toBeNull();
    expect(getWhiteKeyPolygons(layout as typeof DEFAULT_LAYOUT)).toEqual([]);
  });

  it("requires an explicit paper-fit override and extends at physical key pitch", () => {
    const layout = { octaves: 3, startingMidi: 48, whiteKeys: 22, paperOctaves: 1 };
    expect(paperFits(layout)).toBe(false);
    expect(usableLayout(layout)).toBe(false);
    expect(keyIndexToMidi(0, layout)).toBeNull();
    const overridden = { ...layout, paperFitOverride: true };
    expect(usableLayout(overridden)).toBe(true);
    const corners = getPianoCorners(overridden);
    expect(corners[1].x).toBeGreaterThan(2.9);
    expect(getWhiteKeyPolygons(overridden)).toHaveLength(22);
    expect(keyIndexToMidi(21, overridden)).toBe(84);
  });
});
