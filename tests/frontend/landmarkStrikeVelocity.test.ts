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
  const worldPoints = points.map(point => ({ ...point, y: point.y * height / width }));
  worldPoints[5] = { x: 0.35 + shift, y: 0.205, z: 0 };
  worldPoints[17] = { x: 0.45 + shift, y: 0.205, z: 0 };
  worldPoints[7] = { x: worldPoints[8].x, y: 0.1925, z };
  return { points, worldPoints, side };
}

function rotatePalm(sample: LandmarkHand, angle: number): LandmarkHand {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  return {
    ...sample,
    worldPoints: sample.worldPoints!.map(({ x, y, z }) => ({
      x: x + 0.02,
      y: y * cos - z * sin,
      z: y * sin + z * cos + 0.08,
    })),
  };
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
  const fast = capture([0, 0, 0.0512, 0.0512]);
  const slow = capture([0, 0.006, 0.012, 0.018]);
  expect(fast.atPress(120, taps).get(0)?.velocity).toBe(1);
  expect(slow.atPress(120, taps).get(0)?.velocity).toBeCloseTo(0.53194444, 8);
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
  expect(Math.abs(tracker.atPress(240, taps).get(0)!.velocity - 0.79141414)).toBeLessThan(0.045);
});

it("clips landmark motion to the last 250 ms of an observed descent", () => {
  const tracker = new LandmarkStrikeVelocity();
  for (let at = 0; at <= 400; at += 25) {
    const depth = (Math.min(at, 150) * 100 + Math.max(0, at - 150) * 420) / 1_000_000;
    tracker.observe(at, width, height, [hand(depth)]);
  }
  expect(tracker.atPress(400, new Map([[0, [contact(hand())]]])).get(0)?.velocity).toBeCloseTo(0.91886792, 8);
});

it.each([
  { travel: 1, velocity: 0.15 },
  { travel: 5, velocity: 0.70555556 },
  { travel: 5 + 5.5 * (0.47 - 0.4) / (0.57 - 0.4), velocity: 0.9 },
  { travel: 10.5, velocity: 0.91886792 },
  { travel: 20, velocity: 0.97735849 },
  { travel: 32, velocity: 1 },
])("maps $travel camera-equivalent pixels per 25 ms to $velocity even with late contact", ({ travel, velocity }) => {
  // The fixture's 0.12 m model palm spans 120 camera pixels.
  const finalDepth = travel * (40 / 25) / 1000;
  const contacts = new Map([[0, [contact(hand())]]]);
  const atBottom = capture([0, 0, finalDepth]);
  const afterSettling = capture([0, 0, finalDepth, finalDepth, finalDepth]);
  expect(atBottom.atPress(80, contacts).get(0)?.velocity).toBeCloseTo(velocity, 8);
  expect(afterSettling.atPress(160, contacts).get(0)?.velocity).toBeCloseTo(velocity, 8);
});

it("keeps finger identity through hand reorder and a duplicate handedness label in a chord", () => {
  const tracker = new LandmarkStrikeVelocity();
  const left = hand(0);
  const right = hand(0, "Right", 0.4);
  const fastLeft = hand(0.0512, "Right");
  tracker.observe(0, width, height, [left, right]);
  tracker.observe(40, width, height, [right, fastLeft]);
  const presses = new Map([[0, [contact(fastLeft)]], [2, [contact(fastLeft, 12)]], [4, [contact(right)]]]);
  expect(tracker.atPress(40, presses)).toEqual(new Map([[0, { velocity: 1, source: "MediaPipe" }]]));
});

it("measures the same downstroke when the palm tilts and translates", () => {
  const reference = hand();
  const descent = hand(0.012);
  const press = new Map([[0, [contact(reference)]]]);
  const still = new LandmarkStrikeVelocity();
  const untilted = new LandmarkStrikeVelocity();
  const tilted = new LandmarkStrikeVelocity();
  for (const tracker of [still, untilted, tilted]) tracker.observe(0, width, height, [reference]);
  still.observe(40, width, height, [rotatePalm(reference, Math.PI / 4)]);
  untilted.observe(40, width, height, [descent]);
  tilted.observe(40, width, height, [rotatePalm(descent, Math.PI / 4)]);
  expect(still.atPress(40, press).size).toBe(0);
  expect(untilted.atPress(40, press).get(0)?.velocity).toBeCloseTo(0.90137221, 8);
  expect(tilted.atPress(40, press).get(0)?.velocity).toBeCloseTo(0.90137221, 8);
});

it.each([7, 8])("ignores an isolated jump at landmark %s", index => {
  const reference = hand();
  const noisy = hand();
  noisy.worldPoints![index].z += 0.05;
  const tracker = new LandmarkStrikeVelocity();
  tracker.observe(0, width, height, [reference]);
  tracker.observe(40, width, height, [noisy]);
  expect(tracker.atPress(40, new Map([[0, [contact(noisy)]]])).size).toBe(0);
});

it.each(["edge-on", "missing 3D points"])("leaves the note to the default velocity for %s", kind => {
  const reference = hand();
  const tracker = new LandmarkStrikeVelocity();
  tracker.observe(0, width, height, [reference]);
  const moved = kind === "edge-on" ? rotatePalm(hand(0.022), Math.PI / 2)
    : { ...hand(0.022), worldPoints: undefined };
  tracker.observe(40, width, height, [moved]);
  expect(tracker.atPress(40, new Map([[0, [contact(moved)]]])).size).toBe(0);
});

it("uses camera pixels from tracked joints when 3D landmarks are missing", () => {
  const reference = { ...hand(), worldPoints: undefined };
  const pressed = { ...hand(), worldPoints: undefined };
  pressed.points[7].y += 32 / height;
  pressed.points[8].y += 32 / height;
  const tracker = new LandmarkStrikeVelocity();
  tracker.observe(0, width, height, [reference]);
  tracker.observe(40, width, height, [pressed]);
  expect(tracker.atPress(40, new Map([[0, [contact(pressed)]]])).get(0)?.velocity).toBeCloseTo(0.97735849, 8);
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
  expect(tracker.atPress(40, new Map([[3, [tip]]])).size).toBe(0);
});

it.each([
  ["a future result", 39],
  ["a stale result", 131],
])("leaves the default velocity to the note producer for %s", (_, at) => {
  const tracker = capture([0, 0.022]);
  expect(tracker.atPress(at, new Map([[0, [contact(hand())]]])).size).toBe(0);
});

it("uses completed motion up to 90 ms old without waiting for a new landmark frame", () => {
  const tracker = capture([0, 0.032]);
  expect(tracker.atPress(130, new Map([[0, [contact(hand())]]])).get(0)?.velocity).toBeCloseTo(0.97735849, 8);
});

function movingTip(depth: number, offset: number, secondTip = false) {
  const sample = hand(depth);
  for (const index of secondTip ? [7, 8, 11, 12] : [7, 8]) sample.points[index].y += offset;
  return sample;
}

function predictDownstroke(offsets: readonly number[] = [0, 0.1, 0.2], secondTip = false) {
  const tracker = new LandmarkStrikeVelocity();
  for (const [index, offset] of offsets.entries()) {
    tracker.observe(index * 40, width, height, [movingTip(0.012 * index, offset, secondTip)]);
  }
  return tracker;
}

it("predicts contact position across one missing landmark frame using observed strike speed", () => {
  const current = predictDownstroke().atPress(120, new Map([[0, [contact(movingTip(0, 0.2))]]])).get(0);
  const projected = predictDownstroke().atPress(120, new Map([[0, [contact(movingTip(0, 0.3))]]])).get(0);
  expect(current?.source).toBe("MediaPipe");
  expect(projected?.source).toBe("MediaPipe predicted");
  expect(projected?.velocity).toBe(current?.velocity);
});

it("rejects predictions across long gaps, reversals, ambiguous fingers, and lost tracking", () => {
  const touch = contact(movingTip(0, 0.3));
  const tap = new Map([[0, [touch]]]);
  expect(predictDownstroke().atPress(125, tap).size).toBe(0);
  expect(predictDownstroke([0.2, 0.1, 0.2]).atPress(120, tap).size).toBe(0);
  const secondTip = contact(movingTip(0, 0.3, true), 12);
  const point = { x: (touch.point.x + secondTip.point.x) / 2, y: touch.point.y };
  expect(predictDownstroke(undefined, true).atPress(120, new Map([[0, [{ point, anchor: point }]]])).size).toBe(0);
  const lost = predictDownstroke();
  lost.observe(100, width, height, []);
  expect(lost.atPress(120, tap).size).toBe(0);
});

it("does not carry a late fast-motion result into the next press", () => {
  const taps = new Map([[0, [contact(hand())]]]);
  const tracker = capture([0, 0]);
  expect(tracker.atPress(80, taps).size).toBe(0);
  tracker.observe(80, width, height, [hand(0.022)]);
  tracker.atPress(95, noPresses);
  tracker.observe(120, width, height, [hand(0.022)]);
  expect(tracker.atPress(120, taps).size).toBe(0);
});

it("keeps retreat and older movement from making a slow contact loud", () => {
  const taps = new Map([[0, [contact(hand())]]]);
  const retreat = capture([0, -0.022]);
  const oldApproach = capture([0, 0.022, 0.022, 0.022, 0.022]);
  expect(retreat.atPress(40, taps).size).toBe(0);
  expect(oldApproach.atPress(160, taps).size).toBe(0);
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
