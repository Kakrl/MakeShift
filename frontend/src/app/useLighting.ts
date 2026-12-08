"use client";

import { useEffect, useState, type RefObject } from "react";
import { readFrameBrightness, type LightingVerdict } from "./lighting";

const SAMPLE_MS = 1000;

/** Samples the camera once a second; null until a frame is readable. */
export function useLighting(videoRef: RefObject<HTMLVideoElement | null>, cameraReady: boolean) {
  const [verdict, setVerdict] = useState<LightingVerdict | null>(null);
  useEffect(() => {
    if (!cameraReady) return;
    const scratch = document.createElement("canvas");
    const sample = () => {
      const video = videoRef.current;
      const reading = video && readFrameBrightness(video, scratch);
      setVerdict(reading ? reading.verdict : null);
    };
    const timer = setInterval(sample, SAMPLE_MS);
    return () => {
      clearInterval(timer);
      setVerdict(null);
    };
  }, [videoRef, cameraReady]);
  return verdict;
}
