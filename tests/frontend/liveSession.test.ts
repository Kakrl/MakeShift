import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  LiveSession,
  RECOVERY_COPY,
  TRACKING_TIMEOUT_MS,
} from "../../frontend/src/events/liveSession";
import type { BrowserAudio } from "../../frontend/src/app/audio/audioEngine";
import { DEFAULT_LAYOUT } from "../../frontend/src/cv/keyboardLayout";
import { createChromaticKeyProducer } from "../../frontend/src/events/chromaticKeyProducer";

const LONG_SCAN_GAP_MS = 20_000;
const camera = () => ({ deviceId: "camera", width: 1000, height: 1000, facingMode: "" });
const corners = () => [
  { x: 100, y: 100 },
  { x: 900, y: 100 },
  { x: 900, y: 900 },
  { x: 100, y: 900 },
];
const collinear = () => corners().map(p => ({ ...p, y: 100 }));
let now: number;
let gate: LiveSession;
let invalidate: () => void;
let detach: () => void;
let audio: {
  status: string;
  initialize: ReturnType<typeof vi.fn>;
  resumeAfterBackground: ReturnType<typeof vi.fn>;
  noteOn: ReturnType<typeof vi.fn>;
  noteOff: ReturnType<typeof vi.fn>;
  pauseInput: ReturnType<typeof vi.fn>;
  resumeInput: ReturnType<typeof vi.fn>;
  releaseAll: ReturnType<typeof vi.fn>;
  subscribeInvalidation: (fn: () => void) => () => void;
};
beforeEach(() => {
  vi.useFakeTimers();
  now = 1000;
  audio = {
    status: "idle",
    initialize: vi.fn(async () => {
      audio.status = "ready";
    }),
    resumeAfterBackground: vi.fn(async () => true),
    noteOn: vi.fn(() => ({ session: 1, press: 1 })),
    noteOff: vi.fn(() => true),
    pauseInput: vi.fn(),
    resumeInput: vi.fn(),
    releaseAll: vi.fn(() => invalidate()),
    subscribeInvalidation: (fn) => {
      invalidate = fn;
      return () => {};
    },
  };
  gate = new LiveSession(audio as unknown as BrowserAudio, () => now);
  detach = gate.attach();
});
afterEach(() => {
  detach();
  vi.useRealTimers();
});
function observe() {
  gate.observeSheet(camera(), corners());
  gate.observeTracking();
}
async function play() {
  observe();
  expect(await gate.prepare()).toBe(true);
  return gate.play()!;
}
function note(id: string, sequence = 1) {
  return {
    version: 1,
    sessionId: id,
    type: "note-on",
    sequence,
    timestampMs: now,
    pressId: sequence,
    pitch: 60,
    velocity: 0.8,
  };
}

it("orders background, camera/layout/markers, tracking and audio reasons", async () => {
  expect(gate.status).toMatchObject({ reason: "markers-unavailable", action: "wait", canStart: false });
  gate.observeSheet(null, corners());
  expect(gate.status).toMatchObject({ reason: "camera-unavailable", action: "wait" });
  gate.observeSheet(null, null);
  expect(gate.status.reason).toBe("camera-unavailable");
  gate.setLayout({ ...DEFAULT_LAYOUT, octaves: 2, whiteKeys: 15, paperOctaves: 1 });
  expect(gate.observeSheet(camera(), corners())).toBe(false);
  expect(gate.status).toMatchObject({ reason: "layout-changed", action: "wait", canStart: false });
  gate.setHidden(true);
  expect(gate.status.reason).toBe("backgrounded");
  gate.setHidden(false);
  gate.setLayout(DEFAULT_LAYOUT);
  gate.observeSheet(camera(), null);
  expect(gate.status).toMatchObject({ reason: "markers-unavailable", action: "wait" });
  gate.observeSheet(camera(), collinear());
  expect(gate.status.reason).toBe("markers-unavailable");
  gate.observeSheet(camera(), corners());
  expect(gate.status).toMatchObject({ reason: "tracking-paused", action: "wait" });
  gate.observeTracking();
  expect(gate.status).toMatchObject({ reason: "audio-required", action: "enable-audio" });
  await gate.prepare();
  gate.play();
  invalidate();
  expect(gate.status).toMatchObject({ reason: "audio-interrupted", action: "enable-audio" });
  gate.trackingFailed();
  expect(gate.status).toMatchObject({ reason: "tracking-failed", action: "reload" });
  gate.observeTracking();
  expect(gate.status.reason).toBe("audio-interrupted");
});

it("never sends players to a calibration step", () => {
  for (const message of Object.values(RECOVERY_COPY))
    expect(message).not.toMatch(/calibrat/i);
});

it("releases held input when markers are lost and does not replay it after a fresh scan", async () => {
  const id = await play();
  gate.noteOn(id, 1, 60, 0.8);
  expect(gate.observeSheet(camera(), null)).toBe(false);
  expect(gate.status).toMatchObject({ reason: "markers-unavailable", action: "wait", canStart: false });
  // The camera pill prompts the scan, so the status line stays empty.
  expect(gate.status.message).toBe("");
  expect(gate.sessionId).toBeNull();
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
  expect(gate.observeSheet(camera(), corners())).toBe(true);
  expect(gate.status).toMatchObject({ reason: "audio-required", action: "enable-audio", canStart: true });
  expect(gate.noteOn(id, 2, 62, 0.8)).toBe("stale");
  expect(audio.noteOn).toHaveBeenCalledTimes(1);
  now += TRACKING_TIMEOUT_MS;
  vi.advanceTimersByTime(TRACKING_TIMEOUT_MS);
  expect(gate.status).toMatchObject({ reason: "tracking-paused", action: "wait" });
  gate.observeTracking();
  expect(gate.status).toMatchObject({ reason: "audio-required", action: "enable-audio" });
  expect(gate.sessionId).toBeNull();
});

it("keeps an initial missing scan and idle timeouts stopped, then refreshes readiness", () => {
  const states: string[] = [];
  gate.subscribe(() => states.push(gate.status.state));
  gate.observeSheet(camera(), null);
  expect(gate.status.state).toBe("stopped");
  observe();
  expect(gate.status).toMatchObject({ state: "stopped", canStart: true });
  expect(gate.status.message).toContain("Tracking ready");
  gate.stop();
  now += TRACKING_TIMEOUT_MS;
  vi.advanceTimersByTime(TRACKING_TIMEOUT_MS);
  expect(gate.status.reason).toBe("tracking-paused");
  expect(gate.status.canStart).toBe(false);
  gate.observeSheet(null, null);
  expect(states.every(state => state === "stopped")).toBe(true);
  expect(audio.releaseAll).not.toHaveBeenCalled();
  observe();
  expect(gate.status.message).toContain("Tracking ready");
});

it("refreshes interrupted recovery guidance without resuming or repeating interruption", async () => {
  const id = await play();
  gate.noteOn(id, 1, 60, 0.8);
  gate.trackingFailed();
  expect(gate.status.reason).toBe("tracking-failed");
  gate.observeSheet(null, null);
  expect(gate.status.reason).toBe("camera-unavailable");
  observe();
  expect(gate.status).toMatchObject({ state: "interrupted", canStart: true });
  expect(gate.status.message).toContain("Tracking ready");
  expect(gate.sessionId).toBeNull();
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
});

it.each([
  ["no camera", null, corners()],
  ["no corners", camera(), null],
  ["collinear corners", camera(), collinear()],
  ["three corners", camera(), corners().slice(0, 3)],
  ["out-of-frame corners", camera(), corners().map(p => ({ ...p, x: p.x + 200 }))],
])("rejects a scan with %s", async (_, scanCamera, scanCorners) => {
  expect(gate.observeSheet(scanCamera, scanCorners)).toBe(false);
  gate.observeTracking();
  expect(gate.status.canStart).toBe(false);
  expect(await gate.prepare()).toBe(false);
  expect(gate.play()).toBeNull();
  expect(audio.initialize).not.toHaveBeenCalled();
});
it("requires successful tracking after a valid scan", async () => {
  gate = new LiveSession(audio as unknown as BrowserAudio, () => now);
  expect(gate.observeSheet(camera(), corners())).toBe(true);
  expect(gate.status).toMatchObject({ reason: "tracking-paused", canStart: false });
  expect(await gate.prepare()).toBe(false);
  gate.stop();
});

it.each([
  { octaves: 2, startingMidi: 48, whiteKeys: 15 },
  { octaves: 1, startingMidi: 48, whiteKeys: 8, paperOctaves: 2 },
  { octaves: 2, startingMidi: 48, whiteKeys: 15, paperOctaves: 1, paperFitOverride: true },
])("releases held notes and needs a fresh scan after a geometry change to %j", async (layout) => {
  const id = await play();
  const oldProducer = createChromaticKeyProducer(gate);
  oldProducer([0], now, id);
  gate.setLayout(layout);
  expect(gate.status).toMatchObject({ state: "interrupted", reason: "layout-changed", canStart: false });
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
  gate.observeTracking();
  expect(gate.status.reason).toBe("layout-changed");
  expect(await gate.prepare()).toBe(false);
  expect(gate.observeSheet(camera(), corners())).toBe(true);
  expect(await gate.prepare()).toBe(true);
  const next = gate.play()!;
  oldProducer([1], now, id);
  expect(audio.noteOn).toHaveBeenCalledTimes(1);
  const producer = createChromaticKeyProducer(gate);
  producer([layout.octaves * 12], now, next);
  expect(audio.noteOn).toHaveBeenLastCalledWith(layout.startingMidi + layout.octaves * 12, 0.45);
});

it("retunes live without losing the sheet scan, rejects old frames and waits for held keys to release", async () => {
  const id = await play();
  const producer = createChromaticKeyProducer(gate);
  producer([0], now, id);
  const oldFrame = now++;
  gate.setLayout({ ...DEFAULT_LAYOUT, startingMidi: 60 });
  expect(audio.pauseInput).toHaveBeenCalledTimes(1);
  expect(audio.releaseAll).not.toHaveBeenCalled();
  expect(gate.sessionId).toBe(id);
  expect(gate.status).toMatchObject({ state: "playing", canStart: true });
  observe();
  producer([], oldFrame, id);
  producer([0], now, id);
  expect(audio.noteOn).toHaveBeenCalledTimes(1);
  producer([], ++now, id);
  expect(audio.noteOff).not.toHaveBeenCalled();
  producer([0, 1], ++now, id);
  expect(audio.noteOn.mock.calls).toEqual([[48, 0.45], [60, 0.45], [61, 0.45]]);
  expect(audio.initialize).toHaveBeenCalledTimes(1);
});

it("cancels pending audio startup when the layout changes", async () => {
  let complete!: () => void;
  audio.initialize.mockImplementation(() => new Promise<void>(resolve => { complete = resolve; }));
  observe();
  const pending = gate.prepare();
  gate.setLayout({ octaves: 3, startingMidi: 48, whiteKeys: 22 });
  audio.status = "ready";
  complete();
  expect(await pending).toBe(false);
  expect(gate.play()).toBeNull();
  expect(gate.status.canStart).toBe(false);
});
it("transitions stopped -> starting -> ready -> playing -> stopped with fresh identities", async () => {
  observe();
  const states: string[] = [];
  gate.subscribe(() => states.push(gate.status.state));
  expect(gate.play()).toBeNull();
  expect(await gate.prepare()).toBe(true);
  const old = gate.play()!;
  expect(gate.receive(note(old))).toBe("accepted");
  gate.stop();
  gate.stop();
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
  expect(gate.receive(note(old, 2))).toBe("stale");
  expect(states).toEqual(["starting", "ready", "playing", "stopped"]);
  expect(await gate.prepare()).toBe(true);
  const next = gate.play()!;
  expect(next).not.toBe(old);
  expect(gate.receive(note(old, 2))).toBe("stale");
  expect(gate.receive(note(next))).toBe("accepted");
});
it.each(["stop", "lost camera", "lost markers", "tracking", "hidden"])(
  "cancels pending startup on %s",
  async (reason) => {
    observe();
    let resolve!: () => void;
    audio.initialize.mockImplementation(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        }),
    );
    const pending = gate.prepare();
    expect(await gate.prepare()).toBe(false);
    if (reason === "stop") gate.stop();
    if (reason === "lost camera") gate.observeSheet(null, null);
    if (reason === "lost markers") gate.observeSheet(camera(), null);
    if (reason === "tracking") gate.trackingFailed();
    if (reason === "hidden") gate.setHidden(true);
    audio.status = "ready";
    resolve();
    expect(await pending).toBe(false);
    expect(gate.play()).toBeNull();
    expect(gate.sessionId).toBeNull();
  },
);
it.each(["lost markers", "tracking", "audio", "timeout"])(
  "releases held notes on %s and never auto resumes",
  async (reason) => {
    const id = await play();
    gate.receive(note(id));
    if (reason === "lost markers") gate.observeSheet(camera(), null);
    if (reason === "tracking") gate.trackingFailed();
    if (reason === "audio") {
      audio.status = "suspended";
      invalidate();
    }
    if (reason === "timeout") {
      now += TRACKING_TIMEOUT_MS;
      vi.advanceTimersByTime(TRACKING_TIMEOUT_MS);
    }
    expect(gate.status.state).toBe("interrupted");
    expect(audio.releaseAll).toHaveBeenCalledTimes(1);
    gate.setHidden(false);
    observe();
    expect(gate.receive(note(id, 2))).toBe("stale");
    expect(gate.play()).toBeNull();
    expect(await gate.prepare()).toBe(true);
    expect(gate.play()).not.toBe(id);
  },
);
it("recovers live playing with a new session after fresh foreground observations", async () => {
  const old = await play();
  expect(gate.receive(note(old))).toBe("accepted");
  gate.setHidden(true);
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
  observe();
  gate.setHidden(false);
  gate.observeTracking();
  expect(audio.resumeAfterBackground).not.toHaveBeenCalled();
  observe();
  await vi.advanceTimersByTimeAsync(0);
  const current = gate.sessionId!;
  expect(current).toBeTruthy();
  expect(current).not.toBe(old);
  expect(gate.receive(note(old, 2))).toBe("stale");
  expect(audio.noteOn).toHaveBeenCalledTimes(1);
  expect(gate.receive(note(current))).toBe("accepted");
});

it("offers gesture retry after automatic resume fails", async () => {
  await play();
  audio.resumeAfterBackground.mockResolvedValueOnce(false);
  gate.setHidden(true);
  gate.setHidden(false);
  observe();
  await vi.advanceTimersByTimeAsync(0);
  expect(gate.status).toMatchObject({ reason: "audio-interrupted", action: "enable-audio" });
  observe();
  expect(audio.resumeAfterBackground).toHaveBeenCalledTimes(1);
  expect(await gate.prepare()).toBe(true);
  expect(gate.play()).toBeTruthy();
});

it.each(["stop", "background", "tracking failure"] as const)(
  "ignores late foreground audio readiness after %s",
  async (cancel) => {
    await play();
    let resolve!: (ready: boolean) => void;
    audio.resumeAfterBackground.mockImplementationOnce(() => new Promise<boolean>(done => { resolve = done; }));
    gate.setHidden(true);
    gate.setHidden(false);
    observe();
    if (cancel === "stop") gate.stop();
    if (cancel === "background") gate.setHidden(true);
    if (cancel === "tracking failure") gate.trackingFailed();
    resolve(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(gate.sessionId).toBeNull();
  },
);
it("checks freshness on dispatch even when the watchdog is delayed", async () => {
  const id = await play();
  now += TRACKING_TIMEOUT_MS;
  expect(gate.receive(note(id))).toBe("interrupted");
  expect(audio.noteOn).not.toHaveBeenCalled();
});
it("fails closed on audio rejection and malformed current-session events", async () => {
  let id = await play();
  audio.noteOn.mockReturnValueOnce(null);
  expect(gate.receive(note(id))).toBe("interrupted");
  expect(gate.status.state).toBe("interrupted");
  id = await play();
  expect(gate.receive({ ...note(id), velocity: 10 })).toBe("invalid");
  expect(gate.status.state).toBe("interrupted");
});
it("offers retry after startup failure", async () => {
  observe();
  audio.initialize.mockRejectedValueOnce(new Error("denied"));
  expect(await gate.prepare()).toBe(false);
  expect(gate.status.state).toBe("error");
  expect(gate.status.message).toContain("retry");
  expect(await gate.prepare()).toBe(true);
  expect(gate.play()).not.toBeNull();
});
it("teardown cancels timers, retires notes and ignores late input", async () => {
  const id = await play();
  gate.receive(note(id));
  detach();
  expect(gate.receive(note(id, 2))).toBe("stale");
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
});

it("fresh observations cannot conceal an expired interval when the timer was delayed", async () => {
  const id = await play();
  gate.receive(note(id));
  now += TRACKING_TIMEOUT_MS;
  observe();
  expect(gate.status.state).toBe("interrupted");
  expect(gate.status.canStart).toBe(true);
  expect(gate.sessionId).toBeNull();
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
});
it("a fresh sheet scan cannot keep an unresponsive hand detector alive", async () => {
  const id = await play();
  gate.receive(note(id));
  for (let i = 0; i < 4; i++) {
    now += 100;
    gate.observeSheet(camera(), corners());
    vi.advanceTimersByTime(100);
  }
  now += 100;
  vi.advanceTimersByTime(100);
  expect(gate.status.state).toBe("interrupted");
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
});


it("named note methods pair presses and reject obsolete identities after restart", async () => {
  const old = await play();
  expect(gate.noteOn(old, 1, 60, 0.8)).toBe("accepted");
  expect(gate.noteOff(old, 1, 60)).toBe("accepted");
  expect(audio.noteOn).toHaveBeenCalledWith(60, 0.8);
  expect(audio.noteOff).toHaveBeenCalledWith({ session: 1, press: 1 });
  gate.stop();
  const next = await play();
  expect(gate.noteOn(old, 2, 64, 0.8)).toBe("stale");
  expect(gate.noteOff(old, 1, 60)).toBe("stale");
  expect(gate.noteOn(next, 1, 64, 0.8)).toBe("accepted");
  expect(gate.noteOff(next, 1, 64)).toBe("accepted");
});

it("named note methods retain readiness and malformed-input checks", async () => {
  let id = await play();
  expect(gate.noteOn(id, 1, 60, 10)).toBe("invalid");
  expect(audio.noteOn).not.toHaveBeenCalled();
  id = await play();
  expect(gate.noteOn(id, 1, 60, 0.8)).toBe("accepted");
  now += TRACKING_TIMEOUT_MS;
  expect(gate.noteOff(id, 1, 60)).toBe("interrupted");
  expect(audio.releaseAll).toHaveBeenCalled();
});

it("stays ready through one missed marker scan when the next ten-second scan succeeds", async () => {
  await play();
  for (
    let elapsed = 100;
    elapsed <= LONG_SCAN_GAP_MS;
    elapsed += 100
  ) {
    now += 100;
    vi.advanceTimersByTime(100);
    gate.observeTracking();
  }
  expect(gate.status.state).toBe("playing");
  expect(gate.observeSheet(camera(), corners())).toBe(true);
  expect(gate.status.state).toBe("playing");
});

it("keeps the sheet ready across unlimited missed marker scans while tracking stays fresh", async () => {
  const id = await play();
  gate.noteOn(id, 1, 60, 0.8);
  for (
    let elapsed = 100;
    elapsed <= LONG_SCAN_GAP_MS * 2.5;
    elapsed += 100
  ) {
    now += 100;
    vi.advanceTimersByTime(100);
    gate.observeTracking();
    expect(gate.status.state).toBe("playing");
  }
  expect(gate.status.canStart).toBe(true);
  expect(gate.noteOff(id, 1, 60)).toBe("accepted");
  expect(audio.releaseAll).not.toHaveBeenCalled();
});

it("accepts marker detector jitter beyond the old 500 ms slack with fresh hands", async () => {
  const id = await play();
  expect(gate.noteOn(id, 1, 60, 0.8)).toBe("accepted");
  for (let elapsed = 100; elapsed <= 11_000; elapsed += 100) {
    now += 100;
    vi.advanceTimersByTime(100);
    gate.observeTracking();
  }
  expect(gate.observeSheet(camera(), corners())).toBe(true);
  expect(gate.status.state).toBe("playing");
  expect(gate.sessionId).toBe(id);
  expect(audio.releaseAll).not.toHaveBeenCalled();
  expect(gate.observeSheet(camera(), null)).toBe(false);
  expect(gate.status.canStart).toBe(false);
  expect(audio.releaseAll).toHaveBeenCalledTimes(1);
});

it("a live marker scan alone readies the sheet and still requires tracking (#312)", async () => {
  gate.observeSheet(camera(), null);
  expect(gate.status).toMatchObject({ reason: "markers-unavailable", action: "wait" });
  gate.observeTracking();
  expect(gate.status.canStart).toBe(false);
  expect(gate.observeSheet(camera(), corners())).toBe(true);
  expect(gate.status.canStart).toBe(true);
  now += TRACKING_TIMEOUT_MS;
  expect(gate.status.canStart).toBe(false);
  gate.observeTracking();
  expect(await gate.prepare()).toBe(true);
  expect(gate.play()).not.toBeNull();
});
