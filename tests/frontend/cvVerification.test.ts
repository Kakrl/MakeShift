import { describe, expect, it, vi, afterEach } from "vitest";
import { accuracyReport, distribution, evaluateSheet, mapAudioFrame, midiPitch,
  parseSheetCases, parseVerificationClip, sheetGeometryErrors } from "./cvVerification";
import { PIANO_SAMPLES, SampledPiano } from "../../frontend/public/audio/sampled-piano.js";
import type { VisionResult } from "../../frontend/src/cv/visionCameraPipeline";

const labels = () => ({ video: "take.mp4", fps: 30, octaves: 1, referenceFrame: 0,
  labeledRange: [1, 40], keys: { C4: [[5, 10], [20, 25]], E4: [[5, 10]] } });
const square = [{ x: 10, y: 10 }, { x: 110, y: 10 }, { x: 110, y: 110 }, { x: 10, y: 110 }];
afterEach(() => vi.unstubAllGlobals());

describe("CV verification inputs and scoring", () => {
  it("imports repeated notes, chords, black keys and half-open frame bounds", () => {
    const clip = parseVerificationClip({ ...labels(), keys: { ...labels().keys, "C#4": [[11, 15]] } });
    expect(clip.annotation.fullyLabeledRange).toEqual({ startFrame: 1, endFrame: 39 });
    expect(clip.events[0].press.frame).toBe(5);
    expect(clip.events[0].release.frame).toBe(10);
    expect(clip.events.at(-1)?.midiNote).toBe(61);
    expect(parseVerificationClip(clip)).toEqual(clip);
    expect(midiPitch("C4")).toBe(60);
  });
  it.each([
    { referenceFrame: 1 }, { fps: 0 }, { fps: Infinity }, { octaves: 4 },
    { startingNote: "D4" }, { keys: { C3: [[5, 10]] } },
    { keys: { C4: [[10, 5]] } }, { keys: { C4: [[0, 5]] } },
    { keys: { C4: [[5, 40]] } }, { keys: { C4: [[5, 10], [10, 15]] } },
    { keys: { C4: [[5, 10], [9, 15]] } }, { keys: { C4: [[5.5, 10]] } },
    { keys: { "B#3": [[5, 10]], C4: [[15, 20]] } },
  ])("rejects invalid compact annotations %j", patch => {
    expect(() => parseVerificationClip({ ...labels(), ...patch })).toThrow();
  });
  it("handles silence without manufacturing a zero-error certification", () => {
    const clip = parseVerificationClip({ ...labels(), keys: {} });
    const score = accuracyReport(clip, [], []);
    expect(score.combinedErrorRate).toBeNull(); expect(score.passed).toBe(false);
    expect(score.negativeOnlyPassed).toBe(true);
    expect(accuracyReport(clip, [{ kind: "press", keyIndex: 0, frame: 5, mediaTimeMs: 0 }], []).negativeOnlyPassed).toBe(false);
  });
  it("keeps the explicit version 2 migration error for legacy sidecars", () => {
    expect(() => parseVerificationClip({ schemaVersion: 1 })).toThrow(/schemaVersion 2/);
  });
  it("counts wrong pitches as FP and FN, and retains missed releases and stuck keys", () => {
    const clip = parseVerificationClip({ ...labels(), keys: { C4: [[5, 10]] } });
    const report = accuracyReport(clip, [{ kind: "press", keyIndex: 1, frame: 5, mediaTimeMs: 0 }],
      [{ frame: 39, mediaTimeMs: 1300, activeKeyIndexes: [1] }]);
    expect(report.falsePositive).toBe(1); expect(report.falseNegative).toBe(2);
    expect(report.combinedErrorRate).toBe(1.5);
    expect(report.missedReleases).toHaveLength(1); expect(report.keysStillDownAtEnd).toEqual([1]);
  });
  it("reports signed timing offsets and does not match extra repeats twice", () => {
    const clip = parseVerificationClip({ ...labels(), keys: { C4: [[5, 10]] } });
    const report = accuracyReport(clip, [
      { kind: "press", keyIndex: 0, frame: 4, mediaTimeMs: 0 },
      { kind: "press", keyIndex: 0, frame: 5, mediaTimeMs: 0 },
      { kind: "release", keyIndex: 0, frame: 11, mediaTimeMs: 0 },
    ], []);
    expect(report.falsePositive).toBe(1);
    expect(report.sourceTiming.release.p50Ms).toBeCloseTo(1000 / 30);
  });
  it("uses strict under-3% and sums edges as the denominator", () => {
    const clip = parseVerificationClip({ ...labels(), keys: { C4: [[5, 10]] } });
    const report = accuracyReport(clip, [{ kind: "press", keyIndex: 0, frame: 5, mediaTimeMs: 0 },
      { kind: "release", keyIndex: 0, frame: 10, mediaTimeMs: 0 }], []);
    expect(report.expectedTransitions).toBe(2); expect(report.passed).toBe(true);
  });
});

describe("sheet acceptance without sorting marker IDs", () => {
  it("validates manifest filenames, duplicate images and expected labels", () => {
    expect(parseSheetCases([{ image: "a.jpg", expected: "pass", octaves: 1 }])).toHaveLength(1);
    for (const image of ["../a.jpg", "a.gif", "folder/a.png"]) expect(() => parseSheetCases([{ image, expected: "pass", octaves: 1 }])).toThrow();
    expect(() => parseSheetCases([{ image: "a.png", expected: "maybe", octaves: 1 }])).toThrow();
    expect(() => parseSheetCases(Array(2).fill({ image: "a.png", expected: "pass", octaves: 1 }))).toThrow();
  });
  it("accepts clockwise quadrilaterals and rotations, rejects reversed/crossed/duplicate/degenerate centers", () => {
    expect(sheetGeometryErrors(square)).toEqual([]);
    expect(sheetGeometryErrors(square.map(p => ({ x: 200 - p.y, y: p.x })))).toEqual([]);
    for (const points of [[...square].reverse(), [square[0], square[2], square[1], square[3]],
      [square[0], square[0], square[2], square[3]], square.map(p => ({ x: p.x / 100, y: p.y / 100 })),
      square.map(p => ({ x: p.x, y: NaN }))]) expect(sheetGeometryErrors(points).length).toBeGreaterThan(0);
  });
  it("requires a fresh captured status even if old geometry is ready", () => {
    const result = { referenceScan: { status: "idle", reason: null }, referenceReady: true,
      homographyReady: true, geometry: { markerCenters: square } } as VisionResult;
    expect(evaluateSheet(result, "pass").passed).toBe(false);
    expect(evaluateSheet({ ...result, referenceScan: { status: "captured", reason: null } }, "pass").passed).toBe(true);
    expect(evaluateSheet({ ...result, referenceScan: { status: "captured", reason: null } }, "fail").passed).toBe(false);
  });
});

describe("render timing clocks and output", () => {
  it("maps render sample position independently of acknowledgment arrival time", () => {
    const anchor = { performanceMs: 1500, audioSeconds: 2, bracketMs: 0.2 };
    expect(mapAudioFrame(96_480, 48_000, anchor)).toBeCloseTo(1510);
    expect(() => mapAudioFrame(-1, 48000, anchor)).toThrow();
    expect(() => mapAudioFrame(1, 0, anchor)).toThrow();
    expect(distribution([]).p95Ms).toBeNull();
    expect(distribution([-5, 10, 50, 90])).toEqual({ count: 4, p50Ms: 10, p95Ms: 90, maxMs: 90, fractionAtOrAbove50Ms: 0.5 });
  });
  it("does not acknowledge leading silence or mute; tracks independent chord/repeated-pitch identities and clears reset", async () => {
    const messages: unknown[] = [];
    vi.stubGlobal("sampleRate", 48000); vi.stubGlobal("currentFrame", 96000);
    vi.stubGlobal("registerProcessor", vi.fn());
    vi.stubGlobal("AudioWorkletProcessor", class { port = { postMessage: (data: unknown) => messages.push(data), onmessage: null }; });
    const { PianoProcessor } = await import("../../frontend/public/audio/piano-worklet.js");
    const bank = PIANO_SAMPLES.map(({ note }) => ({ note, offset: 0, gain: 0.05,
      left: Float32Array.from({ length: 4800 }, (_, i) => i < 130 ? 0 : 0.5),
      right: Float32Array.from({ length: 4800 }, (_, i) => i < 130 ? 0 : 0.5) }));
    const processor = new PianoProcessor({ processorOptions: { samples: bank, measureOutput: true } });
    const port = (processor as unknown as { port: { onmessage: (event: { data: unknown }) => void } }).port;
    const send = (data: unknown) => port.onmessage({ data });
    send({ type: "reset", session: 1 });
    for (const press of [1, 2]) send({ type: "note-on", session: 1, press, note: 60, velocity: 0.5 });
    const render = (volume: number) => processor.process([], [[new Float32Array(128), new Float32Array(128)]], { volume: new Float32Array([volume]) });
    const receipts = () => messages.filter((x): x is { type: string; sampleFrame: number; press: number } => !!x && typeof x === "object" && "type" in x && x.type === "rendered-note");
    render(1); expect(receipts()).toHaveLength(0);
    vi.stubGlobal("currentFrame", 96128); render(0); expect(receipts()).toHaveLength(0);
    vi.stubGlobal("currentFrame", 96256); render(1);
    expect(receipts().map(x => x.press)).toEqual([1, 2]);
    expect(receipts().map(x => x.sampleFrame)).toEqual([96256, 96256]);
    render(1); expect(receipts()).toHaveLength(2);
    send({ type: "reset", session: 2 }); render(1); expect(receipts()).toHaveLength(2);
    send({ type: "note-on", session: 1, press: 3, note: 60, velocity: 0.5 }); render(1);
    expect(receipts()).toHaveLength(2);
    const timed = new PianoProcessor({ processorOptions: { samples: bank, measureOutput: true } });
    const timedPort = (timed as unknown as { port: { onmessage: (event: { data: unknown }) => void } }).port;
    timedPort.onmessage({ data: { type: "reset", session: 3 } });
    timedPort.onmessage({ data: { type: "note-on", session: 3, press: 1, note: 60, velocity: 0.5 } });
    vi.stubGlobal("currentFrame", 1000);
    timed.process([], [[new Float32Array(128), new Float32Array(128)]], { volume: new Float32Array([1]) });
    expect(receipts()).toHaveLength(2);
    vi.stubGlobal("currentFrame", 1128);
    timed.process([], [[new Float32Array(128), new Float32Array(128)]], { volume: new Float32Array([1]) });
    expect(receipts().at(-1)?.sampleFrame).toBe(1130); // Bank's first nonzero is sample 130.
    const normal = new SampledPiano(48000, bank);
    normal.handle({ type: "reset", session: 1 }); normal.handle({ type: "note-on", session: 1, press: 1, note: 60, velocity: 0.5 });
    normal.render(new Float32Array(512));
    expect(normal.voices[0].outputFrame).toBe(-1);
  });
});
