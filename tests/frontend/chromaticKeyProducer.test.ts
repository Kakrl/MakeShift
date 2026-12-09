import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LiveSession } from "../../frontend/src/events/liveSession";
import { createChromaticKeyProducer } from "../../frontend/src/events/chromaticKeyProducer";
import { connectPianoConsumers } from "../../frontend/src/events/pianoConsumers";
import { createRecorder } from "../../frontend/src/app/midi/midiUtils";
import type { BrowserAudio } from "../../frontend/src/app/audio/audioEngine";
import { STRONG_STRIKE_VELOCITY } from "../../frontend/public/audio/strike-velocity.js";
import { VisionFingerSpeed } from "../../frontend/src/cv/visionFingerSpeed";
import { MARKER_HEIGHT_MM } from "../../frontend/src/cv/keyboardGeometry";
import type { Homography } from "../../frontend/src/cv/homography";
let now: number;
let session: LiveSession;
let producer: ReturnType<typeof createChromaticKeyProducer>;
let audio: {
  noteOn: ReturnType<typeof vi.fn>;
  noteOff: ReturnType<typeof vi.fn>;
  releaseAll: ReturnType<typeof vi.fn>;
};
let recorder: ReturnType<typeof createRecorder>;
let pitches: ReadonlySet<number>;
let disconnect: () => void;
const camera = { deviceId: "test", width: 1000, height: 1000, facingMode: "" };
const corners = [
  { x: 100, y: 100 },
  { x: 900, y: 100 },
  { x: 900, y: 900 },
  { x: 100, y: 900 },
];
function observe() {
  session.observeSheet(camera, corners);
  session.observeTracking();
}
beforeEach(async () => {
  vi.useFakeTimers();
  now = 1000;
  let press = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  audio = {
    noteOn: vi.fn(() => ({ session: 1, press: ++press })),
    noteOff: vi.fn(() => true),
    releaseAll: vi.fn(),
  };
  session = new LiveSession(
    {
      ...audio,
      status: "ready",
      initialize: async () => {},
      pauseInput: vi.fn(),
      resumeInput: vi.fn(),
    } as unknown as BrowserAudio,
    () => now,
  );
  recorder = createRecorder();
  pitches = new Set();
  disconnect = connectPianoConsumers(session, recorder, (next) => {
    pitches = next;
  });
  observe();
  await session.prepare();
  session.play();
  recorder.startRecording(120);
  producer = createChromaticKeyProducer(session);
});
afterEach(() => {
  session.stop();
  disconnect();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it("sends a chromatic chord to audio immediately, then MIDI and feedback, holds without retrigger, and releases missing keys", () => {
  const id = session.sessionId;
  producer([0, 1, 4, 12], now, id);
  expect(audio.noteOn.mock.calls).toEqual([
    [48, 0.42],
    [49, 0.42],
    [52, 0.42],
    [60, 0.42],
  ]);
  expect(pitches.size).toBe(0);
  session.flushNotes();
  expect([...pitches]).toEqual([48, 49, 52, 60]);
  now += 50;
  producer([0, 1, 4, 12], now, id);
  expect(audio.noteOn).toHaveBeenCalledTimes(4);
  producer([1], now, id);
  expect(audio.noteOff).toHaveBeenCalledTimes(3);
  now += 25;
  producer([], now, id);
  session.flushNotes();
  expect(audio.noteOff).toHaveBeenCalledTimes(4);
  expect(pitches.size).toBe(0);
  expect(
    recorder
      .stopRecording()!
      .notes.map((n) => [n.pitch, n.velocity, n.durationMs]),
  ).toEqual([
    ["C3", 42, 50],
    ["E3", 42, 50],
    ["C4", 42, 50],
    ["C#3", 42, 75],
  ]);
});
it("rejects old-session and pre-play frames and creates fresh identities after restart", async () => {
  const old = session.sessionId;
  producer([0], now, old);
  session.stop();
  now += 10;
  observe();
  await session.prepare();
  const current = session.play();
  const calls = audio.noteOn.mock.calls.length;
  producer([1], now, old);
  producer([1], now, null);
  expect(audio.noteOn).toHaveBeenCalledTimes(calls);
  producer([1], now, current);
  expect(audio.noteOn).toHaveBeenLastCalledWith(49, 0.42);
});
it("reports only accepted new strikes, with their dispatched velocities and measurement availability", () => {
  const id = session.sessionId;
  const observeStrike = vi.fn();
  const velocities = new Map([[0, 0.55], [1, 0.8]]);
  session.pauseInput();
  producer([0], now, id, velocities, observeStrike);
  session.resumeInput();
  producer([0, 1, 2], now, id, velocities, observeStrike);
  producer([0, 1, 2], now, id, velocities, observeStrike);
  expect(observeStrike.mock.calls).toEqual([
    [1, 49, 0.8, true],
    [2, 50, 0.42, false],
  ]);
  expect(audio.noteOn.mock.calls).toEqual([[49, 0.8], [50, 0.42]]);
});
it("preserves count-in suppression until release and a fresh press", () => {
  const id = session.sessionId;
  session.pauseInput();
  producer([0], now, id);
  session.resumeInput();
  producer([0], now, id);
  expect(audio.noteOn).not.toHaveBeenCalled();
  now++;
  producer([], now, id);
  producer([0], now, id);
  expect(audio.noteOn).toHaveBeenCalledTimes(1);
});
it("forwards a strong Vision A4 onset at the Audio check velocity", async () => {
  session.stop();
  const layout = { octaves: 1, whiteKeys: 8, startingMidi: 60 } as const;
  session.setLayout(layout);
  observe();
  await session.prepare();
  const id = session.play()!;
  const tracker = new VisionFingerSpeed(layout);
  const frameToSheet: Homography = [1 / 800, 0, 0, 0, 1 / 800, 0, 0, 0, 1];
  const contactY = 145 * 800 / MARKER_HEIGHT_MM;
  const approach = { point: { x: 560, y: contactY - 52 }, pressed: false };
  const contact = { point: { x: 560, y: contactY }, pressed: true };
  tracker.observe(now, 1, id, frameToSheet, [approach], new Map());
  now += 40;
  const velocities = tracker.observe(now, 1, id, frameToSheet, [contact],
    new Map([[9, [contact.point]]]));
  producer([9], now, id, velocities);
  expect(audio.noteOn).toHaveBeenLastCalledWith(69, STRONG_STRIKE_VELOCITY);
});
it.each([2, 3])(
  "uses the configured starting pitch and final C for %i octaves",
  async (octaves) => {
    session.stop();
    session.setLayout({
      octaves,
      whiteKeys: octaves * 7 + 1,
      startingMidi: 60,
    });
    observe();
    await session.prepare();
    const id = session.play();
    producer([1, octaves * 12], now, id);
    expect(audio.noteOn.mock.calls).toEqual([
      [61, 0.42],
      [60 + octaves * 12, 0.42],
    ]);
  },
);
it("invalid key snapshots retire the session and release held notes", () => {
  const id = session.sessionId;
  producer([0], now, id);
  producer([13], now, id);
  expect(session.sessionId).toBeNull();
  expect(audio.releaseAll).toHaveBeenCalled();
});
