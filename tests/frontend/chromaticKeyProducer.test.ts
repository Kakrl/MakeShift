import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LiveSession } from "../../frontend/src/events/liveSession";
import type { CameraStrikeEstimate } from "../../frontend/src/events/noteEvents";
import { createChromaticKeyProducer } from "../../frontend/src/events/chromaticKeyProducer";
import { connectPianoConsumers } from "../../frontend/src/events/pianoConsumers";
import { createRecorder } from "../../frontend/src/app/midi/midiUtils";
import type { BrowserAudio } from "../../frontend/src/app/audio/audioEngine";
import { STRONG_STRIKE_VELOCITY } from "../../frontend/public/audio/strike-velocity.js";
import { strikeVelocity } from "../../frontend/src/cv/strikeApproach";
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
function landmarks(entries: readonly [number, number][], source: CameraStrikeEstimate["source"] = "MediaPipe") {
  return new Map(entries.map(([key, velocity]) => [key, { velocity, source }] as const));
}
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
  producer([1], now, old, landmarks([[1, 0.8]]));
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
  const velocities = landmarks([[0, 0.55], [1, 0.8]]);
  session.pauseInput();
  producer([0], now, id, velocities, observeStrike);
  session.resumeInput();
  producer([0, 1, 2], now, id, velocities, observeStrike);
  producer([0, 1, 2], now, id, velocities, observeStrike);
  expect(observeStrike.mock.calls).toEqual([
    [49, 0.8, "MediaPipe", false],
    [50, 0.42, "Default", false],
  ]);
  expect(audio.noteOn.mock.calls).toEqual([[49, 0.8], [50, 0.42]]);
});
it.each([
  { measured: 0.26, expected: 0.26 },
  { measured: undefined, expected: 0.42 },
])("keeps a rapid repeat run at its first velocity of $expected", ({ measured, expected }) => {
  const id = session.sessionId;
  const observeStrike = vi.fn();
  const release = () => {
    now += 30;
    observe();
    producer([], now, id);
  };

  producer([0], now, id, measured === undefined ? undefined : landmarks([[0, measured]], "MediaPipe predicted"), observeStrike);
  release();
  now += 80;
  producer([1], now, id, landmarks([[1, 0.9]]), observeStrike);
  release();
  now += 80;
  producer([0, 1], now, id, landmarks([[0, 0.75]]), observeStrike);
  release();
  now += 220;
  producer([0], now, id, landmarks([[0, 0.05]]), observeStrike);
  release();
  now += 221;
  observe();
  producer([0], now, id, landmarks([[0, 0.7]]), observeStrike);
  release();

  expect(audio.noteOn.mock.calls).toEqual([
    [48, expected], [49, 0.9], [48, expected], [49, 0.9], [48, expected], [48, 0.7],
  ]);
  expect(observeStrike.mock.calls).toEqual([
    [48, expected, measured === undefined ? "Default" : "MediaPipe predicted", false],
    [49, 0.9, "MediaPipe", false],
    [48, expected, measured === undefined ? "Default" : "MediaPipe predicted", true],
    [49, 0.9, "MediaPipe", true],
    [48, expected, measured === undefined ? "Default" : "MediaPipe predicted", true],
    [48, 0.7, "MediaPipe", false],
  ]);
  session.flushNotes();
  expect(recorder.stopRecording()!.notes.map(note => note.velocity)).toEqual([
    expected * 100, 90, expected * 100, 90, expected * 100, 70,
  ]);
});
it("clears repeat history on a new keyboard reference and clamps a low incoming estimate", () => {
  const id = session.sessionId;
  producer([0], now, id, landmarks([[0, 0.9]]));
  producer([], ++now, id);
  producer.clearRepeatHistory();
  producer([0], ++now, id, landmarks([[0, 0.05]]));
  expect(audio.noteOn).toHaveBeenLastCalledWith(48, 0.15);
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
it("forwards a full-strength camera A4 onset at the Audio check velocity", async () => {
  session.stop();
  const layout = { octaves: 1, whiteKeys: 8, startingMidi: 60 } as const;
  session.setLayout(layout);
  observe();
  await session.prepare();
  const id = session.play()!;
  producer([9], now, id, landmarks([[9, strikeVelocity(1280)]]));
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
