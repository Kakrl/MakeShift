"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { DEBUG_FLAGS, isDevMode } from "../debugFlags";
import type { LiveSession } from "../events/liveSession";
import { createChromaticKeyProducer } from "../events/chromaticKeyProducer";
import { cameraSignature } from "../cv/calibration";
import {
  VisionCameraPipeline,
  type VisionFrame,
  type VisionResult,
} from "../cv/visionCameraPipeline";
import type { Homography } from "../cv/homography";
import { midiToPitch } from "../cv/noteMap";
import { useVisionLayout } from "./useKeyboardLayout";
import { useCamera } from "./CameraContext";
import FallingNotesLayer from "./cv/FallingNotesLayer";
import VisionKeyHighlights from "./cv/VisionKeyHighlights";

type Strike = { pitch: number; velocity: number; source: "MediaPipe" | "Vision" | "Default" };
type FrameRates = {
  camera: number | null;
  vision: number;
  landmarks: number;
  landmarkStatus: "unavailable" | "ready" | "starting" | "off";
};
const formatRate = (rate: number | null | undefined, unit: string) => rate == null ? "—" : `${Math.round(rate)} ${unit}`;

export default function CVOverlayCoordinator({
  videoRef,
  session,
  enabled = false,
  activePitches,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  session: LiveSession;
  enabled?: boolean;
  activePitches: ReadonlySet<number>;
}) {
  const layout = session.layout;
  const visionLayout = useVisionLayout(layout);
  const { stream, cameraReady } = useCamera();
  const pipelineRef = useRef<VisionCameraPipeline | null>(null);
  const homographyRef = useRef<Homography | null>(null);
  const [result, setResult] = useState<VisionResult | null>(null);
  const [contacts, setContacts] = useState<VisionFrame["contacts"] | null>(null);
  const [message, setMessage] = useState("Loading Vision…");
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [scanBlocked, setScanBlocked] = useState(false);
  const [devMode] = useState(isDevMode);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [lastStrikes, setLastStrikes] = useState<Strike[]>([]);
  const [rates, setRates] = useState<FrameRates | null>(null);
  const showDiagnosticsRef = useRef(false);
  const producer = useMemo(
    () => createChromaticKeyProducer(session),
    [session],
  );

  useEffect(() => {
    let revision: number | null = null;
    let animation = 0;
    let disposed = false;
    const camera = () =>
      cameraReady ? cameraSignature(stream, videoRef.current) : null;
    const unavailable = () => {
      homographyRef.current = null;
      revision = null;
      session.observeSheet(camera(), null);
      if (!disposed) {
        setResult(null);
        setContacts(null);
        setLastStrikes([]);
        setScanBlocked(false);
      }
    };
    const pipeline = new VisionCameraPipeline({
      video: () => videoRef.current,
      camera,
      layout: visionLayout,
      velocityMode: devMode && new URLSearchParams(window.location.search).get("velocity") === "vision"
        ? "vision" : "landmark",
      sessionId: () => session.sessionId,
      onUnavailable: unavailable,
      onStatus: (text, error) => {
        if (disposed) return;
        setMessage(text);
        setFailed(error);
        setReady(!error && !text.startsWith("Loading"));
        if (error) session.trackingFailed();
      },
      onFrame: ({
        result: next,
        camera: observedCamera,
        timestampMs,
        sessionId,
        velocities,
        landmarkVelocityKeys,
        contacts,
      }) => {
        if (disposed) return;
        if (revision !== null && next.referenceRevision !== revision)
          producer([], timestampMs, sessionId);
        revision = next.referenceRevision;
        const corners = next.geometry?.markerCenters ?? null;
        const valid = session.observeSheet(observedCamera, corners);
        if (valid && next.referenceReady && next.homographyReady) {
          session.observeTracking();
          // Frame observation time and session identity were captured before worker processing.
          if (showDiagnosticsRef.current) {
            const strikes: Strike[] = [];
            producer(next.pressedKeys, timestampMs, sessionId, velocities, (key, pitch, velocity, measured) => {
              const source = !measured ? "Default" : landmarkVelocityKeys?.has(key) ? "MediaPipe" : "Vision";
              strikes.push({ pitch, velocity, source });
            });
            if (strikes.length) setLastStrikes(strikes);
          } else {
            producer(next.pressedKeys, timestampMs, sessionId, velocities);
          }
        }
        homographyRef.current = next.geometry?.sheetToFrame ?? null;
        // Musical delivery above never waits for this drawing snapshot.
        setResult(next);
        setContacts(valid && next.referenceReady && next.homographyReady &&
          sessionId === session.sessionId ? contacts : null);
        if (next.referenceScan.status === "captured") {
          setMessage("Keyboard scanned. Tracking your keys.");
          setScanBlocked(false);
        } else if (next.referenceScan.status === "blocked") {
          const reasons = {
            "markers-missing-or-invalid": "Show all four markers.",
            "active-presses": "Release all keys.",
            "fingertips-in-piano": "Clear your hands from the keyboard.",
          };
          setScanBlocked(true);
          setMessage(
            `Scan didn't finish. ${reasons[next.referenceScan.reason!] ?? "Clear the keyboard."} Select Scan keyboard to try again.`,
          );
        }
      },
    });
    pipelineRef.current = pipeline;
    const initial = setTimeout(() => {
      setMessage("Loading Vision…");
      setFailed(false);
      setReady(false);
      pipeline.start();
    }, 0);
    const tick = () => {
      pipeline.tick();
      animation = requestAnimationFrame(tick);
    };
    animation = requestAnimationFrame(tick);
    const visibility = () => {
      if (document.hidden) {
        // Preserve playing recovery before reset invalidates the live scan.
        session.setHidden(true);
        pipeline.reset();
      }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true;
      clearTimeout(initial);
      cancelAnimationFrame(animation);
      document.removeEventListener("visibilitychange", visibility);
      pipeline.dispose();
      pipelineRef.current = null;
    };
  }, [
    videoRef,
    session,
    stream,
    cameraReady,
    visionLayout,
    producer,
    attempt,
    devMode,
  ]);

  useEffect(() => {
    const video = videoRef.current;
    const pipeline = pipelineRef.current;
    if (!showDiagnostics || !cameraReady || !pipeline || !video) return;

    let presentedFrames: number | null = null;
    let previousPresentedFrames: number | null = null;
    let previous = pipeline.diagnostics;
    let previousTime = performance.now();
    let callback: number | undefined;
    const observe: VideoFrameRequestCallback = (_now, metadata) => {
      previousPresentedFrames ??= metadata.presentedFrames;
      presentedFrames = metadata.presentedFrames;
      callback = video.requestVideoFrameCallback(observe);
    };
    if (video.requestVideoFrameCallback) callback = video.requestVideoFrameCallback(observe);
    const timer = setInterval(() => {
      const now = performance.now();
      const seconds = (now - previousTime) / 1000;
      const current = pipeline.diagnostics;
      setRates({
        camera: presentedFrames === null || previousPresentedFrames === null
          ? null : (presentedFrames - previousPresentedFrames) / seconds,
        vision: (current.visionFrames - previous.visionFrames) / seconds,
        landmarkStatus: current.landmarks?.status ?? "off",
        landmarks: ((current.landmarks?.completedFrames ?? 0) -
          (previous.landmarks?.completedFrames ?? 0)) / seconds,
      });
      previousPresentedFrames = presentedFrames;
      previous = current;
      previousTime = now;
    }, 1000);
    return () => {
      clearInterval(timer);
      if (callback !== undefined) video.cancelVideoFrameCallback(callback);
    };
  }, [cameraReady, showDiagnostics, stream, videoRef, visionLayout, attempt, session]);

  const tracking = ready && !failed && result?.referenceReady === true;
  const compact = tracking && !scanBlocked;
  return (
    <>
      {result && (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${result.width} ${result.height}`}
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full scale-x-[-1]"
        >
          <VisionKeyHighlights
            result={result}
            layout={layout}
            activePitches={activePitches}
            contacts={contacts}
            enabled={enabled}
          />
          {(DEBUG_FLAGS.visualDebug || devMode) &&
            result.fingertips.filter((tip) => !tip.pressed).map((tip) => (
              <circle
                key={tip.id}
                cx={tip.point.x}
                cy={tip.point.y}
                r="5"
                fill="var(--color-white)"
              />
            ))}
        </svg>
      )}
      <FallingNotesLayer
        homographyRef={homographyRef}
        videoRef={videoRef}
        layout={layout}
      />
      <div
        data-tour="scan"
        className={`absolute bottom-3 left-3 z-30 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 text-xs ${compact ? `ms-pill py-1 pl-3 pr-1 ${showDiagnostics ? "rounded-lg" : ""}` : "right-3 rounded-lg bg-surface px-3 py-2 text-ink"}`}
        data-vision-state={failed ? "error" : ready ? "ready" : "loading"}
      >
        {tracking && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-success" />}
        {!tracking && (
          <button
            type="button"
            className="ms-key shrink-0"
            disabled={!ready || !cameraReady || failed}
            data-tour-run
            onClick={() => pipelineRef.current?.setReference()}
          >
            Scan keyboard
          </button>
        )}
        {failed && (
          <button
            type="button"
            className="ms-key shrink-0"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Reload tracker
          </button>
        )}
        <p data-vision-status className={compact ? "sr-only" : undefined}>{message}</p>
        {tracking && (
          <>
            <span aria-hidden="true">Tracking</span>
            <button
              type="button"
              className={`ms-key shrink-0 ${compact ? "ms-key-glass px-2.5 py-1 text-xs" : ""}`}
              data-tour-run
              onClick={() => pipelineRef.current?.setReference()}
            >
              Scan keyboard
            </button>
          </>
        )}
        {tracking && (
          <button
            type="button"
            aria-expanded={showDiagnostics}
            className="ms-key ms-key-glass shrink-0 px-2.5 py-1 text-xs"
            onClick={() => {
              showDiagnosticsRef.current = !showDiagnostics;
              setShowDiagnostics(!showDiagnostics);
              setLastStrikes([]);
              setRates(null);
            }}
          >
            Strike diagnostics
          </button>
        )}
        {tracking && showDiagnostics && (
          <div className="basis-full space-y-1 pb-1 pr-2 tabular-nums">
            <p>Camera {formatRate(rates?.camera, "FPS")} · Vision {formatRate(rates?.vision, "jobs/s")} · MediaPipe {rates?.landmarkStatus === "ready"
              ? formatRate(rates.landmarks, "jobs/s") : rates?.landmarkStatus ?? "—"}</p>
            <p data-strike-diagnostics>
              {!enabled
                ? "Enable sound and play to see strike velocity."
                : lastStrikes.length === 0
                  ? "Play a note to see its velocity and source."
                  : lastStrikes.map(({ pitch, velocity, source }) =>
                    `${midiToPitch(pitch)} ${Math.round(velocity * 100)}% (${source})`).join(" · ")}
            </p>
          </div>
        )}
        {enabled && activePitches.size > 0 && (
          <p aria-label="Sounding notes" className={devMode ? undefined : "sr-only"}>
            {[...activePitches].map(midiToPitch).join(", ")}
          </p>
        )}
      </div>
    </>
  );
}
