import { expect, it } from "vitest";
import type { Homography } from "../../frontend/src/cv/homography";
import { MARKER_HEIGHT_MM } from "../../frontend/src/cv/keyboardGeometry";
import { DEFAULT_LAYOUT, keyboardWidthMm, MARKER_INSET_MM } from "../../frontend/src/cv/keyboardLayout";
import { VisionFingerSpeed } from "../../frontend/src/cv/visionFingerSpeed";
import { strikeVelocity } from "../../frontend/src/cv/strikeApproach";

const span = keyboardWidthMm(1) - 2 * MARKER_INSET_MM;
const pixelsPerMm = 4.2;
const frameToSheet: Homography = [1 / (span * pixelsPerMm), 0, 0, 0, 1 / (MARKER_HEIGHT_MM * pixelsPerMm), 0, 0, 0, 1];
const tip = (x: number, y: number, pressed = false) =>
  ({ point: { x: x * pixelsPerMm, y: y * pixelsPerMm }, pressed });
const empty = new Map();

it("gives a faster fingertip a stronger onset even when fingertip order changes", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const slow = tip(30, 145, true);
  const fast = tip(55, 145, true);
  tracker.observe(0, 1, "session", frameToSheet, [tip(30, 144.8), tip(55, 136)], empty);
  const result = tracker.observe(40, 1, "session", frameToSheet, [fast, slow],
    new Map([[2, [slow.point]], [4, [fast.point]]]));
  expect(result.get(2)).toBeCloseTo(0.2);
  expect(result.get(4)).toBeCloseTo(0.91625);
});

it.each([
  { label: "steady motion", times: [0, 30, 75, 120], positions: [133, 136, 140.5, 145], speed: 100 },
  { label: "a single fast interval", times: [0, 40, 80, 120], positions: [126, 130, 141, 145], speed: 19 * 1000 / 120 },
  { label: "a slow contact frame", times: [0, 40, 80, 120], positions: [136, 140, 144, 145], speed: 75 },
  { label: "a brief, fast tap after a high hold", times: [0, 40, 80, 120], positions: [133, 133, 133, 145], speed: 300 },
])("bounds the estimate with $label and a flickering contact flag", ({ times, positions, speed }) => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  for (let i = 0; i < 3; i++) {
    tracker.observe(times[i], 1, "session", frameToSheet, [tip(30, positions[i], i === 2)], empty);
  }
  const pressed = tip(30, positions[3], true);
  const presses = new Map([[2, [pressed.point]]]);
  const expectedVelocity = strikeVelocity(speed * pixelsPerMm);
  expect(tracker.observe(times[3], 1, "session", frameToSheet, [pressed], presses).get(2))
    .toBeCloseTo(expectedVelocity);
  expect(tracker.observe(160, 1, "session", frameToSheet, [pressed], presses).size).toBe(0);
});

it("uses elapsed time when only two motion segments are available", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  tracker.observe(0, 1, "session", frameToSheet, [tip(30, 137)], empty);
  tracker.observe(20, 1, "session", frameToSheet, [tip(30, 141)], empty);
  const pressed = tip(30, 145, true);
  const presses = new Map([[2, [pressed.point]]]);
  expect(tracker.observe(80, 1, "session", frameToSheet, [pressed], presses).get(2))
    .toBeCloseTo(0.57);
});

it.each([
  { times: [0, 33, 66, 99, 132, 165, 198, 231, 264, 297] },
  { times: [0, 17, 36, 54, 73, 90, 113, 137, 150, 170, 200, 231, 249, 268, 285, 297] },
])("averages the same approach with long, unevenly spaced histories ($times)", ({ times }) => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const contactTime = times.at(-1)!;
  const end = tip(30, 145, true);
  for (const at of times.slice(0, -1)) {
    tracker.observe(at, 1, "session", frameToSheet, [tip(30, 145 - (contactTime - at) / 10)], empty);
  }
  expect(tracker.observe(contactTime, 1, "session", frameToSheet, [end],
    new Map([[2, [end.point]]])).get(2)).toBeCloseTo(0.57);
});

it("does not count a camera shift as movement in camera pixels", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const still = tip(30, 145);
  tracker.observe(0, 1, "session", frameToSheet, [still], empty);
  const shifted: Homography = [...frameToSheet];
  shifted[2] = -24 * shifted[0];
  const contact = { point: { x: still.point.x + 24, y: still.point.y } };
  expect(tracker.observe(40, 1, "session", shifted, [contact],
    new Map([[0, [contact.point]]])).get(0)).toBeCloseTo(0.2);
});

it("includes only the final 250 ms of projected motion", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const end = tip(30, 145, true);
  for (let at = 0; at < 400; at += 25) {
    const distance = Math.min(at, 150) * 0.2 + Math.max(0, at - 150) * 0.1;
    tracker.observe(at, 1, "session", frameToSheet, [tip(30, 90 + distance)], empty);
  }
  expect(tracker.observe(400, 1, "session", frameToSheet, [end],
    new Map([[2, [end.point]]])).get(2)).toBeCloseTo(0.57, 8);
});

it.each([
  { travel: 1, velocity: 0.2 },
  { travel: 5, velocity: 0.4 },
  { travel: 10.5, velocity: 0.57 },
  { travel: 20, velocity: 0.88 },
  { travel: 32, velocity: 1 },
])("maps $travel pixels per 25 ms to $velocity through two stationary frames", ({ travel, velocity }) => {
  const speed = travel * 40 / pixelsPerMm;
  const end = tip(30, 145, true);
  for (const contactTime of [80, 120, 160]) {
    const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
    for (let at = 0; at < contactTime; at += 40) {
      tracker.observe(at, 1, "session", frameToSheet, [tip(30, 145 - speed * Math.max(0, 80 - at) / 1000)], empty);
    }
    expect(tracker.observe(contactTime, 1, "session", frameToSheet, [end],
      new Map([[2, [end.point]]])).get(2)).toBeCloseTo(velocity, 8);
  }
});

it("does not amplify a short tracking interval into a full-strength strike", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const end = tip(30, 145, true);
  tracker.observe(0, 1, "session", frameToSheet, [tip(30, 145 - 9 / pixelsPerMm)], empty);
  const velocities = tracker.observe(8, 1, "session", frameToSheet, [end], new Map([[0, [end.point]]]));
  expect(velocities.get(0)).toBeCloseTo(0.4 + (9 - 5) / (10.5 - 5) * (0.57 - 0.4), 8);
});

it.each([
  { label: "changed reference", time: 40, revision: 2, sessionId: "session" },
  { label: "changed session", time: 40, revision: 1, sessionId: "replacement" },
  { label: "late frame", time: 101, revision: 1, sessionId: "session" },
  { label: "duplicate time", time: 0, revision: 1, sessionId: "session" },
])("supplies no estimate after $label", ({ time, revision, sessionId }) => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  tracker.observe(0, 1, "session", frameToSheet, [tip(30, 140)], empty);
  const pressed = tip(30, 145, true);
  expect(tracker.observe(time, revision, sessionId, frameToSheet, [pressed],
    new Map([[2, [pressed.point]]])).size).toBe(0);
});

it("supplies no estimate for ambiguous matches, tracking jumps, or stale anchors", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  const pressed = tip(30, 145, true);
  const presses = new Map([[2, [pressed.point]]]);
  tracker.observe(0, 1, "session", frameToSheet, [tip(29, 142), tip(31, 142)], empty);
  expect(tracker.observe(33, 1, "session", frameToSheet, [pressed], presses).size).toBe(0);
  tracker.observe(66, 1, "session", frameToSheet, [tip(30, 100)], empty);
  expect(tracker.observe(99, 1, "session", frameToSheet, [pressed], presses).size).toBe(0);
  tracker.observe(132, 1, "session", frameToSheet, [tip(30, 141)], empty);
  expect(tracker.observe(165, 1, "session", frameToSheet, [tip(30, 144, true)], presses).size).toBe(0);
  tracker.reset();
  expect(tracker.observe(198, 1, "session", frameToSheet, [pressed], presses).size).toBe(0);
});
