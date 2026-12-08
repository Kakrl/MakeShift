"use client";
import { DEFAULT_METER, DENOMINATORS, MIN_NUMERATOR, MAX_NUMERATOR, isMeter, restoreMeter, formatMeter, type Meter } from "../lib/meter";

import { registerCameraVideo } from "../diagnostics/cameraVideo";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCamera } from "./CameraContext";
import CameraStatusOverlay from "./CameraStatusOverlay";
import PlayAlongBar from "./midi/PlayAlongBar";
import { scorePlayAlongPress, startPlayAlong, stopPlayAlong } from "./midi/playAlong";
import SideNav from "./SideNav";
import Walkthrough from "./tutorial/Walkthrough";
import { isTourStart, resumeAt, type TourStart } from "./tutorial/flows";
import PedalControls from "./PedalControls";
import VolumeControl from "./VolumeControl";
import Popover from "./Popover";
import Image from "next/image";
import Link from "next/link";
import PageTopBar from "./PageTopBar";
import {
  createRecorder,
  type Recording,
  type RecordingState,
} from "./midi/midiUtils";
import { createMetronome } from "./audio/metronome";
import { browserAudio } from "./audio/audioEngine";
import { LiveSession } from "../events/liveSession";
import { loadCalibration } from "../cv/calibration";
import { startingNotes } from "../cv/keyboardLayout";
import { midiToPitch } from "../cv/noteMap";
import { connectPianoConsumers } from "../events/pianoConsumers";
import type { RecordingsLibraryHandle } from "./midi/RecordingsLibraryPanel";
import { readStored, removeStored, writeStored, type StorageAccess } from "../lib/storage";
import { loadKeyboardLayout, saveKeyboardLayout } from "../lib/keyboardSettings";
import { rainbow } from "./rainbow";
import { useDialogFocus } from "./useDialogFocus";
import { isDevMode } from "../debugFlags";
import { demoTake } from "./share/mockShareStore";

const RecordingsLibrary = dynamic(
  () => import("./midi/RecordingsLibraryPanel"),
  { ssr: false, loading: () => <p role="status">Loading recordings…</p> },
);

const MIN_TEMPO = 20;
const MAX_TEMPO = 300;
const SETTINGS_NAME = "playback-settings";
const SETTINGS_VERSION = 1;
type PlaybackSettings = { tempo: number; meter?: unknown };
const DEFAULT_SETTINGS: PlaybackSettings = { tempo: 60 };

// Survives the trip to the calibration page, not a new tab.
const tutorialStorage: StorageAccess = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};
const isTourStartOrNull = (value: unknown): value is TourStart | null => value === null || isTourStart(value);
// A first visit skips the menu; Back still reaches it.
const SETUP_START: TourStart = { flowId: "setup", index: 0 };

function isPlaybackSettings(value: unknown): value is PlaybackSettings {
  if (typeof value !== "object" || value === null) return false;
  const settings = value as Record<string, unknown>;
  return (
    typeof settings.tempo === "number" &&
    Number.isInteger(settings.tempo) &&
    settings.tempo >= MIN_TEMPO &&
    settings.tempo <= MAX_TEMPO
  );
}

const CVOverlayCoordinator = dynamic(
  () => import("./CVOverlayCoordinator"),
  { ssr: false },
);

function RecordIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none">
      <circle cx="11" cy="11" r="7" fill="var(--color-danger)" />
    </svg>
  );
}

function ResumeIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none">
      <path d="M8 5.5v11l8.5-5.5L8 5.5Z" fill="var(--color-info)" stroke="var(--color-info)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none">
      <rect x="6" y="5" width="3.5" height="12" rx="1.25" fill="currentColor" />
      <rect x="12.5" y="5" width="3.5" height="12" rx="1.25" fill="currentColor" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none">
      <rect x="6" y="6" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none">
      <path d="M2.5 6v4h2.5l3.5 3V3L5 6H2.5Z" fill="currentColor" />
      <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.75 3.5a6 6 0 0 1 0 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-ink-muted">
      <path d="m6 15 6-6 6 6" />
    </svg>
  );
}

function MetronomeIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      <path d="M9 3h6l4 18H5L9 3Z" />
      <path d="M12 16 17 6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
      <rect x="2.5" y="6" width="9" height="6.5" rx="1.75" fill="currentColor" />
      <path d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

// A quick "nope" shake: big at first, settling fast.
const SHAKE: Keyframe[] = [
  { transform: "translateX(0)" },
  { transform: "translateX(-7px)" },
  { transform: "translateX(6px)" },
  { transform: "translateX(-4px)" },
  { transform: "translateX(3px)" },
  { transform: "translateX(-1px)" },
  { transform: "translateX(0)" },
];
// Reduced motion: a soft pulse instead of side-to-side movement.
const PULSE: Keyframe[] = [{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }];

/**
 * Sits on top of a locked group of controls. It adds no layout, so nothing
 * moves when calibration unlocks the group. Hovering or pressing it shakes
 * the pill to say "not yet"; the camera card is where calibration starts.
 */
function CalibrateFirstLock({ label, className = "" }: { label: string; className?: string }) {
  const pill = useRef<HTMLSpanElement>(null);
  const shake = () => {
    const el = pill.current;
    if (!el?.animate) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // Restart from rest so repeated hovers and clicks always read clearly.
    el.getAnimations().forEach((animation) => animation.cancel());
    el.animate(reduce ? PULSE : SHAKE, { duration: reduce ? 320 : 420, easing: "ease-out" });
  };
  return (
    <button
      type="button"
      aria-label={label}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") shake(); }}
      onClick={shake}
      className={`group absolute -inset-2 z-10 flex cursor-pointer items-center justify-center rounded-[14px] focus-visible:outline-none ${className}`}
    >
      <span ref={pill} className="ms-lock-pill">
        <LockIcon />
        Calibrate first!
      </span>
    </button>
  );
}

/** A small keyboard with one key held down, used in the onboarding dialogs. */
function KeysIllustration() {
  const whites = [0, 1, 2, 3, 4, 5, 6];
  const blacks = [0, 1, 3, 4, 5];
  // A chord held down: three keys lit in the rainbow colors.
  const HELD: Record<number, string> = { 0: "var(--color-red)", 2: "var(--color-yellow)", 4: "var(--color-blue)" };
  return (
    <svg aria-hidden="true" width="112" height="56" viewBox="0 0 112 56" fill="none">
      <rect x="0.5" y="0.5" width="111" height="55" rx="9.5" fill="var(--color-well)" stroke="var(--color-divider)" />
      {whites.map((i) => (
        <rect
          key={i}
          x={5 + i * 14.6}
          y={HELD[i] ? 6 : 5}
          width="13.2"
          height={HELD[i] ? 45 : 46}
          rx="3"
          fill={HELD[i] ?? "var(--color-white)"}
          stroke={HELD[i] ? "var(--color-ink)" : "var(--color-divider)"}
          strokeOpacity={HELD[i] ? 0.25 : 1}
        />
      ))}
      {blacks.map((i) => (
        <rect key={i} x={14.4 + i * 14.6} y="5" width="8.4" height="27" rx="2.5" fill="var(--color-ink)" />
      ))}
    </svg>
  );
}

export default function Home() {
  const router = useRouter();
  const [session] = useState(() => new LiveSession(browserAudio));
  const [liveStatus, setLiveStatus] = useState(session.status);
  const [activePitches, setActivePitches] = useState<ReadonlySet<number>>(new Set());
  const [recorder] = useState(createRecorder);
  const [pitchError, setPitchError] = useState(false);
  const recordingsLibraryRef = useRef<RecordingsLibraryHandle | null>(null);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  // `?dev=1&demo=take` acts out a finished take once the library is ready,
  // to preview the post-recording save dialog without a sheet (#203).
  const demoTakePending = useRef(true);
  const [showRecordingComplete, setShowRecordingComplete] = useState(false);
  const updateLibraryStatus = useCallback((loaded: boolean) => {
    setLibraryLoaded(loaded);
    if (!loaded || !demoTakePending.current) return;
    demoTakePending.current = false;
    if (!isDevMode() || new URLSearchParams(window.location.search).get("demo") !== "take") return;
    const take = demoTake();
    recordingsLibraryRef.current?.completeTake(take);
    recordingsLibraryRef.current?.reviewTake(take.id);
    setShowRecordingComplete(true);
  }, []);
  // Every finished take is saved at once, then the library asks whether to
  // keep it, so closing the tab mid-question never loses a take. A take the
  // session stopped on its own (hidden tab, error) is kept without asking,
  // so a quick "No" can't delete something the person never chose to stop.
  const completeTake = useCallback((take: Recording, review = true) => {
    recordingsLibraryRef.current?.completeTake(take);
    if (review) recordingsLibraryRef.current?.reviewTake(take.id);
  }, []);

  // ── Tempo & time signature (controlled) ─────────────────────────────────
  const [tempo, setTempo] = useState(DEFAULT_SETTINGS.tempo);
  const [tempoInput, setTempoInput] = useState(String(DEFAULT_SETTINGS.tempo));
  const [tempoError, setTempoError] = useState<string | null>(null);
  const [meter, setMeter] = useState<Meter>(DEFAULT_METER);
  const [numeratorDraft, setNumeratorDraft] = useState("4");
  const [meterError, setMeterError] = useState<string | null>(null);
  const beatsPerMeasure = meter.numerator;
  function commitMeter(denominator = meter.denominator) {
    const next = { numerator: Number(numeratorDraft), denominator };
    if (!numeratorDraft.trim() || !isMeter(next)) {
      setNumeratorDraft(String(meter.numerator));
      setMeterError(`Use an integer from ${MIN_NUMERATOR} to ${MAX_NUMERATOR}. Restored ${formatMeter(meter)}.`);
      return;
    }
    setMeter(next);
    setMeterError(null);
  }

  // ── Metronome ────────────────────────────────────────────────────────────
  const [metronome, setMetronome] = useState(false);
  const [metronomeError, setMetronomeError] = useState<string | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [metronomeController] = useState(createMetronome);
  const metronomeRequestRef = useRef(0);
  const cancelMetronomeRequest = useCallback(() => { metronomeRequestRef.current++; }, []);

  useEffect(() => {
    // Initial defaults must not overwrite preferences before restoration.
    if (!settingsLoaded) return;
    writeStored(SETTINGS_NAME, SETTINGS_VERSION, { tempo, meter });
  }, [settingsLoaded, tempo, meter]);

  // ── Count-in beat (1 → beatsPerMeasure, then recording starts) ──────────
  const [countInBeat, setCountInBeat] = useState<number | null>(null);
  const countInActionRef = useRef<"start" | "resume" | null>(null);
  const playRequestRef = useRef(0);
  const audioPreparingRef = useRef(false);
  const [audioPreparing, setAudioPreparing] = useState(false);

  useEffect(() => () => {
    // Ignore audio initialization that finishes after leaving this page.
    playRequestRef.current += 1;
  }, []);

  // ── Welcome modal (first visit only) ────────────────────────────────────
  const [showWelcome, setShowWelcome] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [firstVisit, setFirstVisit] = useState(false);
  const [tutorialStart, setTutorialStart] = useState<TourStart | null>(null);
  const closeTutorial = useCallback(() => {
    setShowTutorial(false);
    setTutorialStart(null);
  }, []);
  const [showCalibrationIntro, setShowCalibrationIntro] = useState(false);
  const welcomeRef = useRef<HTMLDivElement>(null);
  const calibrationIntroRef = useRef<HTMLDivElement>(null);
  useDialogFocus(welcomeRef, showWelcome, () => setShowWelcome(false));
  useDialogFocus(calibrationIntroRef, showCalibrationIntro, () => setShowCalibrationIntro(false));

  // ── Recording state machine ──────────────────────────────────────────────
  //   countInBeat      → 0 pending, then 1 … beatsPerMeasure, then recording
  //   isRecording      → actively recording (or paused)
  //   isPaused         → recording paused mid-session
  // The recorder owns capture state; this React snapshot triggers UI updates.
  // Reading getState() alone cannot rerender when the mutable recorder changes.
  const [recordingState, setRecordingState] = useState<RecordingState>(() => recorder.getState());
  const isRecording = recordingState !== "stopped";
  const isPaused = recordingState === "paused";
  const canChangePitch = useCallback(() =>
    recorder.getState() === "stopped" && countInActionRef.current === null &&
    !audioPreparingRef.current, [recorder]);

  // ── Export / delete ──────────────────────────────────────────────────────

  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => registerCameraVideo(videoRef.current), []);
  const { stream, cameraReady } = useCamera();
  // Drives the calibration prompt; live readiness stays with the session.
  // null until storage is read, so calibrated users never see the prompt flash.
  const [hasCalibration, setHasCalibration] = useState<boolean | null>(null);
  const [devMode, setDevMode] = useState(false);

  useEffect(() => {
    if (stream && videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const saved = readStored(
        SETTINGS_NAME, SETTINGS_VERSION, DEFAULT_SETTINGS, isPlaybackSettings,
      );
      setTempo(saved.tempo);
      setTempoInput(String(saved.tempo));
      const restored = restoreMeter(saved.meter);
      setMeter(restored);
      setNumeratorDraft(String(restored.numerator));
      setSettingsLoaded(true);
      const dev = isDevMode();
      setDevMode(dev);
      const calibrated = dev || loadCalibration() !== null;
      setHasCalibration(calibrated);
      // Show welcome modal only on the very first visit. Arriving from a
      // share link (`/play/<id>` → `?song=<id>`) opens that song instead; the
      // welcome waits for the next visit rather than stacking under it.
      const url = new URL(window.location.href);
      if (url.searchParams.has("tutorial")) {
        setShowTutorial(true);
        url.searchParams.delete("tutorial");
        window.history.replaceState(window.history.state, "", url);
        try {
          const first = !localStorage.getItem("hasVisited");
          setFirstVisit(first);
          if (first) setTutorialStart(SETUP_START);
          localStorage.setItem("hasVisited", "true");
        } catch { /* Storage blocked. */ }
      }
      const resume = readStored("tutorial-resume", 1, null, isTourStartOrNull, tutorialStorage);
      removeStored("tutorial-resume", 1, tutorialStorage);
      if (resume) {
        setTutorialStart(resumeAt(resume, calibrated));
        setShowTutorial(true);
      }
      const openingSharedSongs = new URLSearchParams(window.location.search).get("song") !== null;
      if (!dev && !openingSharedSongs) try {
        if (!localStorage.getItem("hasVisited")) {
          setShowWelcome(true);
          setFirstVisit(true);
          localStorage.setItem("hasVisited", "true");
        }
      } catch { /* Calibration displays storage recovery separately. */ }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const finishCountIn = useCallback((boundaryMs: number) => {
    const action = countInActionRef.current;
    if (!action) return;
    if (session.status.state !== "playing") {
      metronomeController.stop();
      session.interrupt();
      return;
    }
    setCountInBeat(null);
    session.flushNotes();
    if (action === "resume") recorder.resumeRecording(boundaryMs);
    else recorder.startRecording(tempo, undefined, meter, boundaryMs);
    session.resumeInput();
    setRecordingState(recorder.getState());
    countInActionRef.current = null;
  }, [session, recorder, tempo, meter, metronomeController]);

  useEffect(() => {
    metronomeController.configure({ tempo, beatsPerMeasure, denominator: meter.denominator, audible: metronome }, {
      onCountInBeat: setCountInBeat,
      onCountInComplete: finishCountIn,
      onUnavailable: () => {
        setMetronome(false);
        const countInPending = countInActionRef.current !== null;
        countInActionRef.current = null;
        setCountInBeat(null);
        session.resumeInput();
        setMetronomeError(countInPending
          ? "Count-in audio interrupted. Select Start or Resume recording to retry."
          : "Metronome audio interrupted. Turn it on again to retry.");
      },
    });
  }, [metronomeController, tempo, beatsPerMeasure, meter.denominator, metronome, finishCountIn, session]);

  useEffect(() => {
    metronomeController.setPlaying(metronome || liveStatus.state === "playing", isPaused);
  }, [metronomeController, metronome, liveStatus.state, isPaused]);

  // Playing and recording share readiness, but have independent lifetimes.
  const canPlay = liveStatus.canStart;

  // ── Recording controls ───────────────────────────────────────────────────
  useEffect(() => {
    const disconnectNotes = connectPianoConsumers(session, recorder, setActivePitches);
    const disconnectScoring = session.subscribeNotes(({ event }) => scorePlayAlongPress(event));
    let previousState = session.status.state;
    let previousStartingMidi = session.layout.startingMidi;
    const unsubscribe = session.subscribe(() => {
      const status = session.status;
      setLiveStatus(status);
      if (previousStartingMidi !== session.layout.startingMidi) {
        previousStartingMidi = session.layout.startingMidi;
        pedalClearRef.current?.();
        // Play-along scoring was prepared for the previous playable range.
        stopPlayAlong();
      }
      const changed = previousState !== status.state;
      previousState = status.state;
      if (changed && (status.state === "interrupted" || status.state === "error")) {
        playRequestRef.current++;
        audioPreparingRef.current = false;
        setAudioPreparing(false);
        metronomeController.cancelCountIn();
        countInActionRef.current = null;
        setCountInBeat(null);
        session.flushNotes();
        const take = recorder.stopRecording();
        if (take) completeTake(take, false);
        setRecordingState(recorder.getState());
        setShowRecordingComplete(take !== null);
      }
    });
    const detach = session.attach(canChangePitch);
    const leave = () => {
      cancelMetronomeRequest();
      metronomeController.stop();
      setMetronome(false);
      session.setHidden(true);
    };
    const visibility = () => {
      if (document.hidden) leave();
      else session.setHidden(false);
    };
    const returnToPage = () => {
      if (!document.hidden) session.setHidden(false);
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", returnToPage);
    visibility();
    return () => {
      unsubscribe();
      detach();
      session.flushNotes();
      disconnectNotes();
      disconnectScoring();
      recorder.stopRecording();
      cancelMetronomeRequest();
      metronomeController.close();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", returnToPage);
    };
  }, [session, recorder, completeTake, metronomeController, cancelMetronomeRequest, canChangePitch]);
  useEffect(() => {
    // Apply any pitch preference changed in another tab after this take is over.
    if (canChangePitch()) session.setLayout(loadKeyboardLayout());
  }, [session, canChangePitch, isRecording, countInBeat, audioPreparing]);
  const enableAudio = async (withCountIn = false) => {
    if (!canPlay || audioPreparingRef.current) return false;
    const request = playRequestRef.current;
    audioPreparingRef.current = true;
    setAudioPreparing(true);
    try {
      // Count-in prepares both contexts from the gesture; ordinary playing only needs piano audio.
      const clicksReady = withCountIn ? metronomeController.prepare() : null;
      const prepared = session.status.state === "playing" || await session.prepare();
      const pianoReady = request === playRequestRef.current && prepared &&
        (session.status.state === "playing" || session.play() !== null);
      const clickPrepared = clicksReady === null || await clicksReady;
      if (request !== playRequestRef.current || !pianoReady) return false;
      if (!clickPrepared) {
        setMetronomeError("Count-in audio could not start. Select Start or Resume recording to retry.");
        return false;
      }
      if (withCountIn) setMetronomeError(null);
      return true;
    } finally {
      if (request === playRequestRef.current) {
        audioPreparingRef.current = false;
        setAudioPreparing(false);
      }
    }
  };

  const toggleMetronome = async () => {
    const request = ++metronomeRequestRef.current;
    setMetronomeError(null);
    if (metronome) {
      metronomeController.setAudible(false);
      setMetronome(false);
      return;
    }
    // This click authorizes the separate metronome context, without camera readiness.
    setMetronome(true);
    const ready = await metronomeController.prepare();
    if (request !== metronomeRequestRef.current) return;
    if (!ready) {
      metronomeController.setAudible(false);
      setMetronome(false);
      setMetronomeError("Metronome audio could not start. Turn it on again to retry.");
    }
  };
  // Called from the Play along click, so that gesture can start piano audio.
  const playAlong = async (song: Recording) => {
    if (!await enableAudio()) return session.status.message;
    startPlayAlong(song, session.layout);
    return null;
  };

  const handlePlay = async () => {
    if (audioPreparingRef.current || countInActionRef.current !== null || session.status.state === "starting") return;
    if (isRecording && !isPaused) {
      session.flushNotes();
      recorder.pauseRecording();
      metronomeController.setPlaying(true, true);
      setRecordingState(recorder.getState());
      return;
    }
    if (!canPlay || !libraryLoaded) return;
    countInActionRef.current = isRecording && isPaused ? "resume" : "start";
    const request = ++playRequestRef.current;
    session.pauseInput();
    pedalClearRef.current?.();
    if (request !== playRequestRef.current) return;
    if (!await enableAudio(true) || request !== playRequestRef.current) {
      if (request === playRequestRef.current) {
        countInActionRef.current = null;
        session.resumeInput();
      }
      return;
    }
    if (countInBeat !== null) return; // already counting in
    if (isRecording && isPaused) {
      // Keep the existing take paused until the count-in finishes.
      countInActionRef.current = "resume";
      setCountInBeat(0);
      metronomeController.setPlaying(true, true);
      metronomeController.beginCountIn();
      return;
    }
    // Start fresh, clear previous session and begin count-in
    setRecordingState(recorder.getState());
    setShowRecordingComplete(false);
    countInActionRef.current = "start";
    setCountInBeat(0);
    metronomeController.setPlaying(true);
    metronomeController.beginCountIn();
  };

  const pedalClearRef = useRef<(() => void) | null>(null);
  const handleStop = () => {
    pedalClearRef.current?.();
    metronomeController.cancelCountIn();
    metronomeController.setPlaying(metronome || session.status.state === "playing");
    if (audioPreparingRef.current || session.status.state === "starting") session.stop();
    audioPreparingRef.current = false;
    setAudioPreparing(false);
    session.flushNotes();
    playRequestRef.current += 1;
    countInActionRef.current = null;
    setCountInBeat(null);
    session.resumeInput();
    // An initial count-in has no take; a resume count-in does.
    if (!isRecording) return;
    const recording = recorder.stopRecording();
    if (recording) completeTake(recording);
    setRecordingState(recorder.getState());
    setShowRecordingComplete(recording !== null);
  };


  // ── Tempo input helper ───────────────────────────────────────────────────
  function applyTempo() {
    const text = tempoInput.trim();
    const parsed = Number(text);
    if (text === "" || !Number.isInteger(parsed) || parsed < MIN_TEMPO || parsed > MAX_TEMPO) {
      setTempoInput(String(tempo));
      setTempoError(`Enter a whole number from ${MIN_TEMPO} to ${MAX_TEMPO} BPM. Tempo unchanged.`);
      return;
    }
    setTempo(parsed);
    setTempoInput(String(parsed));
    setTempoError(null);
  }

  function cancelTempoEdit() {
    setTempoInput(String(tempo));
    setTempoError(null);
  }

  const recordLabel = isRecording && !isPaused ? "Pause" : isPaused ? "Resume" : "Record";
  const recordDisabled = !libraryLoaded || !canPlay || countInBeat !== null || audioPreparing || liveStatus.state === "starting";
  const stopDisabled = !isRecording && countInBeat === null && !audioPreparing && liveStatus.state !== "starting";
  const soundDisabled = !canPlay || audioPreparing || liveStatus.state === "starting";
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "KeyA" || event.repeat || event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (soundDisabled || liveStatus.state === "playing") return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable]:not([contenteditable=false])")) return;
      if (document.querySelector('[aria-modal="true"]:not(.ms-tour)')) return;
      event.preventDefault();
      void enableAudio();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });
  // Metronome settings are usable independently once preferences have loaded.
  const settingsLocked = !settingsLoaded || isRecording || countInBeat !== null || audioPreparing;
  const pitchLocked = settingsLocked || liveStatus.state === "starting";
  const { octaves, startingMidi } = session.layout;
  const needsCalibration = hasCalibration === false;
  const openCalibration = () => setShowCalibrationIntro(true);
  // Home CV loops can starve the route transition on slow CPUs (#260).
  const [leavingForCalibration, setLeavingForCalibration] = useState(false);
  const goToCalibration = () => {
    setShowCalibrationIntro(false);
    setLeavingForCalibration(true);
    router.push("/calibration");
  };
  const settingLabel = settingsLocked ? "text-ink-muted" : "text-ink";
  const statusTone =
    liveStatus.state === "error" ? "bg-danger" :
    liveStatus.state === "playing" ? "bg-success" : "bg-control-inactive";

  return (
    <div className="flex-1 bg-surface flex flex-col">
      <PageTopBar>
        <p
          role={liveStatus.state === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 pb-1 text-[13px] leading-5 ${liveStatus.state === "error" ? "text-danger" : "text-ink-muted"}`}
        >
          <span aria-hidden="true" className={`mt-[7px] size-1.5 shrink-0 rounded-full transition-colors duration-200 ${statusTone}`} />
          {liveStatus.message}
          {liveStatus.action === "calibrate" && !devMode && <a href="/calibration" className="shrink-0 underline underline-offset-2">Calibrate</a>}
          {liveStatus.action === "reload" && <button onClick={() => window.location.reload()} className="shrink-0 underline underline-offset-2">Reload tracker</button>}
        </p>
      </PageTopBar>
      <div aria-live="polite" className="sr-only">
        {countInBeat !== null ? "Count-in started. Piano paused. Select Stop to cancel." : isPaused ? "Recording paused" : isRecording ? "Recording started" : showRecordingComplete ? "Recording complete" : ""}
      </div>

      {/* ── Welcome Modal (first visit) ─────────────────────────────────────── */}
      {showWelcome && (
        <div
          ref={welcomeRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-title"
          aria-describedby="welcome-subhead welcome-camera"
          className="ms-welcome fixed inset-0 z-50 flex overflow-y-auto bg-surface px-6 py-10 focus:outline-none"
        >
          <div className="m-auto flex w-full max-w-[880px] flex-col items-center text-center">
            <h2 id="welcome-title" className="ms-rise flex w-full flex-col items-center gap-4 font-display text-[clamp(30px,4.6vw,52px)] font-bold leading-none tracking-tight text-ink">
              Welcome to{" "}
              <Image
                src="/makeshift-logo.svg"
                alt="MakeShift"
                width={409}
                height={76}
                priority
                className="h-auto w-full max-w-[680px] select-none"
                draggable={false}
              />
            </h2>
            <p id="welcome-subhead" className="ms-rise mt-4 text-[clamp(20px,2.6vw,30px)] leading-snug text-ink-muted [--i:1]">
              Your paper piano.
            </p>
            <div className="ms-rise mt-10 flex w-full max-w-[400px] flex-col gap-3 [--i:2] sm:flex-row">
              <button
                onClick={() => { setShowWelcome(false); setTutorialStart(SETUP_START); setShowTutorial(true); }}
                className="ms-key ms-key-primary flex-1 py-3.5 text-[18px]"
              >
                Go to Tutorial
              </button>
              <button onClick={() => setShowWelcome(false)} className="ms-key flex-1 py-3.5 text-[18px]">
                Skip
              </button>
            </div>
            <p id="welcome-camera" className="ms-rise mt-8 text-[16px] leading-relaxed text-ink-muted [--i:3]">
              Allow camera access when your browser asks.
            </p>
          </div>
        </div>
      )}

      {showTutorial && (
        <Walkthrough
          firstVisit={firstVisit}
          ready={{
            calibration: hasCalibration === true,
            scan: devMode || liveStatus.canStart,
            sound: devMode || liveStatus.state === "playing",
          }}
          start={tutorialStart}
          onCalibrate={devMode ? undefined : (at) => {
            writeStored("tutorial-resume", 1, at, tutorialStorage);
            goToCalibration();
          }}
          onTurnOnSound={() => {
            if (!soundDisabled && liveStatus.state !== "playing") void enableAudio();
          }}
          onClose={closeTutorial}
        />
      )}

      {/* ── Calibration Intro Modal ─────────────────────────────────────────── */}
      {showCalibrationIntro && (
        <div
          className="ms-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setShowCalibrationIntro(false)}
        >
          <div
            ref={calibrationIntroRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="calibration-intro-title"
            className="ms-dialog w-[520px] max-w-full max-h-[90dvh] overflow-y-auto focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 sm:px-8 pt-8 pb-6">
              <h2 id="calibration-intro-title" className="font-display text-[24px] sm:text-[28px] font-bold leading-tight tracking-tight text-ink">Before you begin</h2>
              <p className="mt-3 text-[15px] text-ink-muted leading-relaxed">
                Grab your paper piano and find a bright spot.
              </p>
            </div>
            <ol className="ms-well mx-4 sm:mx-6 p-4 flex flex-col gap-3">
              {[
                "Pick your keyboard",
                "Check the lighting",
                "Capture the empty keyboard",
              ].map((text, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className={`ms-step size-6 text-[12px] ${rainbow(i).fill}`}>{i + 1}</span>
                  <span className="text-[15px] text-ink leading-relaxed">{text}</span>
                </li>
              ))}
            </ol>
            <div className="px-6 sm:px-8 pt-6 pb-7 flex gap-3 justify-end">
              <button
                onClick={goToCalibration}
                className="ms-key ms-key-ghost px-5"
              >
                Skip
              </button>
              <button
                onClick={goToCalibration}
                className="ms-key ms-key-primary px-6 py-3"
              >
                Begin calibration
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="ms-stage-row flex flex-col lg:flex-row pl-(--gutter-l) pr-(--gutter-r)">
        <div className="w-full min-w-0 lg:w-auto lg:flex-1">
          {/* Keep the camera sized like the calibration and about pages. */}
          <div data-tour="camera" className="ms-stage w-full aspect-video bg-surface-dark relative overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
            />
            {!leavingForCalibration && (
              <CVOverlayCoordinator
                showControls={!needsCalibration}
                session={session}
                videoRef={videoRef}
                enabled={canPlay && liveStatus.state === "playing"}
                activePitches={activePitches}
              />
            )}
            <CameraStatusOverlay />
            <PlayAlongBar layout={session.layout} />
            {devMode && <p className="ms-pill absolute top-3 right-3 z-30 py-1.5 px-3 text-[12px] font-semibold">Dev mode: calibration skipped</p>}

            {/* Calibrate-first call to action: the first thing to do on this page */}
            {needsCalibration && cameraReady && !showTutorial && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-3 pointer-events-none">
                <section
                  aria-labelledby="calibrate-first-title"
                  className="ms-dialog pointer-events-auto flex max-w-[440px] flex-col items-center gap-2 px-6 py-4 sm:px-9 sm:py-7 text-center"
                >
                  <div className="hidden sm:block mb-1"><KeysIllustration /></div>
                  <h2 id="calibrate-first-title" className="text-[24px] sm:text-[34px] font-bold leading-tight tracking-[-0.01em] text-ink">
                    Calibrate first!
                  </h2>
                  <p className="hidden sm:block text-[15px] leading-relaxed text-ink-muted">
                    Show MakeShift your paper piano. Then you can play!
                  </p>
                  <button onClick={openCalibration} className="ms-key ms-key-primary mt-2 px-7">
                    Start calibration
                  </button>
                </section>
              </div>
            )}

            {/* Live recording indicator */}
            {isRecording && (
              <div aria-hidden="true" className="ms-pill absolute top-3 left-3 z-30 py-1.5 pl-3 pr-3.5 text-[12px] font-semibold tracking-[0.08em]">
                <span className={`size-2 rounded-full ${isPaused ? "bg-ink-inverse-muted" : "bg-danger ms-rec-dot"}`} />
                {isPaused ? "PAUSED" : "REC"}
              </div>
            )}

            {/* Count-in overlay, one measure of beats before recording */}
            {countInBeat !== null && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-dark/60 z-40 pointer-events-none">
                <p className="text-white">Piano paused for count-in · Stop to cancel</p>
                {countInBeat > 0 && <span
                  key={countInBeat}
                  className="ms-beat font-display text-white font-bold leading-none tabular-nums"
                  style={{ fontSize: "clamp(80px,20vw,160px)", animationDuration: `${Math.min(120, 120000 / (tempo * meter.denominator))}ms` }}
                >
                  {countInBeat}
                </span>}
                <div className="flex flex-wrap justify-center max-w-[240px] items-center gap-2.5 mt-6">
                  {Array.from({ length: beatsPerMeasure }, (_, i) => (
                    <div
                      key={i}
                      style={{ transitionDuration: `${Math.min(120, 120000 / (tempo * meter.denominator))}ms` }}
                      className={`size-2.5 rounded-full transition-[transform,background-color] duration-150 ease-out ${i + 1 <= countInBeat ? rainbow(i).fill : "bg-white/30"} ${i + 1 === countInBeat ? "scale-[1.4]" : ""}`}
                    />
                  ))}
                </div>
              </div>
            )}

          </div>
          <div className="relative flex flex-wrap items-center justify-center gap-x-3 gap-y-3 py-3 lg:justify-between">
            <div className="flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-3 sm:w-auto">
              <div className="relative flex flex-wrap items-center justify-center gap-x-2 gap-y-3 max-sm:w-full">
              <div data-tour="sound" className="ms-split max-sm:w-full max-sm:justify-center">
                {liveStatus.state === "playing" ? null : (
                  <button
                    onClick={() => enableAudio()}
                    disabled={soundDisabled}
                    aria-label="Turn on sound"
                    aria-keyshortcuts="A"
                    className="ms-key ms-transport-key"
                  >
                    <SpeakerIcon />
                    Turn on sound
                    <kbd aria-hidden="true" className="ms-pedal-kbd">A</kbd>
                  </button>
                )}
                <Popover
                  label="Sound"
                  disabled={needsCalibration}
                  triggerLabel={liveStatus.state === "playing" ? "Sound on, volume" : "Volume"}
                  triggerClassName={`ms-key ms-transport-key ${liveStatus.state === "playing" ? "" : "px-2.5"}`}
                  trigger={liveStatus.state === "playing"
                    ? <><SpeakerIcon /><span aria-hidden="true" className="size-1.5 rounded-full bg-success" />Sound on<ChevronIcon /></>
                    : <ChevronIcon />}
                >
                  <VolumeControl className="w-[240px]" />
                  <Link href="/audio" className="mt-3 inline-block text-[14px] text-ink-muted underline underline-offset-2">Test sound</Link>
                </Popover>
              </div>

              <span aria-hidden="true" className="mx-1.5 hidden h-8 w-px bg-divider sm:block" />

              <div className="relative flex gap-2">
                <button
                  data-tour="record"
                  onClick={handlePlay}
                  aria-label={isRecording && !isPaused ? "Pause recording" : isPaused ? "Resume recording" : "Start recording"}
                  disabled={recordDisabled}
                  className={`ms-key ms-transport-key min-w-[108px] ${isRecording && !isPaused ? "ms-key-live" : ""} ${isPaused ? "text-info" : ""}`}
                >
                  {isRecording && !isPaused
                    ? <PauseIcon />
                    : isPaused ? <ResumeIcon /> : <RecordIcon />}
                  {recordLabel}
                </button>
                <button
                  data-tour="stop"
                  onClick={handleStop}
                  aria-label="Stop recording"
                  disabled={stopDisabled}
                  className="ms-key ms-transport-key"
                >
                  <StopIcon />
                  Stop
                </button>
              </div>
              {needsCalibration && !showTutorial && (
                <CalibrateFirstLock label="Calibrate first to play" />
              )}
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="lowest-c" className="ms-label">Lowest C</label>
                <select id="lowest-c" className="ms-input w-auto py-1.5" value={startingMidi}
                  disabled={pitchLocked} onChange={(event) => {
                    if (!canChangePitch()) return;
                    const layout = loadKeyboardLayout();
                    setPitchError(!saveKeyboardLayout({ ...layout, startingMidi: Number(event.target.value) }).ok);
                  }}>
                  {startingNotes(octaves).map((note) => <option key={note} value={note}>{midiToPitch(note)}</option>)}
                </select>
              </div>

              <Popover
                label="Metronome"
                align="end"
                triggerLabel={`Metronome: ${metronome ? "on" : "off"}, ${tempo} BPM, ${formatMeter(meter)}`}
                triggerClassName="ms-key ms-transport-key tabular-nums"
                trigger={<><MetronomeIcon /><span aria-hidden="true" className={`size-1.5 rounded-full ${metronome ? "bg-success" : "bg-control-inactive"}`} />{tempo} · {formatMeter(meter)}<ChevronIcon /></>}
              >
                <div className="flex w-[240px] flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="metronome" className={`ms-label transition-colors ${settingLabel}`}>Metronome</label>
                    <button
                      id="metronome"
                      type="button"
                      role="switch"
                      onClick={toggleMetronome}
                      disabled={settingsLocked}
                      aria-checked={metronome}
                      className="ms-switch"
                    >
                      <span />
                    </button>
                  </div>
                  {/* Tempo */}
                  <div className="flex flex-col gap-2">
                    <label htmlFor="set-tempo" className={`ms-label transition-colors ${settingLabel}`}>Tempo</label>
                    <div className="relative">
                      <input
                        id="set-tempo"
                        type="number"
                        min={MIN_TEMPO}
                        max={MAX_TEMPO}
                        disabled={settingsLocked}
                        step={1}
                        value={tempoInput}
                        onChange={(event) => {
                          setTempoInput(event.target.value);
                          setTempoError(null);
                        }}
                        onBlur={applyTempo}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            applyTempo();
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelTempoEdit();
                          }
                        }}
                        aria-invalid={tempoError !== null}
                        aria-describedby={tempoError ? "tempo-error" : undefined}
                        className="ms-input w-full pr-12 tabular-nums"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[12px] font-medium text-ink-muted">BPM</span>
                    </div>
                    {tempoError && <p id="tempo-error" role="alert">{tempoError}</p>}
                  </div>

                  {/* Time Signature */}
                  <div className="flex flex-col gap-2">
                    <label htmlFor="time-signature" className={`ms-label transition-colors ${settingLabel}`}>Time signature</label>
                    <div className="flex items-center gap-2">
                      <input id="time-signature" type="number" min={MIN_NUMERATOR} max={MAX_NUMERATOR} step={1}
                        aria-label="Time signature numerator" disabled={settingsLocked} value={numeratorDraft}
                        onChange={(e) => { setNumeratorDraft(e.target.value); setMeterError(null); }}
                        onBlur={() => commitMeter()} onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); commitMeter(); }
                          if (e.key === "Escape") { setNumeratorDraft(String(meter.numerator)); setMeterError(null); }
                        }} aria-invalid={meterError !== null} aria-describedby={[settingsLocked && settingsLoaded ? "meter-help" : "", meterError ? "meter-error" : ""].filter(Boolean).join(" ") || undefined}
                        className="ms-input w-full min-w-0" />
                      <span aria-hidden="true">/</span>
                      <div className="relative w-full min-w-0">
                        <select aria-label="Time signature denominator" disabled={settingsLocked}
                          value={meter.denominator} onChange={(e) => commitMeter(Number(e.target.value))}
                          className="ms-input w-full min-w-0 pr-8">
                          {DENOMINATORS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"><path d="m6 9 6 6 6-6" /></svg>
                      </div>
                    </div>
                    {settingsLocked && settingsLoaded && <p id="meter-help" className="text-sm text-ink-muted">Stop to edit.</p>}
                    {meterError && <p id="meter-error" role="alert">{meterError}</p>}
                  </div>
                  <p className="text-[13px] text-ink-muted">Count-in and recordings use this tempo.</p>
                </div>
              </Popover>
            </div>
            <PedalControls locked={needsCalibration} active={liveStatus.state === "playing" && countInBeat === null && !audioPreparing} clearRef={pedalClearRef} onTransition={state => { session.flushNotes(); recorder.pedals(state); }} onHelp={() => { setTutorialStart({ flowId: "pedals", index: 0 }); setShowTutorial(true); }} />
            {pitchError && <p role="alert" className="w-full text-[14px] text-danger">Could not save the starting note. Enable browser storage and retry.</p>}
            {metronomeError && <p role="alert" className="w-full text-center text-[14px] text-danger lg:text-left">{metronomeError}</p>}
          </div>
        </div>

        {/* Right sidebar (below the camera under lg) */}
        <SideNav onCalibrationClick={() => setShowCalibrationIntro(true)} onTutorialClick={() => setShowTutorial(true)} calibrationDisabled={devMode} showPianoSheetDownload>
          <div className="mt-6 lg:mt-[42px] lg:pl-[43px]">
            <RecordingsLibrary ref={recordingsLibraryRef} onStatusChange={updateLibraryStatus} onPlayAlong={playAlong} />
          </div>
        </SideNav>
      </div>

    </div>
  );
}
