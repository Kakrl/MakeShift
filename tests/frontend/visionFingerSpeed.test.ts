import { expect, it } from "vitest";
import type { Homography } from "../../frontend/src/cv/homography";
import { MARKER_HEIGHT_MM } from "../../frontend/src/cv/keyboardGeometry";
import { DEFAULT_LAYOUT, keyboardWidthMm, MARKER_INSET_MM } from "../../frontend/src/cv/keyboardLayout";
import { VisionFingerSpeed } from "../../frontend/src/cv/visionFingerSpeed";

const identity: Homography = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const span = keyboardWidthMm(1) - 2 * MARKER_INSET_MM;
const tip = (x: number, y: number, pressed = false) =>
  ({ point: { x: x / span, y: y / MARKER_HEIGHT_MM }, pressed });
const empty = new Map();

it("gives a faster fingertip a stronger onset even when fingertip order changes", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const slow = tip(30, 145, true);
  const fast = tip(55, 145, true);
  tracker.observe(0, 1, "session", identity, [tip(30, 144), tip(55, 136)], empty);
  const result = tracker.observe(40, 1, "session", identity, [fast, slow],
    new Map([[2, [slow.point]], [4, [fast.point]]]));
  expect(result.get(2)).toBeCloseTo(0.3);
  expect(result.get(4)).toBe(1);
});

it.each([
  { label: "steady motion", times: [0, 30, 75, 120], positions: [133, 136, 140.5, 145], speed: 100 },
  { label: "a single fast interval", times: [0, 40, 80, 120], positions: [126, 130, 141, 145], speed: 19 * 1000 / 120 },
  { label: "a slow contact frame", times: [0, 40, 80, 120], positions: [136, 140, 144, 145], speed: 75 },
  { label: "a brief, fast tap after a high hold", times: [0, 40, 80, 120], positions: [133, 133, 133, 145], speed: 220 },
])("bounds the estimate with $label and a flickering contact flag", ({ times, positions, speed }) => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  for (let i = 0; i < 3; i++) {
    tracker.observe(times[i], 1, "session", identity, [tip(30, positions[i], i === 2)], empty);
  }
  const pressed = tip(30, positions[3], true);
  const presses = new Map([[2, [pressed.point]]]);
  const expectedVelocity = speed <= 100
    ? 0.3 + (speed - 25) / 75 * 0.2
    : 0.5 + Math.min(1, (speed - 100) / 80) * 0.5;
  expect(tracker.observe(times[3], 1, "session", identity, [pressed], presses).get(2))
    .toBeCloseTo(expectedVelocity);
  expect(tracker.observe(160, 1, "session", identity, [pressed], presses).size).toBe(0);
});

it("uses elapsed time when only two motion segments are available", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  tracker.observe(0, 1, "session", identity, [tip(30, 137)], empty);
  tracker.observe(20, 1, "session", identity, [tip(30, 141)], empty);
  const pressed = tip(30, 145, true);
  const presses = new Map([[2, [pressed.point]]]);
  expect(tracker.observe(80, 1, "session", identity, [pressed], presses).get(2))
    .toBeCloseTo(0.5);
});

it.each([
  { times: [0, 33, 66, 99, 132, 165, 198, 231, 264, 297] },
  { times: [0, 17, 36, 54, 73, 90, 113, 137, 150, 170, 200, 231, 249, 268, 285, 297] },
])("averages the same approach with long, unevenly spaced histories ($times)", ({ times }) => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const contactTime = times.at(-1)!;
  const end = tip(30, 145, true);
  for (const at of times.slice(0, -1)) {
    tracker.observe(at, 1, "session", identity, [tip(30, 145 - (contactTime - at) / 10)], empty);
  }
  expect(tracker.observe(contactTime, 1, "session", identity, [end],
    new Map([[2, [end.point]]])).get(2)).toBeCloseTo(0.5);
});

it("includes the slower start of an 800 ms projected descent", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const end = tip(30, 145, true);
  for (let at = 0; at < 800; at += 40) {
    const distance = Math.min(at, 400) * 0.05 + Math.max(0, at - 400) * 0.15;
    tracker.observe(at, 1, "session", identity, [tip(30, 65 + distance)], empty);
  }
  expect(tracker.observe(800, 1, "session", identity, [end],
    new Map([[2, [end.point]]])).get(2)).toBeCloseTo(0.5, 8);
});

it.each([
  { speed: 100, velocity: 0.5 },
  { speed: 180, velocity: 1 },
])("keeps $speed mm/s at $velocity through two stationary frames before contact", ({ speed, velocity }) => {
  const end = tip(30, 145, true);
  for (const contactTime of [80, 120, 160]) {
    const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
    for (let at = 0; at < contactTime; at += 40) {
      tracker.observe(at, 1, "session", identity, [tip(30, 145 - speed * Math.max(0, 80 - at) / 1000)], empty);
    }
    expect(tracker.observe(contactTime, 1, "session", identity, [end],
      new Map([[2, [end.point]]])).get(2)).toBeCloseTo(velocity, 8);
  }
});

it.each([
  { label: "changed reference", time: 40, revision: 2, sessionId: "session" },
  { label: "changed session", time: 40, revision: 1, sessionId: "replacement" },
  { label: "late frame", time: 101, revision: 1, sessionId: "session" },
  { label: "duplicate time", time: 0, revision: 1, sessionId: "session" },
])("supplies no estimate after $label", ({ time, revision, sessionId }) => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  tracker.observe(0, 1, "session", identity, [tip(30, 140)], empty);
  const pressed = tip(30, 145, true);
  expect(tracker.observe(time, revision, sessionId, identity, [pressed],
    new Map([[2, [pressed.point]]])).size).toBe(0);
});

it("supplies no estimate for ambiguous matches, tracking jumps, or stale anchors", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const pressed = tip(30, 145, true);
  const presses = new Map([[2, [pressed.point]]]);
  tracker.observe(0, 1, "session", identity, [tip(29, 142), tip(31, 142)], empty);
  expect(tracker.observe(33, 1, "session", identity, [pressed], presses).size).toBe(0);
  tracker.observe(66, 1, "session", identity, [tip(30, 100)], empty);
  expect(tracker.observe(99, 1, "session", identity, [pressed], presses).size).toBe(0);
  tracker.observe(132, 1, "session", identity, [tip(30, 141)], empty);
  expect(tracker.observe(165, 1, "session", identity, [tip(30, 144, true)], presses).size).toBe(0);
  tracker.reset();
  expect(tracker.observe(198, 1, "session", identity, [pressed], presses).size).toBe(0);
});
