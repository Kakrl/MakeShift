import { expect, it } from "vitest";
import {
  LandmarkStrikeVelocity,
  type LandmarkHand,
} from "../../frontend/src/cv/landmarkStrikeVelocity";

const width = 1000;
const height = 500;
const noPresses = new Map();

function hand(z = 0, side = "Left", shift = 0): LandmarkHand {
  const points = Array.from({ length: 21 }, () => ({ x: 0.4 + shift, y: 0.65, z: 0 }));
  points[9] = { x: 0.4 + shift, y: 0.41, z: 0 };
  for (const [finger, index] of [4, 8, 12, 16, 20].entries()) {
    points[index] = { x: 0.28 + finger * 0.06 + shift, y: 0.36, z: index === 8 ? z : 0 };
  }
  return { points, side };
}

function contact(hand: LandmarkHand, finger = 8) {
  const landmark = hand.points[finger];
  const point = { x: landmark.x * width, y: landmark.y * height };
  return { point, anchor: point };
}

function capture(depths: number[]) {
  const tracker = new LandmarkStrikeVelocity();
  for (const [frame, depth] of depths.entries()) {
    tracker.observe(frame * 40, width, height, [hand(depth)]);
  }
  return tracker;
}

it("keeps a short fast tap louder than a slower sustained approach even if contact is delayed", () => {
  const taps = new Map([[0, [contact(hand())]]]);
  const fast = capture([0, 0, 0.022, 0.022]);
  const slow = capture([0, 0.006, 0.012, 0.018]);
  expect(fast.atPress(120, taps).get(0)).toBe(1);
  expect(slow.atPress(120, taps).get(0)).toBeCloseTo(0.415384615);
  expect(fast.atPress(130, taps).size).toBe(0);
  fast.atPress(135, noPresses);
  expect(fast.atPress(140, taps).size).toBe(0);
});

it.each([
  { label: "steady sampling", times: [0, 40, 80, 120, 160, 200, 240] },
  { label: "uneven sampling", times: [0, 20, 40, 52, 73, 80, 100, 115, 142, 159, 174, 191, 209, 221, 240] },
  { label: "a missed start frame", times: [0, 20, 40, 52, 77, 100, 115, 142, 159, 174, 191, 209, 221, 240] },
])("averages the downstroke after lifting and holding high with $label", ({ times }) => {
  const tracker = new LandmarkStrikeVelocity();
  for (const at of times) {
    const depth = at < 40 ? 0.024 * (1 - at / 40) : Math.max(0, at - 80) * 0.00024;
    tracker.observe(at, width, height, [hand(depth)]);
  }
  const taps = new Map([[0, [contact(hand())]]]);
  // An unsampled change in direction can shift the start by a few milliseconds.
  expect(Math.abs(tracker.atPress(240, taps).get(0)! - (0.5 + 0.5 * (2 - 1.8) / (3.3 - 1.8)))).toBeLessThan(0.015);
});

it("clips landmark motion to the last second of an observed descent", () => {
  const tracker = new LandmarkStrikeVelocity();
  for (let at = 0; at <= 1200; at += 40) {
    const depth = (Math.min(at, 200) * 3.3 + Math.max(0, at - 200) * 1.8) * 0.12 / 1000;
    tracker.observe(at, width, height, [hand(depth)]);
  }
  expect(tracker.atPress(1200, new Map([[0, [contact(hand())]]])).get(0)).toBeCloseTo(0.5, 8);
});

it.each([
  { speed: 1.8, velocity: 0.5 },
  { speed: 3.3, velocity: 1 },
])("keeps a $speed palm-lengths/s stroke at $velocity when shadow confirmation is late", ({ speed, velocity }) => {
  const finalDepth = 0.04 * 0.12 * speed;
  const contacts = new Map([[0, [contact(hand())]]]);
  const atBottom = capture([0, 0, finalDepth]);
  const afterSettling = capture([0, 0, finalDepth, finalDepth, finalDepth]);
  expect(atBottom.atPress(80, contacts).get(0)).toBeCloseTo(velocity, 8);
  expect(afterSettling.atPress(160, contacts).get(0)).toBeCloseTo(velocity, 8);
});

it("keeps finger identity through hand reorder and a duplicate handedness label in a chord", () => {
  const tracker = new LandmarkStrikeVelocity();
  const left = hand(0);
  const right = hand(0, "Right", 0.4);
  const fastLeft = hand(0.022, "Right");
  tracker.observe(0, width, height, [left, right]);
  tracker.observe(40, width, height, [right, fastLeft]);
  const presses = new Map([[0, [contact(fastLeft)]], [2, [contact(fastLeft, 12)]], [4, [contact(right)]]]);
  expect(tracker.atPress(40, presses)).toEqual(new Map([[0, 1], [2, 0.3], [4, 0.3]]));
});

it("discounts whole-hand translation and rejects ambiguous or duplicate matches", () => {
  const left = hand(0, "Left", 0.04);
  const tracker = new LandmarkStrikeVelocity();
  tracker.observe(0, width, height, [hand()]);
  tracker.observe(40, width, height, [left]);
  const tip = contact(left);
  expect(tracker.atPress(40, new Map([[0, [tip]], [1, [tip]]])).size).toBe(0);
  const middle = { x: tip.point.x + 30, y: tip.point.y };
  expect(tracker.atPress(40, new Map([[2, [{ point: middle, anchor: middle }]]])).size).toBe(0);
  expect(tracker.atPress(40, new Map([[3, [tip]]])).get(3)).toBeCloseTo(0.3);
});

it.each([
  ["a future result", 39],
  ["a stale result", 96],
])("leaves soft fallback to the note producer for %s", (_, at) => {
  const tracker = capture([0, 0.022]);
  expect(tracker.atPress(at, new Map([[0, [contact(hand())]]])).size).toBe(0);
});

it("does not carry a late fast-motion result into the next press", () => {
  const taps = new Map([[0, [contact(hand())]]]);
  const tracker = capture([0, 0]);
  expect(tracker.atPress(80, taps).get(0)).toBe(0.3);
  tracker.observe(80, width, height, [hand(0.022)]);
  tracker.atPress(95, noPresses);
  tracker.observe(120, width, height, [hand(0.022)]);
  expect(tracker.atPress(120, taps).get(0)).toBe(0.3);
});

it("keeps retreat and older movement from making a slow contact loud", () => {
  const taps = new Map([[0, [contact(hand())]]]);
  const retreat = capture([0, -0.022]);
  const oldApproach = capture([0, 0.022, 0.022, 0.022, 0.022]);
  expect(retreat.atPress(40, taps).get(0)).toBe(0.3);
  expect(oldApproach.atPress(160, taps).get(0)).toBe(0.3);
});

it("invalidates strike history on loss, tracking jumps, and resets", () => {
  const presses = new Map([[0, [contact(hand())]]]);
  const lost = capture([0, 0.022]);
  lost.observe(80, width, height, []);
  lost.observe(120, width, height, [hand(0.022)]);
  expect(lost.atPress(120, presses).size).toBe(0);
  const jumped = capture([0, 0.022, 0.5]);
  expect(jumped.atPress(80, presses).size).toBe(0);
  const reset = capture([0, 0.022]);
  reset.reset();
  expect(reset.atPress(40, presses).size).toBe(0);
});
