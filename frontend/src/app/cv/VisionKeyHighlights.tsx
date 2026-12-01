"use client";

import { useMemo } from "react";
import type { VisionResult } from "../../cv/visionCameraPipeline";
import type { KeyboardLayout } from "../../cv/keyboardLayout";
import { getBlackKeyPolygons, getKeyTargets, projectKeyRegions } from "../../cv/keyboardGeometry";
import { projectPoint } from "../../cv/homography";
import { blackKeyIndexToMidi, keyIndexToMidi } from "../../cv/noteMap";
import type { Point } from "../../cv/types";

const points = (polygon: readonly Point[]) =>
  polygon.map((p) => `${p.x},${p.y}`).join(" ");

/** Drawing only: detection and chromatic selection remain inside Vision. */
export default function VisionKeyHighlights({
  result,
  layout,
  activePitches,
  enabled,
}: {
  result: VisionResult;
  layout: KeyboardLayout;
  activePitches: ReadonlySet<number>;
  enabled: boolean;
}) {
  const geometry = result.geometry;
  const targets = useMemo(() => geometry &&
    projectKeyRegions(geometry.sheetToFrame, getKeyTargets(layout)), [geometry, layout]);
  const blackKeys = useMemo(() => {
    if (!geometry) return [];
    return getBlackKeyPolygons(layout)
      .map((polygon) =>
        polygon.map((point) => projectPoint(geometry.sheetToFrame, point)),
      )
      .filter((polygon): polygon is Point[] =>
        polygon.every((point) => point !== null),
      );
  }, [geometry, layout]);
  if (!geometry) return null;
  return (
    <g>
      {geometry.whiteKeyPolygons.map((polygon, i) => {
        const midi = keyIndexToMidi(i, layout);
        const active = enabled && midi !== null && activePitches.has(midi);
        return (
          <g key={i}>
            <polygon
              points={points(targets?.white[i] ?? [])}
              fill={active ? "var(--color-red)" : "none"}
              fillOpacity="0.65"
              stroke="var(--color-ink)"
              strokeWidth="1"
              data-key-midi={midi}
              data-key-kind="white"
              data-key-active={active}
            />
            <polygon
              points={points(polygon)}
              fill="none"
              stroke="var(--color-accent-light)"
              strokeWidth="1"
            />
          </g>
        );
      })}
      {blackKeys.map((polygon, i) => {
        const midi = blackKeyIndexToMidi(i, layout);
        const active = enabled && midi !== null && activePitches.has(midi);
        return (
          <g key={i}>
            <polygon points={points(polygon)} fill="none"
              stroke="var(--color-accent-light)" strokeWidth="1" />
            <polygon points={points(targets?.black[i] ?? [])}
              fill={active ? "var(--color-blue)" : "none"} fillOpacity="0.75"
              stroke="var(--color-white)" strokeWidth="1"
              data-key-midi={midi} data-key-kind="black" data-key-active={active} />
          </g>
        );
      })}
    </g>
  );
}
