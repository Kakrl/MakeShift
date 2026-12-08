/** Shared verification math and compact fixture importer. No runtime CV tuning. */
import { parseCvVideoCase, scoreTransitions, type CvVideoCase,
  type PredictedTransition, type ActiveKeyFrame } from "../../frontend/src/cv/videoEvaluation";
import type { VisionResult } from "../../frontend/src/cv/visionCameraPipeline";

const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const frame = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
function interval(x: unknown): [number, number] {
  if (!Array.isArray(x) || x.length !== 2 || !frame(x[0]) || !frame(x[1]) || x[0] >= x[1])
    throw new Error("Intervals must be nonempty [start, end) integer frame pairs");
  return [x[0], x[1]];
}
export function midiPitch(name: string): number {
  const match = /^([A-G])(#?)(-?\d+)$/.exec(name);
  if (!match) throw new Error(`Use a pitch such as C4 or C#4: ${name}`);
  const pitch = (Number(match[3]) + 1) * 12 +
    ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[match[1]] ?? 0) + (match[2] ? 1 : 0);
  if (pitch < 21 || pitch > 108) throw new Error(`Pitch outside piano range: ${name}`);
  return pitch;
}

/** Compact intervals are converted to the existing v2 scorer contract.
 * Hand/finger are placeholder metadata; this suite never scores attribution. */
export function parseVerificationClip(value: unknown): CvVideoCase {
  if (record(value) && "schemaVersion" in value) return parseCvVideoCase(value);
  if (!record(value) || typeof value.video !== "string" || !value.video ||
      typeof value.fps !== "number" || !Number.isFinite(value.fps) || value.fps <= 0 ||
      !frame(value.referenceFrame) || !record(value.keys))
    throw new Error("Labels require video, fps, octaves, referenceFrame, labeledRange and keys");
  const [start, end] = interval(value.labeledRange);
  const startingMidiNote = midiPitch(typeof value.startingNote === "string" ? value.startingNote : "C4");
  const pitches = new Set<number>();
  const events = Object.entries(value.keys).flatMap(([name, ranges]) => {
    const midiNote = midiPitch(name);
    if (pitches.has(midiNote)) throw new Error(`Duplicate pitch alias: ${name}`);
    pitches.add(midiNote);
    if (!Array.isArray(ranges)) throw new Error(`Expected interval list for ${name}`);
    let previousEnd = -1;
    return ranges.map((range, index) => {
      const [press, release] = interval(range);
      if (press <= previousEnd) throw new Error(`Overlapping or adjacent ${name} intervals need a visible release frame`);
      if (press < start || release >= end) throw new Error(`${name} needs both edges inside labeledRange`);
      previousEnd = release;
      const timing = (n: number) => ({ frame: n, earliestFrame: n, latestFrame: n });
      return { id: `${name}-${index + 1}`, hand: "Right", finger: "index",
        keyIndex: midiNote - startingMidiNote, midiNote, press: timing(press), release: timing(release) };
    });
  });
  return parseCvVideoCase({ schemaVersion: 2, video: value.video, framesPerSecond: value.fps,
    timebase: "video-frame", annotation: { pressDefinition: "First frame showing contact",
      releaseDefinition: "First frame without contact", fullyLabeledRange: { startFrame: start, endFrame: end - 1 } },
    calibration: { referenceFrame: value.referenceFrame, keyboard: { octaves: value.octaves, startingMidiNote } }, events });
}

export interface SheetCase { image: string; expected: "pass" | "fail"; octaves: number; reason?: string }
export function parseSheetCases(value: unknown): SheetCase[] {
  if (!Array.isArray(value)) throw new Error("cases.json must contain an array");
  const seen = new Set<string>();
  return value.map((x) => {
    if (!record(x) || typeof x.image !== "string" || !/^[^/\\]+\.(png|jpe?g)$/i.test(x.image) ||
        seen.has(x.image) || !["pass", "fail"].includes(String(x.expected)) ||
        !Number.isInteger(x.octaves) || Number(x.octaves) < 1 || Number(x.octaves) > 3 ||
        (x.reason !== undefined && typeof x.reason !== "string")) throw new Error("Invalid or duplicate sheet case");
    seen.add(x.image);
    return { image: x.image, expected: x.expected as SheetCase["expected"], octaves: Number(x.octaves), reason: x.reason as string | undefined };
  });
}

// Pixel coordinates: x right, y down. ID order 0,1,2,3 must be clockwise.
// Do not sort first: sorting hides wrong arrangements. Match native 400 px² floor.
export const SHEET_MIN_AREA_PX2 = 400;
export function sheetGeometryErrors(points: readonly { x: number; y: number }[]): string[] {
  if (points.length !== 4 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return ["invalid centers"];
  let twiceArea = 0;
  for (let i = 0; i < 4; i++) {
    const a = points[i], b = points[(i + 1) % 4], c = points[(i + 2) % 4];
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 1e-6)
      return ["IDs 0–3 must form a strictly convex clockwise quadrilateral"];
    twiceArea += a.x * b.y - a.y * b.x;
  }
  return twiceArea / 2 < SHEET_MIN_AREA_PX2 ? ["degenerate marker area"] : [];
}
export function evaluateSheet(result: VisionResult, expected: SheetCase["expected"]) {
  const accepted = result.referenceScan.status === "captured" && result.referenceReady && result.homographyReady;
  const errors = accepted ? (result.geometry ? sheetGeometryErrors(result.geometry.markerCenters) : ["missing geometry"]) : [];
  return { expected, accepted, passed: accepted === (expected === "pass") && errors.length === 0,
    errors, referenceScan: result.referenceScan, markerCenters: result.geometry?.markerCenters ?? null,
    markerIdentityEvidence: "Production detector requires exactly one of each ID 0–3; centers are indexed by ID" };
}

export function distribution(values: readonly number[]) {
  if (values.some(x => !Number.isFinite(x))) throw new Error("Nonfinite timing sample");
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (p: number) => sorted.length ? sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] : null;
  return { count: sorted.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95), maxMs: sorted.at(-1) ?? null,
    fractionAtOrAbove50Ms: sorted.length ? sorted.filter(x => x >= 50).length / sorted.length : null };
}

export function accuracyReport(clip: CvVideoCase, predictions: readonly PredictedTransition[], frames: readonly ActiveKeyFrame[], toleranceFrames = 1) {
  const scores = scoreTransitions(clip.events, predictions, toleranceFrames);
  const falsePositive = scores.press.falsePositive + scores.release.falsePositive;
  const falseNegative = scores.press.falseNegative + scores.release.falseNegative;
  const expectedTransitions = clip.events.length * 2;
  const combinedErrorRate = expectedTransitions ? (falsePositive + falseNegative) / expectedTransitions : null;
  const timing = (kind: "press" | "release") => distribution(scores[kind].matches.map(m => m.timingErrorFrames * 1000 / clip.framesPerSecond));
  return { scores, falsePositive, falseNegative, expectedTransitions, combinedErrorRate,
    denominator: "All labeled press and release transitions; wrong pitches contribute FP and FN; rate can exceed 100%",
    target: "combinedErrorRate < 0.03", passed: combinedErrorRate !== null && combinedErrorRate < 0.03,
    negativeOnlyPassed: expectedTransitions === 0 ? falsePositive === 0 : null,
    toleranceFrames, frameResolutionMs: 1000 / clip.framesPerSecond,
    sourceTiming: { press: timing("press"), release: timing("release"),
      meaning: "Signed source-frame detection offset, not processing time" },
    unmatchedPresses: scores.press.unmatchedPredicted, missedPresses: scores.press.unmatchedExpected,
    missedReleases: scores.release.unmatchedExpected, extraReleases: scores.release.unmatchedPredicted,
    keysStillDownAtEnd: frames.at(-1)?.activeKeyIndexes ?? [],
    attribution: "Wrong pitches and duplicate transitions appear in unmatched lists; no causal subtype is inferred" };
}

export interface ClockAnchor { performanceMs: number; audioSeconds: number; bracketMs: number }
export function mapAudioFrame(sample: number, rate: number, anchor: ClockAnchor) {
  if (!frame(sample) || !Number.isFinite(rate) || rate <= 0 ||
      !Number.isFinite(anchor.performanceMs) || !Number.isFinite(anchor.audioSeconds) ||
      anchor.audioSeconds < 0 || !Number.isFinite(anchor.bracketMs) || anchor.bracketMs < 0)
    throw new Error("Invalid audio clock alignment");
  return anchor.performanceMs + (sample / rate - anchor.audioSeconds) * 1000;
}
