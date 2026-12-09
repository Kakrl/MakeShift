import { describe, expect, it } from "vitest";
import {
  PAGE_CORNERS,
  cameraSignature,
  validCamera,
  validCorners,
  type CameraSignature,
} from "../../frontend/src/cv/calibration";
import {
  computeHomography,
  projectPoint,
} from "../../frontend/src/cv/homography";
import { getWhiteKeyPolygons } from "../../frontend/src/cv/keyboardGeometry";

const camera = (): CameraSignature => ({
  deviceId: "camera-1",
  width: 1000,
  height: 1000,
  facingMode: "",
});
const corners = () => [
  { x: 100, y: 100 },
  { x: 900, y: 100 },
  { x: 900, y: 900 },
  { x: 100, y: 900 },
];

describe("camera signature", () => {
  it("accepts a named camera with positive integer dimensions", () => {
    expect(validCamera(camera())).toBe(true);
    expect(validCamera({ ...camera(), facingMode: "environment" })).toBe(true);
  });
  it.each([
    ["null", null],
    ["non-object", "camera-1"],
    ["empty device", { ...camera(), deviceId: "" }],
    ["missing facing mode", { ...camera(), facingMode: undefined }],
    ["zero width", { ...camera(), width: 0 }],
    ["negative height", { ...camera(), height: -1 }],
    ["fractional width", { ...camera(), width: 640.5 }],
    ["nonfinite height", { ...camera(), height: Infinity }],
  ])("rejects %s", (_, value) => {
    expect(validCamera(value)).toBe(false);
  });
  it("reads only a live track with decoded video", () => {
    const track = {
      readyState: "live",
      getSettings: () => ({ deviceId: "camera-1", facingMode: "user" }),
    };
    const stream = { getVideoTracks: () => [track] } as unknown as MediaStream;
    const video = {
      readyState: 2,
      videoWidth: 1280,
      videoHeight: 720,
    } as HTMLVideoElement;
    expect(cameraSignature(stream, video)).toEqual({
      deviceId: "camera-1",
      width: 1280,
      height: 720,
      facingMode: "user",
    });
    expect(cameraSignature(null, video)).toBeNull();
    expect(cameraSignature(stream, null)).toBeNull();
    expect(
      cameraSignature(stream, { ...video, readyState: 1 } as HTMLVideoElement),
    ).toBeNull();
    const ended = { getVideoTracks: () => [{ ...track, readyState: "ended" }] };
    expect(
      cameraSignature(ended as unknown as MediaStream, video),
    ).toBeNull();
    expect(
      cameraSignature(stream, { ...video, videoWidth: 0 } as HTMLVideoElement),
    ).toBeNull();
    const unnamed = {
      getVideoTracks: () => [{ ...track, getSettings: () => ({}) }],
    };
    expect(
      cameraSignature(unnamed as unknown as MediaStream, video),
    ).toBeNull();
  });
});

describe("marker corners", () => {
  it("accepts four in-frame corners in page order", () => {
    expect(validCorners(corners(), camera())).toBe(true);
  });
  it.each([
    "not an array",
    "missing",
    "crossed",
    "clockwise",
    "collinear",
    "tiny",
    "nonfinite",
    "outside",
  ])("rejects %s marker geometry", (kind) => {
    let value: unknown = corners();
    const points = value as { x: number; y: number }[];
    if (kind === "not an array") value = { 0: points[0] };
    if (kind === "missing") points.pop();
    if (kind === "crossed")
      [points[1], points[2]] = [points[2], points[1]];
    if (kind === "clockwise") points.reverse();
    if (kind === "collinear")
      points.forEach((p) => {
        p.y = 100;
      });
    if (kind === "tiny")
      points.forEach((p) => {
        p.x /= 100;
        p.y /= 100;
      });
    if (kind === "nonfinite") points[0].x = NaN;
    if (kind === "outside") points[0].x = -1;
    expect(validCorners(value, camera())).toBe(false);
  });
  it("rejects corners that fit a larger frame but not this camera", () => {
    expect(
      validCorners(corners(), { ...camera(), width: 800, height: 800 }),
    ).toBe(false);
  });
  it("maps perspective observations to canonical keyboard positions", () => {
    const skewed = [
      { x: 150, y: 100 },
      { x: 850, y: 180 },
      { x: 950, y: 850 },
      { x: 50, y: 900 },
    ];
    expect(validCorners(skewed, camera())).toBe(true);
    const toFrame = computeHomography(PAGE_CORNERS, skewed)!;
    const toPage = computeHomography(skewed, PAGE_CORNERS)!;
    for (const polygon of getWhiteKeyPolygons())
      for (const p of polygon) {
        const mapped = projectPoint(toPage, projectPoint(toFrame, p)!)!;
        expect(mapped.x).toBeCloseTo(p.x, 8);
        expect(mapped.y).toBeCloseTo(p.y, 8);
      }
    expect(
      projectPoint(computeHomography(PAGE_CORNERS, corners())!, {
        x: 0.5,
        y: 0.5,
      }),
    ).toEqual({ x: 500, y: 500 });
    expect(
      computeHomography(PAGE_CORNERS, Array(4).fill({ x: 0, y: 0 })),
    ).toBeNull();
  });
});
