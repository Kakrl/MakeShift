// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getKeyTargets } from "../../frontend/src/cv/keyboardGeometry";
import { LandmarkMotionPipeline } from "../../frontend/src/cv/landmarkMotionPipeline";
import {
  VisionCameraPipeline,
  type VisionCameraOptions,
  type VisionResult,
} from "../../frontend/src/cv/visionCameraPipeline";

let now: number;
let time: number;
let camera: {
  deviceId: string;
  width: number;
  height: number;
  facingMode: string;
} | null;
let video: HTMLVideoElement;
let sessionId: string | null;
let pipeline: VisionCameraPipeline;
let options: VisionCameraOptions;
let worker: {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  onmessageerror: (() => void) | null;
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
};
const frame = () =>
  worker.postMessage.mock.calls.filter(([m]) => m.type === "frame").at(-1)![0];
const geometry: NonNullable<VisionResult["geometry"]> = {
  frameToSheet: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  sheetToFrame: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  markerCenters: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  keyboardOutline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  whiteKeyPolygons: [],
};
const pixelGeometry: NonNullable<VisionResult["geometry"]> = {
  ...geometry,
  frameToSheet: [0.001, 0, 0, 0, 0.001, 0, 0, 0, 1],
  sheetToFrame: [1000, 0, 0, 0, 1000, 0, 0, 0, 1],
};
const reply = (result: Partial<VisionResult> = {}) => {
  const request = frame();
  worker.onmessage?.({
    data: {
      type: "frame",
      id: request.id,
      epoch: request.epoch,
      processMs: 20,
      result: { width: request.width, height: request.height, pressedKeys: [], ...result },
    },
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  now = 100;
  time = 1;
  sessionId = "first";
  camera = { deviceId: "camera", width: 2, height: 2, facingMode: "" };
  video = {
    readyState: 4,
    get currentTime() {
      return time;
    },
  } as HTMLVideoElement;
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(16) })),
  } as unknown as CanvasRenderingContext2D);
  worker = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  options = {
    video: () => video,
    camera: () => camera,
    layout: { octaves: 1, startingMidi: 48, whiteKeys: 8 },
    sessionId: () => sessionId,
    onFrame: vi.fn(),
    onUnavailable: vi.fn(),
    onStatus: vi.fn(),
  };
  pipeline = new VisionCameraPipeline(
    options,
    () => now,
    () => worker as unknown as Worker,
  );
  pipeline.start();
  worker.onmessage?.({ data: { type: "ready" } });
});
afterEach(() => {
  pipeline.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("sends one transferable frame and samples the newest frame after completion without a backlog", () => {
  pipeline.tick();
  const first = frame();
  expect(first.rgba).toBeInstanceOf(Uint8ClampedArray);
  expect(worker.postMessage.mock.calls.at(-1)![1]).toEqual([first.rgba.buffer]);
  time = 2;
  pipeline.tick();
  time = 3;
  pipeline.tick();
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
  const { white, black } = getKeyTargets(options.layout);
  const center = ([a, , c]: { x: number; y: number }[]) =>
    ({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 });
  const points = [center(white[0]), center(black[0]), { x: center(white[7]).x, y: 0.5 }];
  reply({ geometry, pressedKeys: [0, 1, 12],
    pressRanges: points.map((anchor) => ({ anchor, outline: [] })),
    fingertips: points.map((point, id) => ({ id, point, pressed: true, state: "pressed" })),
  });
  expect(options.onFrame).toHaveBeenCalledWith(
    expect.objectContaining({
      timestampMs: 100,
      sessionId: "first",
      result: expect.objectContaining({ pressedKeys: [0, 1] }),
    }),
  );
  pipeline.tick();
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  reply();
  pipeline.tick();
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
});
it("passes a shadow onset immediately with no estimated velocity when landmarks are missing", () => {
  const [left, , right] = getKeyTargets(options.layout).white[0];
  camera = { ...camera!, width: 1000, height: 1000 };
  const anchor = { x: (left.x + right.x) * 500, y: (left.y + right.y) * 500 };
  const ready = { geometry: pixelGeometry, referenceReady: true, homographyReady: true, referenceRevision: 1 };
  pipeline.tick();
  reply({ ...ready, fingertips: [
    { id: 1, point: { ...anchor, y: anchor.y - 52 }, pressed: false, state: "released" },
  ] });
  time += 0.04;
  now += 12;
  pipeline.tick();
  const point = { ...anchor, y: anchor.y + 2 };
  reply({ ...ready, pressedKeys: [0], pressRanges: [{ anchor, outline: [] }], fingertips: [
    { id: 5, point, pressed: true, state: "pressed" },
  ] });
  expect(options.onFrame).toHaveBeenCalledTimes(2);
  expect(options.onFrame).toHaveBeenLastCalledWith(expect.objectContaining({
    timestampMs: 112,
    velocities: new Map(),
    result: expect.objectContaining({ pressedKeys: [0] }),
  }));

  const edge = { ...anchor, y: left.y * 1000 + 5 };
  const outside = { ...edge, y: left.y * 1000 - 5 };
  time += 0.04;
  pipeline.tick();
  reply({ ...ready, pressedKeys: [0], pressRanges: [{ anchor: edge, outline: [] }], fingertips: [
    { id: 5, point: outside, pressed: true, state: "pressed" },
  ] });
  expect(options.onFrame).toHaveBeenLastCalledWith(expect.objectContaining({
    contacts: new Map(),
    result: expect.objectContaining({ pressedKeys: [] }),
  }));
});
it.each([
  { mode: "ready", displacement: 0, expected: 0.97735849 },
  { mode: "retreating", displacement: 0, expected: undefined },
  { mode: "late", displacement: 32, expected: undefined },
  { mode: "ready", displacement: 32, expected: 0.97735849 },
  { mode: "failed", displacement: 32, expected: undefined },
  { mode: "invalidated", displacement: 32, expected: undefined },
  { mode: "ready", displacement: 16.8, expected: 0.97735849 },
  { mode: "medium depth", displacement: 32, expected: 0.91886792 },
  { mode: "late", displacement: 16.8, expected: undefined },
])("dispatches an immediate shadow press with $mode landmark motion and $displacement travel", async ({
  mode, displacement, expected,
}) => {
  const landmarkWorker = { ...worker, postMessage: vi.fn(), terminate: vi.fn() };
  const snapshot = vi.fn(async () => ({ close: vi.fn() }) as unknown as ImageBitmap);
  const release = vi.fn();
  const landmarks = new LandmarkMotionPipeline(() => landmarkWorker as unknown as Worker, snapshot, () => release);
  vi.stubGlobal("createImageBitmap", snapshot);
  pipeline.dispose();
  pipeline = new VisionCameraPipeline(
    options, () => now, () => worker as unknown as Worker, () => landmarks,
  );
  pipeline.start();
  worker.onmessage?.({ data: { type: "ready" } });
  const [left, , right] = getKeyTargets(options.layout).white[0];
  camera = { ...camera!, width: 1000, height: 1000 };
  const point = { x: (left.x + right.x) * 500, y: (left.y + right.y) * 500 };
  const ready = { geometry: pixelGeometry, referenceReady: true, homographyReady: true, referenceRevision: 1 };
  pipeline.tick();
  reply({ ...ready, fingertips: [] });
  landmarkWorker.onmessage?.({ data: { type: "ready" } });

  const motions = (depth: number) => {
    const points = Array.from({ length: 21 }, () => ({ x: 0.4, y: 0.7, z: 0 }));
    points[9] = { x: 0.4, y: 0.5, z: 0 };
    points[8] = { x: point.x / 1000, y: point.y / 1000, z: depth };
    const worldPoints = points.map(point => ({ ...point }));
    worldPoints[5] = { x: 0.35, y: 0.5, z: 0 };
    worldPoints[17] = { x: 0.45, y: 0.5, z: 0 };
    worldPoints[7] = { x: 0.4, y: 0.47, z: depth };
    return [{ side: "Left", points, worldPoints }];
  };
  const complete = (depth: number) => landmarkWorker.onmessage?.({
    data: { type: "motion", id: landmarkWorker.postMessage.mock.lastCall?.[0].id, hands: motions(depth) },
  });
  time += 0.04;
  now += 40;
  pipeline.tick();
  await Promise.resolve();
  complete(0);
  reply({ ...ready, fingertips: [
    { id: 4, point: { ...point, y: point.y - displacement }, pressed: false, state: "released" },
  ] });
  time += 0.04;
  now += 40;
  pipeline.tick();
  await Promise.resolve();
  if (mode === "ready") complete(0.032);
  if (mode === "retreating") complete(-0.04);
  if (mode === "medium depth") complete(0.0168);
  if (mode === "failed") landmarkWorker.onmessage?.({ data: { type: "error" } });
  if (mode === "invalidated") {
    pipeline.setReference();
    complete(-0.04);
  }

  const press = {
    ...ready, pressedKeys: [0], pressRanges: [{ anchor: point, outline: [] }],
    fingertips: [{ id: 7, point, pressed: true, state: "pressed" as const }],
  };
  reply(press);
  expect(options.onFrame).toHaveBeenLastCalledWith(expect.objectContaining({
    timestampMs: now,
    result: expect.objectContaining({ pressedKeys: [0] }),
  }));
  const usedMediaPipe = mode === "ready" || mode === "medium depth";
  const strikeFrame = vi.mocked(options.onFrame).mock.lastCall?.[0];
  if (expected === undefined) expect(strikeFrame?.velocities.size).toBe(0);
  else expect(strikeFrame?.velocities.get(0)?.velocity).toBeCloseTo(expected, 7);
  expect(pipeline.diagnostics.visionFrames).toBe(3);
  expect(pipeline.diagnostics.landmarks?.completedFrames).toBe(usedMediaPipe || mode === "retreating" ? 2 : 1);
  expect(pipeline.diagnostics.landmarks?.status).toBe(mode === "failed" ? "unavailable" : "ready");
  if (mode === "late") {
    time += 0.04;
    pipeline.tick();
    expect(snapshot).toHaveBeenCalledTimes(2);
    complete(-0.04);
    reply(press);
    expect(options.onFrame).toHaveBeenLastCalledWith(expect.objectContaining({ velocities: new Map() }));
  }
  pipeline.dispose();
  expect(landmarkWorker.terminate).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
});

it("consumes the reference button request once on the next available frame", () => {
  pipeline.tick();
  pipeline.setReference();
  time++;
  reply();
  pipeline.tick();
  expect(frame().setReference).toBe(true);
  reply();
  time++;
  pipeline.tick();
  expect(frame().setReference).toBe(false);
});
it("drops a pending result after reset, releases immediately and waits for its completion before sending more pixels", () => {
  pipeline.tick();
  pipeline.reset();
  time++;
  pipeline.tick();
  expect(options.onUnavailable).toHaveBeenCalledTimes(1);
  expect(
    worker.postMessage.mock.calls.filter(([m]) => m.type === "frame"),
  ).toHaveLength(1);
  reply({ pressedKeys: [0] });
  expect(options.onFrame).not.toHaveBeenCalled();
  pipeline.tick();
  expect(frame().epoch).toBe(1);
  expect(frame().setReference).toBe(false);
});
it("rejects old camera pixels and resets before processing the new source", () => {
  pipeline.tick();
  camera = { ...camera!, deviceId: "replacement" };
  reply({ pressedKeys: [0] });
  expect(options.onFrame).not.toHaveBeenCalled();
  time++;
  pipeline.tick();
  expect(options.onUnavailable).toHaveBeenCalled();
  expect(worker.postMessage.mock.calls.some(([m]) => m.type === "reset")).toBe(
    true,
  );
  expect(frame().epoch).toBe(1);
});
it("keeps the session identity and observation time from submission, not delivery", () => {
  pipeline.tick();
  sessionId = "replacement";
  now += 50;
  reply();
  expect(options.onFrame).toHaveBeenCalledWith(
    expect.objectContaining({ sessionId: "first", timestampMs: 100 }),
  );
});
it("releases immediately on missing camera and discards a pending old result", () => {
  pipeline.tick();
  camera = null;
  pipeline.tick();
  reply({ pressedKeys: [0] });
  expect(options.onUnavailable).toHaveBeenCalledTimes(1);
  expect(options.onFrame).not.toHaveBeenCalled();
});
it.each([
  "timeout",
  "late-result",
  "error",
  "messageerror",
  "invalid-keys",
  "wrong-id",
])("fails closed on %s", (mode) => {
  pipeline.tick();
  if (mode === "timeout") {
    now += 500;
    pipeline.tick();
  }
  if (mode === "late-result") {
    now += 500;
    reply();
  }
  if (mode === "error") worker.onerror?.();
  if (mode === "messageerror") worker.onmessageerror?.();
  if (mode === "invalid-keys") reply({ pressedKeys: [1, 1] });
  if (mode === "wrong-id")
    worker.onmessage?.({ data: { type: "frame", id: 99, epoch: 0 } });
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(options.onUnavailable).toHaveBeenCalledTimes(1);
  expect(options.onFrame).not.toHaveBeenCalled();
  expect(options.onStatus).toHaveBeenLastCalledWith(expect.any(String), true);
  pipeline.tick();
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
});
it("terminates on disposal and ignores delayed results", () => {
  pipeline.tick();
  pipeline.dispose();
  reply({ pressedKeys: [0] });
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(options.onFrame).not.toHaveBeenCalled();
});
it("rejects unsupported paper/layout combinations before starting a worker", () => {
  pipeline.dispose();
  const create = vi.fn();
  pipeline = new VisionCameraPipeline(
    { ...options, layout: { ...options.layout, paperOctaves: 2 } },
    () => now,
    create,
  );
  pipeline.start();
  expect(create).not.toHaveBeenCalled();
  expect(options.onStatus).toHaveBeenLastCalledWith(
    expect.stringContaining("matching paper"),
    true,
  );
});
