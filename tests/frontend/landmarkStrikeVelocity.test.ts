import { expect, it } from "vitest";
import {
  LandmarkStrikeVelocity,
  type LandmarkHand,
} from "../../frontend/src/cv/landmarkStrikeVelocity";

const width = 1000;
const height = 500;
const noPresses = new Map();

function hand(downPx = 0, side = "Left", shift = 0): LandmarkHand {
  const points = Array.from({ length: 21 }, () => ({ x: 0.4 + shift, y: 0.65 }));
  points[9] = { x: 0.4 + shift, y: 0.41 };
  for (const [finger, index] of [4, 8, 12, 16, 20].entries()) {
    points[index] = { x: 0.28 + finger * 0.06 + shift, y: 0.36 };
  }
  points[7] = { x: points[8].x, y: points[8].y + 0.025 };
  for (const index of [7, 8]) points[index].y += downPx / height;
  return { points, side };
}

function contact(sample: LandmarkHand, finger = 8) {
  const landmark = sample.points[finger];
  const point = { x: landmark.x * width, y: landmark.y * height };
  return { point, anchor: point };
}

function capture(offsets: number[]) {
  const tracker = new LandmarkStrikeVelocity();
  for (const [frame, offset] of offsets.entries()) {
    tracker.observe(frame * 40, width, height, [hand(offset)]);
  }
  return tracker;
}

it("keeps a short fast tap louder than a slower sustained approach even if contact is delayed", () => {
  const fast = capture([0, 0, 51.2, 51.2]);
  const slow = capture([0, 6, 12, 18]);
  const fastPress = new Map([[0, [contact(hand(51.2))]]]);
  expect(fast.atPress(120, fastPress).get(0)?.velocity).toBe(1);
  expect(slow.atPress(120, new Map([[0, [contact(hand(18))]]])).get(0)?.velocity).toBeCloseTo(0.53194444, 8);
  expect(fast.atPress(130, fastPress).size).toBe(0);
  fast.atPress(135, noPresses);
  expect(fast.atPress(140, fastPress).size).toBe(0);
});

it.each([
  { label: "steady sampling", times: [0, 40, 80, 120, 160, 200, 240] },
  { label: "uneven sampling", times: [0, 20, 40, 52, 73, 80, 100, 115, 142, 159, 174, 191, 209, 221, 240] },
  { label: "a missed start frame", times: [0, 20, 40, 52, 77, 100, 115, 142, 159, 174, 191, 209, 221, 240] },
])("averages the descent after lifting and holding high with $label", ({ times }) => {
  const tracker = new LandmarkStrikeVelocity();
  for (const at of times) {
    const offset = at < 40 ? 24 * (1 - at / 40) : Math.max(0, at - 80) * 0.24;
    tracker.observe(at, width, height, [hand(offset)]);
  }
  const taps = new Map([[0, [contact(hand(38.4))]]]);
  expect(Math.abs(tracker.atPress(240, taps).get(0)!.velocity - 0.79141414)).toBeLessThan(0.03);
});

it("discards a fast descent after an upward reversal and uses only the next descent", () => {
  const tap = new Map([[0, [contact(hand(43))]]]);
  const direct = capture([39, 43]).atPress(40, tap).get(0);
  const afterLift = capture([0, 45, 39, 43]).atPress(120, tap).get(0);
  expect(direct?.velocity).toBeCloseTo(0.35833333, 8);
  expect(afterLift).toEqual(direct);
});

it("discards older motion when a lift spans several subpixel samples", () => {
  const tracker = capture([0, 30, 29.6, 29.2]);
  expect(tracker.atPress(120, new Map([[0, [contact(hand(29.2))]]])).size).toBe(0);
});

it("does not count small up-and-down jitter as repeated progress", () => {
  const tap = new Map([[0, [contact(hand(4))]]]);
  const direct = capture([0, 4]).atPress(40, tap).get(0);
  expect(capture([0, 4, 3.5, 4, 3.5, 4]).atPress(200, tap).size).toBe(0);
  expect(capture([0, 4, 3.5, 4]).atPress(120, tap)).toEqual(new Map([[0, direct]]));
});

it("clips landmark motion to the last 250 ms of an observed descent", () => {
  const tracker = new LandmarkStrikeVelocity();
  for (let at = 0; at <= 400; at += 25) {
    const offset = Math.min(at, 150) * 0.1 + Math.max(0, at - 150) * 0.42;
    tracker.observe(at, width, height, [hand(offset)]);
  }
  expect(tracker.atPress(400, new Map([[0, [contact(hand(120))]]])).get(0)?.velocity).toBeCloseTo(0.91886792, 8);
});

it.each([
  { travel: 1, velocity: 0.15 },
  { travel: 5, velocity: 0.70555556 },
  { travel: 5 + 5.5 * (0.47 - 0.4) / (0.57 - 0.4), velocity: 0.9 },
  { travel: 10.5, velocity: 0.91886792 },
  { travel: 20, velocity: 0.97735849 },
  { travel: 32, velocity: 1 },
])("maps $travel downward pixels per 25 ms to $velocity even with late contact", ({ travel, velocity }) => {
  const finalOffset = travel * 40 / 25;
  const contacts = new Map([[0, [contact(hand(finalOffset))]]]);
  const atBottom = capture([0, 0, finalOffset]);
  const afterSettling = capture([0, 0, finalOffset, finalOffset, finalOffset]);
  expect(atBottom.atPress(80, contacts).get(0)?.velocity).toBeCloseTo(velocity, 8);
  expect(afterSettling.atPress(160, contacts).get(0)?.velocity).toBeCloseTo(velocity, 8);
});

it("keeps finger identity through hand reorder and duplicate handedness in a chord", () => {
  const tracker = new LandmarkStrikeVelocity();
  const right = hand(0, "Right", 0.4);
  const fastLeft = hand(51.2, "Right");
  tracker.observe(0, width, height, [hand(), right]);
  tracker.observe(40, width, height, [right, fastLeft]);
  const presses = new Map([[0, [contact(fastLeft)]], [2, [contact(fastLeft, 12)]], [4, [contact(right)]]]);
  expect(tracker.atPress(40, presses)).toEqual(new Map([[0, { velocity: 1, source: "MediaPipe" }]]));
});

it.each([7, 8])("ignores an isolated vertical jump at landmark %s", index => {
  const noisy = hand();
  noisy.points[index].y += 0.1;
  const tracker = capture([0]);
  tracker.observe(40, width, height, [noisy]);
  expect(tracker.atPress(40, new Map([[0, [contact(noisy)]]])).size).toBe(0);
});

it("ignores sideways motion, changes in landmark depth and vertical whole-hand translation", () => {
  const shifted = hand();
  shifted.points[7].x += 0.03;
  shifted.points[8].x += 0.03;
  const depthChanged = { ...shifted, points: shifted.points.map(point => ({ ...point, z: 0.06 })) };
  const sideways = capture([0]);
  sideways.observe(40, width, height, [depthChanged]);
  expect(sideways.atPress(40, new Map([[0, [contact(shifted)]]])).size).toBe(0);

  const translated = hand();
  for (const point of translated.points) point.y += 0.03;
  const wholeHand = capture([0]);
  wholeHand.observe(40, width, height, [translated]);
  expect(wholeHand.atPress(40, new Map([[0, [contact(translated)]]])).size).toBe(0);
});

it("rejects ambiguous or duplicate matches", () => {
  const pressed = hand(8);
  const tap = contact(pressed);
  const tracker = capture([0, 8]);
  expect(tracker.atPress(40, new Map([[0, [tap]], [1, [tap]]])).size).toBe(0);
  const point = { x: tap.point.x + 30, y: tap.point.y };
  expect(tracker.atPress(40, new Map([[2, [{ point, anchor: point }]]])).size).toBe(0);
});

it.each([["future", 39], ["stale", 131]])("ignores %s landmark results", (_, at) => {
  expect(capture([0, 22]).atPress(at, new Map([[0, [contact(hand(22))]]])).size).toBe(0);
});

it("uses completed motion up to 90 ms old without waiting for a new landmark frame", () => {
  const tracker = capture([0, 32]);
  expect(tracker.atPress(130, new Map([[0, [contact(hand(32))]]])).get(0)?.velocity).toBeCloseTo(0.97735849, 8);
});

function movingTips(offset: number, secondTip: boolean) {
  const pose = hand(offset);
  if (secondTip) {
    pose.points[11] = { x: pose.points[12].x, y: pose.points[12].y + 0.025 + offset / height };
    pose.points[12].y += offset / height;
  }
  return pose;
}

function predictDownstroke(offsets: readonly number[] = [0, 50, 100], secondTip = false) {
  const tracker = new LandmarkStrikeVelocity();
  for (const [index, offset] of offsets.entries()) {
    tracker.observe(index * 40, width, height, [movingTips(offset, secondTip)]);
  }
  return tracker;
}

it("predicts contact position across one missing landmark frame using observed strike speed", () => {
  const current = predictDownstroke().atPress(120, new Map([[0, [contact(hand(100))]]])).get(0);
  const projected = predictDownstroke().atPress(120, new Map([[0, [contact(hand(150))]]])).get(0);
  expect(current?.source).toBe("MediaPipe");
  expect(projected?.source).toBe("MediaPipe predicted");
  expect(projected?.velocity).toBe(current?.velocity);
});

it("rejects predictions across long gaps, reversals, ambiguous fingers, and lost tracking", () => {
  const touch = contact(hand(150));
  const tap = new Map([[0, [touch]]]);
  expect(predictDownstroke().atPress(125, tap).size).toBe(0);
  expect(predictDownstroke([100, 50, 100]).atPress(120, tap).size).toBe(0);
  const second = contact(movingTips(150, true), 12);
  const point = { x: (touch.point.x + second.point.x) / 2, y: touch.point.y };
  expect(predictDownstroke(undefined, true).atPress(120, new Map([[0, [{ point, anchor: point }]]])).size).toBe(0);
  const lost = predictDownstroke();
  lost.observe(100, width, height, []);
  expect(lost.atPress(120, tap).size).toBe(0);
});

it("does not carry a late fast-motion result into the next press", () => {
  const tracker = capture([0, 0]);
  expect(tracker.atPress(80, new Map([[0, [contact(hand())]]])).size).toBe(0);
  tracker.observe(80, width, height, [hand(22)]);
  tracker.atPress(95, noPresses);
  tracker.observe(120, width, height, [hand(22)]);
  expect(tracker.atPress(120, new Map([[0, [contact(hand(22))]]])).size).toBe(0);
});

it("keeps lifts and expired downstrokes from making a new contact loud", () => {
  const retreat = capture([0, 22, 18]);
  const oldApproach = capture([0, 22, 22, 22, 22]);
  expect(retreat.atPress(80, new Map([[0, [contact(hand(18))]]])).size).toBe(0);
  expect(oldApproach.atPress(160, new Map([[0, [contact(hand(22))]]])).size).toBe(0);
  const paused = capture([0, 22, 22, 22, 22, 26]);
  const speed = paused.atPress(200, new Map([[0, [contact(hand(26))]]])).get(0)?.velocity;
  expect(speed).toBeCloseTo(0.35833333, 8);
});

it("invalidates strike history on loss, tracking jumps, and resets", () => {
  const presses = new Map([[0, [contact(hand(22))]]]);
  const lost = capture([0, 22]);
  lost.observe(80, width, height, []);
  lost.observe(120, width, height, [hand(22)]);
  expect(lost.atPress(120, presses).size).toBe(0);
  const jumped = capture([0, 22, 170]);
  expect(jumped.atPress(80, new Map([[0, [contact(hand(170))]]])).size).toBe(0);
  const reset = capture([0, 22]);
  reset.reset();
  expect(reset.atPress(40, presses).size).toBe(0);
});
