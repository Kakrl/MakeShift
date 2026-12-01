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
  expect(result.get(4)).toBeCloseTo(0.95);
});

it("uses a recent approach segment when the fingertip slows at contact", () => {
  const tracker = new VisionFingerSpeed(DEFAULT_LAYOUT);
  tracker.observe(0, 1, "session", identity, [tip(30, 136)], empty);
  tracker.observe(40, 1, "session", identity, [tip(30, 144)], empty);
  const pressed = tip(30, 145, true);
  const presses = new Map([[2, [pressed.point]]]);
  expect(tracker.observe(80, 1, "session", identity, [pressed], presses).get(2))
    .toBeGreaterThan(0.85);
  expect(tracker.observe(120, 1, "session", identity, [pressed], presses).size).toBe(0);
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
