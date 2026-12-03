"use client";

import { useId, useMemo } from "react";
import type { VisionFrame, VisionResult } from "../../cv/visionCameraPipeline";
import type { KeyboardLayout } from "../../cv/keyboardLayout";
import {
  getBlackKeyPolygons, getKeyTargets, getWhiteKeyPolygons, projectKeyRegions,
  projectTargetHatching,
} from "../../cv/keyboardGeometry";
import { blackKeyIndexToMidi, keyIndexToMidi } from "../../cv/noteMap";
import type { Point } from "../../cv/types";

const points = (polygon: readonly Point[]) =>
  polygon.map((p) => `${p.x},${p.y}`).join(" ");
const closedPath = (polygon: readonly Point[]) => `M${points(polygon)}Z`;

export default function VisionKeyHighlights({
  result, layout, activePitches, contacts, enabled,
}: {
  result: VisionResult;
  layout: KeyboardLayout;
  activePitches: ReadonlySet<number>;
  contacts: VisionFrame["contacts"] | null;
  enabled: boolean;
}) {
  const whiteClip = useId();
  const { white, black, targets } = useMemo(() => ({
    white: getWhiteKeyPolygons(layout),
    black: getBlackKeyPolygons(layout),
    targets: getKeyTargets(layout),
  }), [layout]);
  // Vision returns fresh arrays each frame even when its cached transform is unchanged.
  const transform = result.geometry?.sheetToFrame.join(",");
  const projected = useMemo(() => {
    if (!transform) return null;
    const homography = transform.split(",").map(Number) as NonNullable<VisionResult["geometry"]>["sheetToFrame"];
    const keys = projectKeyRegions(homography, { white, black });
    const regions = projectKeyRegions(homography, targets);
    if (!keys || !regions) return null;
    return { keys, regions, hatches: {
      white: targets.white.map((target) => projectTargetHatching(homography, target, layout)),
      black: targets.black.map((target) => projectTargetHatching(homography, target, layout)),
    } };
  }, [transform, white, black, targets, layout]);
  if (!result.geometry || !projected) return null;

  const isActive = (midi: number | null) => enabled && midi !== null &&
    activePitches.has(midi) && contacts?.has(midi - layout.startingMidi) === true;
  return (
    <g>
      <defs>
        <clipPath id={whiteClip}>
          <path clipRule="evenodd"
            d={[result.geometry.keyboardOutline, ...projected.keys.black].map(closedPath).join(" ")} />
        </clipPath>
      </defs>
      {(["white", "black"] as const).map((kind) => projected.keys[kind].map((polygon, index) => {
        const midi = kind === "white" ? keyIndexToMidi(index, layout) : blackKeyIndexToMidi(index, layout);
        const active = isActive(midi);
        const hatchColor = active || kind === "black" ? "var(--color-white)" : "var(--color-ink)";
        return (
          <g key={`${kind}-${index}`}>
            <polygon points={points(polygon)}
              fill={active ? "var(--color-blue)" : "none"}
              fillOpacity="0.9" stroke="var(--color-accent-light)" strokeWidth="1"
              clipPath={kind === "white" ? `url(#${whiteClip})` : undefined}
              data-key-midi={midi} data-key-kind={kind} data-key-active={active} />
            <polygon points={points(projected.regions[kind][index])} fill="none"
              stroke={hatchColor} strokeWidth="1" data-key-target={midi} />
            <path d={projected.hatches[kind][index]} fill="none"
              stroke={hatchColor} strokeWidth="1" data-key-hatch={midi} />
          </g>
        );
      }))}
      {contacts && [...contacts].map(([offset, points]) => {
        const midi = layout.startingMidi + offset;
        return isActive(midi) && points.map(({ point }, index) => (
          <circle key={`${midi}-${index}`} cx={point.x} cy={point.y} r="5"
            fill="var(--color-yellow)" stroke="var(--color-ink)" strokeWidth="2"
            data-key-contact={midi} />
        ));
      })}
    </g>
  );
}
