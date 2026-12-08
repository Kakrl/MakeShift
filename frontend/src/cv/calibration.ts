// Camera identity and marker geometry checks for live sheet scans.
import { computeHomography, projectPoint } from "./homography";
import type { Point } from "./types";

export const PAGE_CORNERS: Point[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
export interface CameraSignature {
  deviceId: string;
  width: number;
  height: number;
  facingMode: string;
}
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object";
export function validCamera(v: unknown): v is CameraSignature {
  return (
    object(v) &&
    typeof v.deviceId === "string" &&
    v.deviceId.length > 0 &&
    typeof v.facingMode === "string" &&
    finite(v.width) &&
    finite(v.height) &&
    Number.isInteger(v.width) &&
    Number.isInteger(v.height) &&
    v.width > 0 &&
    v.height > 0
  );
}
export function cameraSignature(
  stream: MediaStream | null,
  video: HTMLVideoElement | null,
): CameraSignature | null {
  const track = stream?.getVideoTracks()[0];
  if (!track || track.readyState !== "live" || !video || video.readyState < 2)
    return null;
  const settings = track.getSettings();
  const value = {
    deviceId: settings.deviceId ?? "",
    width: video.videoWidth,
    height: video.videoHeight,
    facingMode: settings.facingMode ?? "",
  };
  return validCamera(value) ? value : null;
}
export function validCorners(
  value: unknown,
  camera: CameraSignature,
): value is Point[] {
  if (
    !Array.isArray(value) ||
    value.length !== 4 ||
    !value.every(
      (p) =>
        object(p) &&
        finite(p.x) &&
        finite(p.y) &&
        p.x >= 0 &&
        p.y >= 0 &&
        p.x <= camera.width &&
        p.y <= camera.height,
    )
  )
    return false;
  const points = value as Point[];
  // Positive winding, convexity and minimum area reject crossings and near-collinearity.
  for (let i = 0; i < 4; i++) {
    const a = points[i],
      b = points[(i + 1) % 4],
      c = points[(i + 2) % 4];
    if (
      (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <
      camera.width * camera.height * 0.001
    )
      return false;
  }
  const h = computeHomography(points, PAGE_CORNERS);
  return (
    !!h &&
    h.every(Number.isFinite) &&
    points.every((p, i) => {
      const mapped = projectPoint(h, p);
      return (
        mapped &&
        Math.hypot(mapped.x - PAGE_CORNERS[i].x, mapped.y - PAGE_CORNERS[i].y) <
          1e-6
      );
    })
  );
}
