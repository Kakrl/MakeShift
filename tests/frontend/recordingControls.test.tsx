import { JSDOM } from "jsdom";
import { act, createElement, StrictMode, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Recorder, Recording } from "../../frontend/src/app/midi/midiUtils";

// These cases advance tens of seconds of simulated video/React updates. Allow
// enough wall time on busy machines without changing any simulated deadlines.
vi.setConfig({ testTimeout: 20_000 });

const fixtures = vi.hoisted(() => ({
  invalidate: null as null | (() => void),
  keys: null as null | ((keys: number[]) => void),
  keyVelocities: new Map<number, number>(),
  initializeAudio: vi.fn(async () => {}),
  prepareClicks: vi.fn(async () => true),
  deferredClickMessages: null as null | (() => void)[],
  deferredClickFrames: null as null | (() => void)[],
  recorder: null as Recorder | null,
  interruptClicks: null as null | (() => void),
  resetClicks: null as null | (() => void),
  clicks: vi.fn(), silenceClicks: vi.fn(), closeClicks: vi.fn(),
  takes: [] as Recording[],
  download: vi.fn(),
  missNextDetection: false,
  markerShift: 0,
  cameraDevice: "camera-1",
  camera: { stream: { getVideoTracks: () => [{ readyState: "live", getSettings: () => ({ deviceId: fixtures.cameraDevice }) }] }, cameraReady: true },
}));
vi.mock("../../frontend/src/app/audio/metronome", async original => {
  const actual = await original<typeof import("../../frontend/src/app/audio/metronome")>();
  const { createSimulatedMetronome } = await import("./simulatedMetronome");
  return { ...actual, createMetronome: () => {
    const controller = createSimulatedMetronome({
      prepare: fixtures.prepareClicks, click: fixtures.clicks,
      deliver: notification => {
        if (fixtures.deferredClickMessages) fixtures.deferredClickMessages.push(notification);
        else notification();
      },
      deliverFrame: notification => {
        if (fixtures.deferredClickFrames) fixtures.deferredClickFrames.push(notification);
        else notification();
      },
      silence: fixtures.silenceClicks, close: fixtures.closeClicks,
    }, actual.createMetronome);
    fixtures.resetClicks = controller.close;
    return { ...controller, configure(...args: Parameters<typeof controller.configure>) {
      fixtures.interruptClicks = () => {
        controller.stop();
        args[1].onUnavailable();
      };
      controller.configure(...args);
    } };
  } };
});
// Supply complete synthetic Vision snapshots; sensing and scheduling have separate tests.
vi.mock("../../frontend/src/cv/visionCameraPipeline", async () => {
  const { recordingVisionFixture } = await import("./visionFrameFixture");
  return { VisionCameraPipeline: recordingVisionFixture(fixtures) };
});
vi.mock("../../frontend/src/app/CameraContext", () => ({
  useCamera: () => fixtures.camera,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../frontend/src/app/audio/audioEngine", () => ({
  browserAudio: {
    initialize: fixtures.initializeAudio,
    resumeAfterBackground: async () => true,
    status: "ready",
    subscribeInvalidation: (listener: () => void) => {
      fixtures.invalidate = listener;
      return () => { fixtures.invalidate = null; };
    },
    noteOn: vi.fn(() => ({ session: 1, press: 1 })),
    noteOff: vi.fn(() => true),
    pauseInput: vi.fn(),
    setVolume: vi.fn(),
    resumeInput: vi.fn(),
    releaseAll: vi.fn(),
  },
}));
vi.mock("../../frontend/src/app/midi/midiUtils", async (original) => {
  const actual = await original<typeof import("../../frontend/src/app/midi/midiUtils")>();
  return {
    ...actual,
    downloadMidi: fixtures.download,
    createRecorder: () => {
      const recorder = actual.createRecorder();
      fixtures.recorder = recorder;
      const stop = recorder.stopRecording;
      recorder.stopRecording = () => {
        const take = stop();
        if (take) fixtures.takes.push(take);
        return take;
      };
      return recorder;
    },
  };
});
vi.mock("next/dynamic", async () => {
  const { default: LibraryPanel } = await import("../../frontend/src/app/midi/RecordingsLibraryPanel");
  return {
    default: (loader: () => unknown) => {
      const source = loader.toString();
      if (source.includes("RecordingsLibraryPanel")) return LibraryPanel;
      if (source.includes("CVOverlayCoordinator")) {
        return function CoordinatorFixture(props: ComponentProps<typeof Coordinator>) {
          return createElement(Coordinator, props);
        };
      }
      return function UnusedOverlay() { return null; };
    },
  };
});

import { browserAudio } from "../../frontend/src/app/audio/audioEngine";
import Home from "../../frontend/src/app/page";
import Coordinator from "../../frontend/src/app/CVOverlayCoordinator";
import { loadKeyboardLayout, saveKeyboardLayout } from "../../frontend/src/lib/keyboardSettings";
import { getPlayAlong } from "../../frontend/src/app/midi/playAlong";

let root: Root;
let host: HTMLDivElement;
let now: number;
let animationFrame: FrameRequestCallback | undefined;
let dom: JSDOM;
let currentKeys: number[] = [];

beforeEach(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost", pretendToBeVisual: true });
  for (const name of ["window", "self", "document", "localStorage", "HTMLCanvasElement", "HTMLVideoElement", "getComputedStyle"]) {
    vi.stubGlobal(name, Reflect.get(dom.window, name));
  }
  vi.useFakeTimers();
  vi.clearAllMocks();
  now = 1000;
  fixtures.deferredClickMessages = null;
  fixtures.deferredClickFrames = null;
  fixtures.recorder = null;
  currentKeys = [];
  fixtures.keyVelocities.clear();
  fixtures.takes.length = 0;
  fixtures.missNextDetection = false;
  fixtures.markerShift = 0;
  fixtures.cameraDevice = "camera-1";
  fixtures.camera.cameraReady = true;
  fixtures.initializeAudio.mockImplementation(async () => {});
  fixtures.prepareClicks.mockResolvedValue(true);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    animationFrame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const contextMethods = ["clearRect", "drawImage", "beginPath", "moveTo",
    "lineTo", "closePath", "fill", "stroke", "fillText", "fillRect",
    "strokeRect", "putImageData", "save", "restore", "scale", "setLineDash"];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement) {
      return Object.assign(
        Object.fromEntries(contextMethods.map((name) => [name, vi.fn()])),
        { canvas: this },
      ) as unknown as CanvasRenderingContext2D;
    },
  );
  for (const [name, value] of Object.entries({ readyState: 4, videoWidth: 1000, videoHeight: 1000 })) {
    vi.spyOn(HTMLVideoElement.prototype, name as "readyState", "get").mockReturnValue(value);
  }
  vi.spyOn(console, "log").mockImplementation(() => {});
  localStorage.setItem("makeshift.calibration.v2", JSON.stringify({
    version: 2, coordinates: "unmirrored-frame-pixels/marker-unit-square", sheet: "aruco-0-3-white-keys-v1",
    camera: { deviceId: "camera-1", width: 1000, height: 1000, facingMode: "" },
    layout: { octaves: 1, startingMidi: 48, whiteKeys: 8 },
    corners: [{ x: 100, y: 100 }, { x: 900, y: 100 }, { x: 900, y: 900 }, { x: 100, y: 900 }],
    detector: "vision-reference-v1",
  }));
  // Explicit tempo keeps lifecycle timing independent of the user default.
  localStorage.setItem("makeshift:playback-settings:v1", JSON.stringify({ tempo: 120, metronome: true }));
  localStorage.setItem("hasVisited", "true");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Home />));
  await advance(0);
  // Click audio starts off; individual metronome cases explicitly enable it.
  const metronome = host.querySelector<HTMLButtonElement>('button#metronome[role="switch"]');
  if (!metronome) throw new Error("Metronome control missing");
  expect(metronome.getAttribute("aria-checked")).toBe("false");
  await keys();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
  dom.window.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function soundAvailable(): boolean {
  const sound = [...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound");
  return sound !== undefined && !sound.disabled;
}

function metronomeSwitch(): HTMLButtonElement {
  const result = host.querySelector<HTMLButtonElement>('button#metronome[role="switch"]');
  if (!result) throw new Error("Missing metronome switch");
  return result;
}

function button(label: string): HTMLButtonElement {
  const result = host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
    ?? [...host.querySelectorAll("button")].find(button => button.textContent?.trim() === label);
  if (!result) throw new Error(`Missing button: ${label}`);
  return result;
}

async function click(target: HTMLButtonElement) {
  await act(async () => target.click());
}

async function advance(ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += 100) {
    const step = Math.min(100, ms - elapsed);
    now += step;
    await act(async () => fixtures.keys?.(currentKeys));
    await frame();
    await act(async () => { await vi.advanceTimersByTimeAsync(step); });
  }
  if (ms === 0) await act(async () => { await vi.advanceTimersByTimeAsync(0); });
}

async function countIn() {
  for (let i = 0; i < 4; i++) await advance(500);
}

async function frame() {
  await act(async () => animationFrame?.(now));
}

async function keys(...xs: number[]) {
  currentKeys = xs;
  await act(async () => fixtures.keys?.(currentKeys));
  await frame();
  // Repeated identical snapshots must hold keys without retriggering.
  await act(async () => fixtures.keys?.(currentKeys));
  await frame();
}

async function start() {
  await click(button("Start recording"));
  await countIn();
  expect(button("Pause recording").disabled).toBe(false);
}

const lowestC = () => host.querySelector<HTMLSelectElement>("#lowest-c")!;
async function chooseStartingNote(midi: number) {
  await act(async () => {
    const select = lowestC();
    select.value = String(midi);
    select.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
}

it("changes Lowest C on Home with existing calibration and records the new pitches", async () => {
  const calibration = localStorage.getItem("makeshift.calibration.v2");
  await click(button("Turn on sound"));
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenLastCalledWith(48, 0.45);
  await chooseStartingNote(60);
  expect(lowestC().value).toBe("60");
  expect(localStorage.getItem("makeshift.calibration.v2")).toBe(calibration);
  expect(browserAudio.pauseInput).toHaveBeenCalledTimes(1);
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(1);
  await keys();
  await keys(1);
  await advance(0);
  expect(browserAudio.noteOn).toHaveBeenLastCalledWith(61, 0.45);
  expect(host.querySelector('[aria-label="Sounding notes"]')?.textContent).toContain("C#4");
  expect(fixtures.initializeAudio).toHaveBeenCalledTimes(1);
  await keys();

  await start();
  await keys(0);
  await advance(100);
  await click(button("Stop recording"));
  expect(fixtures.takes.at(-1)?.notes[0]).toMatchObject({ pitch: "C4", durationMs: 100 });
  await chooseStartingNote(72);
  expect(fixtures.takes.at(-1)?.notes[0].pitch).toBe("C4");
});

it("locks Lowest C through count-in, recording and pause and defers another tab's preference", async () => {
  await click(button("Start recording"));
  expect(lowestC().disabled).toBe(true);
  await chooseStartingNote(60);
  expect(loadKeyboardLayout().startingMidi).toBe(48);
  await countIn();
  expect(lowestC().disabled).toBe(true);
  await keys(0);
  await advance(100);
  await click(button("Pause recording"));
  expect(lowestC().disabled).toBe(true);
  await act(async () => {
    localStorage.setItem("makeshift:keyboard-layout:v1", JSON.stringify({
      ...loadKeyboardLayout(), startingMidi: 60,
    }));
    window.dispatchEvent(new window.StorageEvent("storage", { key: "makeshift:keyboard-layout:v1" }));
  });
  expect(lowestC().value).toBe("48");
  await click(button("Resume recording"));
  expect(lowestC().disabled).toBe(true);
  await click(button("Stop recording"));
  expect(lowestC().disabled).toBe(false);
  expect(lowestC().value).toBe("60");
  expect(fixtures.takes.at(-1)?.notes[0].pitch).toBe("C3");
});

it("uses one recovery announcement and preserves calibrated/current alignment through displacement, misses and restoration", async () => {
  const enable = [...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!;
  await click(enable);
  await keys(0);
  const saved = localStorage.getItem("makeshift.calibration.v2");
  fixtures.markerShift = 20;
  await advance(10_000);
  const status = host.querySelector('[role="status"]')!;
  expect(status.textContent).toContain("sheet or camera may have moved");
  expect(host.textContent).not.toContain("Saved data is checked before playing");
  expect(soundAvailable()).toBe(false);
  expect(host.querySelector('a[href="/calibration"]')?.textContent).toBe("Calibrate");
  expect(host.textContent).toContain("Calibrated position (solid)");
  expect(host.textContent).toContain("Current position unavailable");
  expect(browserAudio.releaseAll).toHaveBeenCalled();
  expect(localStorage.getItem("makeshift.calibration.v2")).toBe(saved);
  fixtures.missNextDetection = true;
  await advance(10_000);
  expect(host.textContent).toContain("Current position unavailable");
  fixtures.markerShift = 0;
  await advance(10_000);
  expect(status.textContent).toContain("Select Turn on sound");
  expect(status.textContent).not.toMatch(/calibrat/i);
  expect(soundAvailable()).toBe(true);
  expect(host.querySelector('a[href="/calibration"]')).toBeNull();
});

it("offers audio recovery without recalibration and names camera changes without alleging sheet movement", async () => {
  const enable = [...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!;
  await click(enable);
  await act(async () => fixtures.invalidate?.());
  expect(host.querySelector('[role="status"]')?.textContent).toContain("Audio interrupted");
  expect(host.querySelector('a[href="/calibration"]')).toBeNull();
  expect(soundAvailable()).toBe(true);
  fixtures.cameraDevice = "camera-2";
  await frame();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("camera changed");
  expect(host.querySelector('[role="status"]')?.textContent).not.toContain("moved");
  expect(host.textContent).not.toContain("Sheet-reference alignment");
  expect(soundAvailable()).toBe(false);
});

it("announces temporary tracking pause and explicit audio recovery without calibration advice", async () => {
  const enable = [...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!;
  await click(enable);
  await keys(0);
  await act(async () => { now += 600; await vi.advanceTimersByTimeAsync(600); });
  expect(host.querySelector('[role="status"]')?.textContent).toContain("Tracking paused");
  expect(host.querySelector('a[href="/calibration"]')).toBeNull();
  expect(soundAvailable()).toBe(false);
  const calls = vi.mocked(browserAudio.noteOn).mock.calls.length;
  await keys(0);
  expect(host.querySelector('[role="status"]')?.textContent).toContain("Select Turn on sound");
  expect(host.querySelector('a[href="/calibration"]')).toBeNull();
  expect(soundAvailable()).toBe(true);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(calls);
});

it("dispatches a chord and release/repress before React commits the Vision snapshot", async () => {
  await start();
  const chord = [0, 4];
  vi.mocked(browserAudio.noteOn).mockClear();
  vi.mocked(browserAudio.noteOff).mockClear();
  await act(async () => {
    fixtures.keys?.(chord);
    fixtures.keys?.(chord);
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(2);
    expect(browserAudio.noteOn).toHaveBeenNthCalledWith(1, 48, 0.45);
    expect(browserAudio.noteOn).toHaveBeenNthCalledWith(2, 52, 0.45);
    fixtures.keys?.(chord);
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(2);
    now += 40;
    fixtures.keys?.([]);
    expect(browserAudio.noteOff).toHaveBeenCalledTimes(2);
    fixtures.keys?.(chord);
    fixtures.keys?.(chord);
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(4);
  });
  await advance(60);
  await click(button("Stop recording"));
  expect(fixtures.takes.at(-1)!.notes).toEqual([
    { pitch: "C3", velocity: 45, startMs: 0, durationMs: 40 },
    { pitch: "E3", velocity: 45, startMs: 0, durationMs: 40 },
    { pitch: "C3", velocity: 45, startMs: 40, durationMs: 60 },
    { pitch: "E3", velocity: 45, startMs: 40, durationMs: 60 },
  ]);
});

it("accepts a black-key offset from the Vision snapshot", async () => {
  await start();
  vi.mocked(browserAudio.noteOn).mockClear();
  vi.mocked(browserAudio.noteOff).mockClear();

  await keys(1); // Synthetic C# offset.
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(1);
  expect(browserAudio.noteOn).toHaveBeenCalledWith(49, 0.45);
  await advance(0);
  expect(host.querySelector('[data-key-midi="49"][data-key-active="true"]')?.getAttribute("fill"))
    .toBe("var(--color-blue)");
  expect(host.querySelector('[data-key-midi="49"]')?.getAttribute("points"))
    .not.toBe(host.querySelector('[data-key-target="49"]')?.getAttribute("points"));
  expect(host.querySelector('[data-key-hatch="49"]')?.getAttribute("d")).toMatch(/^M.+L/);
  expect(host.querySelector('[data-key-contact="49"]')?.getAttribute("fill"))
    .toBe("var(--color-yellow)");
  expect(host.querySelector('[data-key-kind="white"][data-key-active="true"]')).toBeNull();

  await keys(); await advance(0);
  expect(browserAudio.noteOff).toHaveBeenCalledTimes(1);
  expect(host.querySelector('[data-key-active="true"]')).toBeNull();
  expect(host.querySelector('[data-key-contact]')).toBeNull();
});

it("switches the output when the Vision key snapshot changes", async () => {
  await start();
  vi.mocked(browserAudio.noteOn).mockClear();
  vi.mocked(browserAudio.noteOff).mockClear();

  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalledWith(48, 0.45);
  now += 20;
  await keys(4);

  expect(browserAudio.noteOff).toHaveBeenCalledTimes(1);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(2);
  expect(vi.mocked(browserAudio.noteOn).mock.calls[1][0]).toBe(52);
});

it("deduplicates a Vision key snapshot and holds until the key disappears", async () => {
  await start();
  vi.mocked(browserAudio.noteOn).mockClear();
  vi.mocked(browserAudio.noteOff).mockClear();

  await keys(0, 0);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(1);
  expect(browserAudio.noteOn).toHaveBeenCalledWith(48, 0.45);

  await keys(0);
  expect(browserAudio.noteOff).not.toHaveBeenCalled();

  await keys();
  expect(browserAudio.noteOff).toHaveBeenCalledTimes(1);
});

it("uses measured onset velocity for audio and MIDI and preserves the original held note", async () => {
  await start();
  fixtures.keyVelocities.set(0, 0.3);
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalledExactlyOnceWith(48, 0.3);
  fixtures.keyVelocities.set(0, 0.95);
  fixtures.keyVelocities.set(4, 0.85);
  await keys(0, 4);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(2);
  expect(browserAudio.noteOn).toHaveBeenLastCalledWith(52, 0.85);
  expect(browserAudio.noteOff).not.toHaveBeenCalled();
  await advance(40);
  await keys();
  await click(button("Stop recording"));
  expect(fixtures.takes.at(-1)!.notes.map(note => note.velocity)).toEqual([30, 85]);
});

it.each([2, 3])("uses %i-octave live geometry, shifted notes and feedback after recalibration", async (octaves) => {
  await start();
  await keys(0);
  await advance(100);
  const oldCalibration = JSON.parse(localStorage.getItem("makeshift.calibration.v2")!);
  const layout = { octaves, startingMidi: 60, whiteKeys: octaves * 7 + 1, paperOctaves: octaves };
  await act(async () => {
    expect(saveKeyboardLayout(layout).ok).toBe(true);
    // Release happens in the store callback before any new marker scan.
    expect(browserAudio.releaseAll).toHaveBeenCalled();
  });
  expect(fixtures.takes.at(-1)?.notes[0]).toMatchObject({ pitch: "C3", durationMs: 100 });
  const enable = [...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!;
  expect(soundAvailable()).toBe(false);
  localStorage.setItem("makeshift.calibration.v2", JSON.stringify({ ...oldCalibration, layout }));
  await advance(10_000);
  await click(enable);
  await keys(12 * octaves);
  expect(browserAudio.noteOn).toHaveBeenLastCalledWith(60 + 12 * octaves, 0.45);
  await advance(0);
  expect(host.querySelector('[aria-label="Sounding notes"]')?.textContent).toContain(`C${4 + octaves}`);
});

it("announces capture state through pause, resume count-in and completion", async () => {
  const status = () => host.querySelector('[aria-live="polite"]')?.textContent;
  await click(button("Start recording"));
  expect(status()).toBe("Count-in started. Piano paused. Select Stop to cancel.");
  const mutations: MutationRecord[] = [];
  const observer = new window.MutationObserver(records => mutations.push(...records));
  observer.observe(host.querySelector('[aria-live="polite"]')!, {
    childList: true, characterData: true, subtree: true,
  });
  for (let beat = 2; beat <= 4; beat++) {
    await advance(500);
    expect(status()).toBe("Count-in started. Piano paused. Select Stop to cancel.");
  }
  expect(mutations).toHaveLength(0);
  observer.disconnect();
  await advance(500);
  expect(status()).toBe("Recording started");
  await click(button("Pause recording"));
  expect(status()).toBe("Recording paused");
  await click(button("Resume recording"));
  expect(status()).toBe("Count-in started. Piano paused. Select Stop to cancel.");
  await countIn();
  expect(status()).toBe("Recording started");
  await click(button("Stop recording"));
  expect(status()).toBe("Recording complete");
});

it("requires release and a fresh press for keys held across resume", async () => {
  await start();
  await keys(0); // First chromatic offset.
  await advance(500);
  await click(button("Pause recording"));
  expect(button("Resume recording").disabled).toBe(false);
  await keys(0, 2); // Second key first pressed during pause.
  await advance(1000);
  await click(button("Resume recording"));
  expect(button("Resume recording").disabled).toBe(true);
  await countIn();
  await advance(250);
  await keys();
  await keys(0, 2);
  await advance(100);
  await click(button("Stop recording"));
  const notes = fixtures.takes.at(-1)!.notes;
  expect(notes).toHaveLength(3);
  expect(notes[0]).toMatchObject({ startMs: 0, durationMs: 500 });
  expect(notes[1]).toMatchObject({ pitch: notes[0].pitch, startMs: 750, durationMs: 100 });
  expect(notes[2]).toMatchObject({ startMs: 750, durationMs: 100 });
  expect(notes[2].pitch).not.toBe(notes[0].pitch);
  expect(button("My recordings (1)")).toBeTruthy();
  expect(button("Start recording").disabled).toBe(false);
});

it("omits keys released during pause and preserves timing across repeated resumes", async () => {
  await start();
  await keys(0);
  await advance(200);
  await click(button("Pause recording"));
  await keys(2);
  await advance(1000);
  await keys();
  await click(button("Resume recording"));
  await countIn();
  await advance(300);
  await keys(0);
  await advance(100);
  await click(button("Pause recording"));
  await click(button("Resume recording"));
  await countIn();
  await advance(100);
  await click(button("Stop recording"));
  expect(fixtures.takes.at(-1)!.notes.map(({ startMs, durationMs }) => ({ startMs, durationMs })))
    .toEqual([
      { startMs: 0, durationMs: 200 },
      { startMs: 500, durationMs: 100 },
    ]);
});

it("Stop during resume count-in preserves the take and cancels the pending resume", async () => {
  await start();
  await keys(0);
  await advance(500);
  await click(button("Pause recording"));
  await click(button("Resume recording"));
  await advance(500);
  await click(button("Stop recording"));
  await countIn();
  expect(fixtures.takes).toHaveLength(1);
  expect(fixtures.takes[0].notes).toHaveLength(1);
  expect(fixtures.takes[0].notes[0].durationMs).toBe(500);
  expect(button("Start recording").disabled).toBe(false);
  expect(button("Stop recording").disabled).toBe(true);
});

it("Delete removes the stopped take from the library and storage after both confirmations", async () => {
  const confirm = vi.fn(() => true);
  dom.window.confirm = confirm;
  const deleteRecording = () => [...document.querySelectorAll('[role="alertdialog"] button')].find(item => item.textContent?.trim() === "Delete recording") as HTMLButtonElement | undefined;
  const stored = () => JSON.parse(localStorage.getItem("makeshift:recordings:v1") ?? "[]") as Recording[];
  const discard = () => [...document.querySelectorAll('[role="dialog"] button')].find(item => item.textContent?.trim() === "Delete") as HTMLButtonElement;
  await start();
  await keys(0);
  await advance(200);
  await click(button("Stop recording"));
  await countIn();
  expect(stored()).toHaveLength(1);

  await act(async () => discard().click());
  expect(deleteRecording()).toBeTruthy();
  await act(async () => deleteRecording()!.click());

  expect(confirm).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(stored()).toEqual([]);
  expect(button("My recordings")).toBeTruthy();
});

it("cancels an initial count-in without making a take", async () => {
  await click(button("Start recording"));
  await advance(500);
  await click(button("Stop recording"));
  await countIn();
  expect(fixtures.takes).toEqual([]);
  expect(button("My recordings")).toBeTruthy();
  expect(button("Start recording").disabled).toBe(false);
});

it("resume keeps the live audio session without reinitializing it", async () => {
  await start();
  await keys(0);
  await advance(500);
  await click(button("Pause recording"));
  fixtures.initializeAudio.mockClear();
  await click(button("Resume recording"));
  await click(button("Stop recording"));
  await countIn();
  expect(fixtures.initializeAudio).not.toHaveBeenCalled();
  expect(button("Start recording").disabled).toBe(false);
  expect(button("Stop recording").disabled).toBe(true);
});


it("rejects a legacy boolean and interrupts recording when persisted calibration changes", async () => {
  await start();
  await keys(0);
  localStorage.removeItem("makeshift.calibration.v2");
  localStorage.setItem("isCalibrated", "true");
  await advance(10_000);
  await frame();
  expect(button("Start recording").disabled).toBe(true);
  expect(fixtures.takes).toHaveLength(1);
  await keys(2);
  expect(fixtures.takes).toHaveLength(1);
});


it("audio interruption closes the take and recovery needs another Play", async () => {
  await start();
  await keys(0);
  await advance(100);
  await act(async () => fixtures.invalidate?.());
  expect(fixtures.takes).toHaveLength(1);
  expect(host.textContent).toContain("Audio interrupted");
  await keys(2);
  expect(fixtures.takes[0].notes).toHaveLength(1);
  await start();
  await click(button("Stop recording"));
});

it("Stop cancels initial audio startup and offers a clean retry", async () => {
  let resolve!: () => void;
  fixtures.initializeAudio.mockImplementationOnce(() => new Promise<void>((done) => { resolve = done; }));
  await click(button("Start recording"));
  expect(button("Stop recording").disabled).toBe(false);
  await click(button("Stop recording"));
  await act(async () => resolve());
  await countIn();
  expect(fixtures.takes).toHaveLength(0);
  await start();
});

it.each(["tab switch", "page restoration"])("resumes live piano after %s but keeps the recording closed", async (method) => {
  await start();
  await keys(0);
  const hidden = vi.spyOn(document, "hidden", "get");
  if (method === "tab switch") {
    hidden.mockReturnValue(true);
    await act(async () => document.dispatchEvent(new dom.window.Event("visibilitychange")));
  } else {
    await act(async () => window.dispatchEvent(new window.Event("pagehide")));
  }
  expect(fixtures.takes).toHaveLength(1);
  expect(button("Start recording").disabled).toBe(true);
  expect(host.textContent).toContain("background");
  // Kept without the save question: the person never chose to stop.
  expect(button("My recordings (1)")).toBeTruthy();
  expect(document.body.textContent).not.toContain("Keep this recording?");
  hidden.mockReturnValue(false);
  if (method === "tab switch") {
    await act(async () => document.dispatchEvent(new dom.window.Event("visibilitychange")));
  } else {
    await act(async () => window.dispatchEvent(new window.Event("pageshow")));
  }
  expect(button("Start recording").disabled).toBe(true);
  expect(fixtures.keys).toBeTypeOf("function");
  await keys();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("Playing");
  expect(button("Start recording").disabled).toBe(false);
  expect(fixtures.initializeAudio).toHaveBeenCalledTimes(1);
  const notes = vi.mocked(browserAudio.noteOn).mock.calls.length;
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(notes + 1);
  expect(fixtures.takes).toHaveLength(1);
});


it("ignores repeated Play while audio is starting", async () => {
  let resolve!: () => void;
  fixtures.initializeAudio.mockImplementationOnce(() => new Promise<void>((done) => { resolve = done; }));
  await click(button("Start recording"));
  expect(button("Start recording").disabled).toBe(true);
  await click(button("Start recording"));
  await act(async () => resolve());
  await countIn();
  expect(button("Pause recording").disabled).toBe(false);
  expect(fixtures.initializeAudio).toHaveBeenCalledTimes(1);
});

it("shows accepted sounding notes and clears them on interruption", async () => {
  await start(); await keys(0); await advance(0);
  expect(host.querySelector('[aria-label="Sounding notes"]')?.textContent).toContain("C3");
  expect(host.querySelector('[data-key-midi="48"][data-key-active="true"]')?.getAttribute("fill"))
    .toBe("var(--color-blue)");
  expect(host.querySelector('[data-key-midi="48"]')?.getAttribute("points"))
    .not.toBe(host.querySelector('[data-key-target="48"]')?.getAttribute("points"));
  expect(host.querySelector('[data-key-contact="48"]')).not.toBeNull();
  await click(button("Stop recording")); await keys(0, 2); await advance(100);
  expect(host.querySelector('[aria-label="Sounding notes"]')?.textContent).toContain("D3");
  expect(host.querySelectorAll('[data-key-contact]')).toHaveLength(2);
  await act(async () => window.dispatchEvent(new window.Event("pagehide"))); await advance(0);
  expect(host.querySelector('[aria-label="Sounding notes"]')).toBeNull();
  expect(host.querySelector('[data-key-active="true"]')).toBeNull();
  expect(host.querySelector('[data-key-contact]')).toBeNull();
});

it("keeps recording through an accepted empty reference refresh", async () => {
  await start(); await keys(0); await advance(20); await keys();
  await click(button("Scan keyboard")); await frame();
  expect(button("Pause recording").disabled).toBe(false);
  expect(fixtures.takes).toHaveLength(0);
  await keys(4); await advance(20); await keys(); await click(button("Stop recording"));
  expect(fixtures.takes.at(-1)!.notes.map(note => note.pitch)).toEqual(["C3", "E3"]);
});

it("records a same-turn press before Stop drains deferred consumers", async () => {
  await start();
  await keys(0);
  await click(button("Stop recording"));
  expect(fixtures.takes.at(-1)!.notes).toMatchObject([{ pitch: "C3", velocity: 45, durationMs: 0 }]);
});

it("requests a reference using the temporary control without changing saved calibration", async () => {
  const saved = localStorage.getItem("makeshift.calibration.v2");
  await click(button("Scan keyboard")); await frame();
  expect(host.querySelector('[data-vision-status]')?.textContent).toContain("Keyboard scanned");
  expect(localStorage.getItem("makeshift.calibration.v2")).toBe(saved);
});

it("shows a failed rescan beside Tracking while the previous reference stays live", async () => {
  await click(button("Scan keyboard")); await frame();
  const status = () => host.querySelector('[data-vision-status]')!;
  expect(status().classList.contains("sr-only")).toBe(true);
  fixtures.missNextDetection = true; await frame();
  expect(status().textContent).toContain("Scan didn't finish");
  expect(status().classList.contains("sr-only")).toBe(false);
  expect(host.textContent).toContain("Tracking");
  await click(button("Scan keyboard")); await frame();
  expect(status().textContent).toContain("Keyboard scanned");
  expect(status().classList.contains("sr-only")).toBe(true);
});

it.each([0, 500, 1000, 1500, 1999])("cancels start/resume at %i ms without replaying gated contacts", async elapsed => {
  for (const resume of [false, true]) {
    if (resume) { await keys(); await start(); await keys(0); await advance(100); await click(button("Pause recording")); }
    await click(button(resume ? "Resume recording" : "Start recording"));
    await keys(2);
    await advance(elapsed);
    const calls = vi.mocked(browserAudio.noteOn).mock.calls.length;
    await click(button("Stop recording"));
    await countIn();
    expect(button("Start recording").disabled).toBe(false);
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(calls);
    if (!resume) expect(fixtures.takes).toHaveLength(0);
    else expect(fixtures.takes.at(-1)!.notes).toHaveLength(1);
    await keys(); await keys(2);
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(calls + 1);
    await keys();
  }
});

it("discards count-in notes and preserves free play before, during pause and after Stop", async () => {
  const enable = [...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!;
  await click(enable);
  expect(fixtures.initializeAudio).toHaveBeenCalled();
  vi.mocked(browserAudio.noteOn).mockClear();
  vi.mocked(browserAudio.releaseAll).mockClear();
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(1);
  expect(fixtures.takes).toEqual([]);
  await click(button("Start recording"));
  await keys(0, 2);
  expect(browserAudio.pauseInput).toHaveBeenCalledTimes(1);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(1);
  await countIn();
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(1);
  await advance(100);
  await click(button("Pause recording"));
  await keys(0);
  await keys(0, 2);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(2);
  await click(button("Stop recording"));
  expect(browserAudio.releaseAll).not.toHaveBeenCalled();
  expect(fixtures.takes.at(-1)!.notes).toHaveLength(0);
  await keys();
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(3);
});

it("releases free-play notes when calibration becomes invalid", async () => {
  await click([...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!);
  await keys(0);
  vi.mocked(browserAudio.releaseAll).mockClear();
  localStorage.removeItem("makeshift.calibration.v2");
  await advance(10_000);
  await frame();
  expect(browserAudio.releaseAll).toHaveBeenCalled();
  vi.mocked(browserAudio.noteOn).mockClear();
  await keys(2);
  expect(browserAudio.noteOn).not.toHaveBeenCalled();
});


it("invalidates free play on frame loss without waiting for the marker interval", async () => {
  await click([...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!);
  await keys(0);
  vi.mocked(browserAudio.releaseAll).mockClear();
  vi.spyOn(HTMLVideoElement.prototype, "readyState", "get").mockReturnValue(0);
  await advance(100);
  await frame();
  expect(browserAudio.releaseAll).toHaveBeenCalled();
  expect(button("Start recording").disabled).toBe(true);
  vi.spyOn(HTMLVideoElement.prototype, "readyState", "get").mockReturnValue(4);
  await frame();
  expect(button("Start recording").disabled).toBe(false);
});

it("ignores pending free-play audio initialization after calibration loss", async () => {
  let resolveAudio!: () => void;
  fixtures.initializeAudio.mockImplementation(() => new Promise<void>(resolve => { resolveAudio = resolve; }));
  await click([...host.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === "Turn on sound")!);
  localStorage.removeItem("makeshift.calibration.v2");
  await advance(10_000);
  await frame();
  await act(async () => resolveAudio());
  vi.mocked(browserAudio.noteOn).mockClear();
  await keys(0);
  expect(browserAudio.noteOn).not.toHaveBeenCalled();
  expect(button("Start recording").disabled).toBe(true);
});

// Quarter-note BPM count-in contract; each step ends exactly on a beat boundary.
it.each([[4,4,500],[3,4,500],[6,8,250],[7,8,250],[2,2,1000]])(
  "counts and resumes %s/%s with %s ms intervals, excluding both count-ins", async (numerator, denominator, interval) => {
    await act(async () => root.unmount());
    localStorage.setItem("makeshift:playback-settings:v1", JSON.stringify({tempo:120,metronome:false,meter:{numerator,denominator}}));
    root = createRoot(host);
    await act(async () => root.render(<Home />));
    await advance(0); await keys();
    await click(button("Start recording"));
    const audioCalls = vi.mocked(browserAudio.noteOn).mock.calls.length;
    expect(host.querySelector<HTMLInputElement>("#time-signature")!.disabled).toBe(true);
    await advance(0); // Deliver the first audio beat before expecting its number.
    for (let beat=1; beat<=numerator; beat++) {
      expect(host.querySelector(".ms-beat")?.textContent).toBe(String(beat));
      expect(host.querySelectorAll(".ms-beat + div > div")).toHaveLength(numerator);
      await keys(2); await keys(); // Complete taps inside each full interval.
      expect(browserAudio.noteOn).toHaveBeenCalledTimes(audioCalls);
      await advance(interval-1);
      expect(host.querySelector(".ms-beat")?.textContent).toBe(String(beat));
      await advance(1);
    }
    expect(button("Pause recording").disabled).toBe(false);
    await keys(0); await advance(100);
    await click(button("Pause recording"));
    expect(host.querySelector<HTMLInputElement>("#time-signature")!.disabled).toBe(true);
    await click(button("Resume recording"));
    const resumeCalls = vi.mocked(browserAudio.noteOn).mock.calls.length;
    await advance(0);
    for(let beat=1;beat<=numerator;beat++) {
      expect(host.querySelector(".ms-beat")?.textContent).toBe(String(beat));
      await advance(interval);
      expect(browserAudio.noteOn).toHaveBeenCalledTimes(resumeCalls);
    }
    await advance(100); await click(button("Stop recording"));
    const take=fixtures.takes.at(-1)!;
    expect(take.meter).toEqual({numerator,denominator});
    expect(take.notes[0]).toMatchObject({startMs:0,durationMs:100});
    expect(take.notes).toHaveLength(1); // Held through resume: no fabricated note.
  });

it("accompanies live playing and recording, silences pause, resumes and keeps clicks out of the take", async () => {
  await click(metronomeSwitch());
  await click(button("Turn on sound"));
  await advance(1000);
  expect(fixtures.clicks).toHaveBeenCalled();
  expect(fixtures.takes).toHaveLength(0);
  await start();
  await keys(0);
  await advance(200);
  await keys();
  await click(button("Pause recording"));
  const pausedClicks = fixtures.clicks.mock.calls.length;
  await advance(1000);
  expect(fixtures.clicks).toHaveBeenCalledTimes(pausedClicks);
  await click(button("Resume recording"));
  await countIn();
  expect(fixtures.clicks.mock.calls.length).toBeGreaterThan(pausedClicks);
  await click(button("Stop recording"));
  const stoppedClicks = fixtures.clicks.mock.calls.length;
  await advance(600);
  expect(fixtures.clicks.mock.calls.length).toBeGreaterThan(stoppedClicks);
  expect(fixtures.takes).toHaveLength(1);
  expect(fixtures.takes[0].notes).toHaveLength(1);
  // Export through the real writer as well: numerous clicks must add no notes.
  const actual = await vi.importActual<typeof import("../../frontend/src/app/midi/midiUtils")>("../../frontend/src/app/midi/midiUtils");
  let uri = "";
  vi.spyOn(dom.window.HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { uri = this.href; });
  actual.downloadMidi(fixtures.takes[0]);
  const bytes = Buffer.from(uri.split(",")[1], "base64");
  expect(midiNoteEvents(bytes)).toHaveLength(2); // one piano note-on and note-off
  await click(metronomeSwitch());
  const mutedClicks = fixtures.clicks.mock.calls.length;
  await advance(1000);
  expect(fixtures.clicks).toHaveBeenCalledTimes(mutedClicks);
});

it("keeps standalone clicks running when only piano readiness is interrupted", async () => {
  await click(metronomeSwitch());
  await click(button("Turn on sound"));
  await advance(500);
  await act(async () => fixtures.invalidate?.());
  const count = fixtures.clicks.mock.calls.length;
  await advance(1000);
  expect(fixtures.clicks.mock.calls.length).toBeGreaterThan(count);
});

it("can enable metronome after StrictMode effect cleanup and setup", async () => {
  await act(async () => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(createElement(StrictMode, null, createElement(Home))));
  await advance(0);
  await keys();
  await click(metronomeSwitch());
  await click(button("Turn on sound"));
  const before = fixtures.clicks.mock.calls.length;
  await advance(600);
  expect(fixtures.clicks.mock.calls.length).toBeGreaterThan(before);
});

it("Stop rejects click-audio preparation that finishes after the pending recording request", async () => {
  let resolve!: (ready: boolean) => void;
  fixtures.prepareClicks.mockImplementationOnce(() => new Promise<boolean>(done => { resolve = done; }));
  await click(button("Start recording"));
  await click(button("Stop recording"));
  const before = fixtures.clicks.mock.calls.length;
  await act(async () => resolve(true));
  await advance(3000);
  expect(fixtures.clicks).toHaveBeenCalledTimes(before);
  expect(fixtures.takes).toHaveLength(0);
  expect(button("Start recording").disabled).toBe(false);
});

it("runs metronome without calibration, camera readiness or enabling piano audio", async () => {
  localStorage.removeItem("makeshift.calibration.v2");
  await advance(10000); await frame();
  expect(soundAvailable()).toBe(false);
  expect(button("Start recording").disabled).toBe(true);
  fixtures.initializeAudio.mockClear();
  await click(metronomeSwitch());
  await advance(1200);
  expect(fixtures.clicks.mock.calls.length).toBeGreaterThanOrEqual(2);
  expect(fixtures.initializeAudio).not.toHaveBeenCalled();
  await click(metronomeSwitch());
  const count = fixtures.clicks.mock.calls.length;
  await advance(1000); expect(fixtures.clicks).toHaveBeenCalledTimes(count);
});

it("turning off while standalone audio is preparing cancels late playback", async () => {
  let resolve!: (ready: boolean) => void;
  fixtures.prepareClicks.mockImplementationOnce(() => new Promise<boolean>(done => { resolve = done; }));
  await click(metronomeSwitch());
  expect(metronomeSwitch().getAttribute("aria-checked")).toBe("true");
  await click(metronomeSwitch());
  await act(async () => resolve(true));
  await advance(1200);
  expect(metronomeSwitch().getAttribute("aria-checked")).toBe("false");
  expect(fixtures.clicks).not.toHaveBeenCalled();
});

it("stops standalone clicks on backgrounding without restarting them on return", async () => {
  await click(metronomeSwitch()); await advance(500);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await act(async () => document.dispatchEvent(new dom.window.Event("visibilitychange")));
  const count = fixtures.clicks.mock.calls.length;
  await advance(1000); expect(fixtures.clicks).toHaveBeenCalledTimes(count);
  hidden.mockReturnValue(false);
  await act(async () => document.dispatchEvent(new dom.window.Event("visibilitychange")));
  await advance(1000); expect(fixtures.clicks).toHaveBeenCalledTimes(count);
  expect(metronomeSwitch().getAttribute("aria-checked")).toBe("false");
});

it("enables piano without preparing clicks and keeps playing after failed count-in preparation", async () => {
  fixtures.prepareClicks.mockResolvedValue(false);
  await click(button("Turn on sound"));
  expect(fixtures.prepareClicks).not.toHaveBeenCalled();
  await click(button("Start recording"));
  expect(host.textContent).toContain("Count-in audio could not start");
  expect(button("Start recording").disabled).toBe(false);
  vi.mocked(browserAudio.noteOn).mockClear();
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalled();
  expect(fixtures.takes).toHaveLength(0);
});

it("failed resume preparation leaves the take paused and piano available", async () => {
  await start();
  await keys(0);
  await advance(200);
  await click(button("Pause recording"));
  // Require fresh click preparation for the resume attempt.
  await act(async () => fixtures.resetClicks?.());
  fixtures.prepareClicks.mockResolvedValue(false);
  await click(button("Resume recording"));
  expect(host.textContent).toContain("Count-in audio could not start");
  expect(button("Resume recording").disabled).toBe(false);
  await click(button("Stop recording"));
  expect(fixtures.takes).toHaveLength(1);
  expect(fixtures.takes[0].notes).toHaveLength(1);
});

it("cancels an interrupted count-in without interrupting piano playback", async () => {
  await click(button("Start recording"));
  await advance(500);
  await act(async () => fixtures.interruptClicks?.());
  expect(host.textContent).toContain("Count-in audio interrupted");
  await advance(2500);
  expect(button("Start recording").disabled).toBe(false);
  expect(fixtures.takes).toHaveLength(0);
  vi.mocked(browserAudio.noteOn).mockClear();
  await keys(0);
  expect(browserAudio.noteOn).toHaveBeenCalled();
});

it("continues piano recording when metronome audio is interrupted", async () => {
  await start();
  await keys(0);
  await advance(200);
  await act(async () => fixtures.interruptClicks?.());
  expect(host.textContent).toContain("Metronome audio interrupted");
  expect(button("Pause recording").disabled).toBe(false);
  await advance(200);
  await keys();
  await keys(2);
  await advance(200);
  await click(button("Stop recording"));
  expect(fixtures.takes).toHaveLength(1);
  expect(fixtures.takes[0].notes).toHaveLength(2);
});

it("plays Start and Resume count-offs with the toggle off, then records only piano notes", async () => {
  await click(button("Start recording"));
  await countIn();
  expect(fixtures.clicks).toHaveBeenCalledTimes(4);
  expect(metronomeSwitch().getAttribute("aria-checked")).toBe("false");
  await keys(0);
  await advance(200);
  await keys();
  await click(button("Pause recording"));
  await advance(500);
  expect(fixtures.clicks).toHaveBeenCalledTimes(4);
  await click(button("Resume recording"));
  await countIn();
  expect(fixtures.clicks).toHaveBeenCalledTimes(8);
  expect(metronomeSwitch().getAttribute("aria-checked")).toBe("false");
  await advance(500);
  expect(fixtures.clicks).toHaveBeenCalledTimes(8);
  await click(button("Stop recording"));
  expect(fixtures.takes).toHaveLength(1);
  expect(fixtures.takes[0].notes).toHaveLength(1);
  const actual = await vi.importActual<typeof import("../../frontend/src/app/midi/midiUtils")>("../../frontend/src/app/midi/midiUtils");
  let uri = "";
  vi.spyOn(dom.window.HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { uri = this.href; });
  actual.downloadMidi(fixtures.takes[0]);
  const bytes = Buffer.from(uri.split(",")[1], "base64");
  expect(midiNoteEvents(bytes)).toEqual([
    { status: 144, pitch: 48 },
    { status: 128, pitch: 48 },
  ]);
  await advance(1000);
  expect(fixtures.clicks).toHaveBeenCalledTimes(8);
});

it.each(["start", "resume"])("Stop cancels audible %s count-off with the toggle off", async action => {
  if (action === "resume") {
    await start();
    await keys(0);
    await advance(200);
    await click(button("Pause recording"));
  }
  await click(button(action === "resume" ? "Resume recording" : "Start recording"));
  await advance(500);
  expect(fixtures.clicks).toHaveBeenCalled();
  await click(button("Stop recording"));
  const clicks = fixtures.clicks.mock.calls.length;
  await advance(2500);
  expect(fixtures.clicks).toHaveBeenCalledTimes(clicks);
  expect(fixtures.takes).toHaveLength(action === "resume" ? 1 : 0);
  expect(button("Start recording").disabled).toBe(false);
  expect(metronomeSwitch().getAttribute("aria-checked")).toBe("false");
});

function midiNoteEvents(bytes: Buffer) {
  let offset = 22;
  const notes: { status: number; pitch: number }[] = [];
  const readLength = () => {
    let value = 0, byte: number;
    do { byte = bytes[offset++]; value = value * 128 + (byte & 127); } while (byte & 128);
    return value;
  };
  while (offset < bytes.length) {
    readLength();
    const status = bytes[offset++];
    if (status === 255) { offset++; const length = readLength(); offset += length; }
    else {
      expect([128, 144]).toContain(status);
      notes.push({ status, pitch: bytes[offset] });
      offset += 2;
    }
  }
  return notes;
}
it("retires the gated request when count-in audio preparation fails", async () => {
  fixtures.prepareClicks.mockResolvedValueOnce(false);
  await click(button("Start recording"));
  expect(host.querySelector(".ms-beat")).toBeNull();
  expect(host.textContent).toContain("Count-in audio could not start");
  await advance(2500);
  expect(fixtures.takes).toHaveLength(0);
  expect(browserAudio.resumeInput).toHaveBeenCalled();
  await keys(0); expect(browserAudio.noteOn).toHaveBeenCalled();
  await keys();
  await start();
  await click(button("Stop recording"));
  expect(fixtures.takes).toHaveLength(1);
});

it.each([[20, 1, 1], [300, 32, 32]])("gates the full measure at %i BPM and %i/%i", async (tempo, numerator, denominator) => {
  await act(async () => root.unmount());
  localStorage.setItem("makeshift:playback-settings:v1", JSON.stringify({ tempo, metronome: false, meter: { numerator, denominator } }));
  root = createRoot(host); await act(async () => root.render(<Home />));
  await advance(0); await keys();
  const duration = numerator * 60000 / tempo * 4 / denominator;
  for (const resume of [false, true]) {
    await click(button(resume ? "Resume recording" : "Start recording"));
    const onsets = vi.mocked(browserAudio.noteOn).mock.calls.length;
    await keys(0); await advance(duration - 1);
    expect(host.querySelector(".ms-beat")).not.toBeNull();
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(onsets);
    await advance(1); expect(host.querySelector(".ms-beat")).toBeNull();
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(onsets);
    await keys(); await keys(0); await advance(10);
    expect(browserAudio.noteOn).toHaveBeenCalledTimes(onsets + 1);
    await click(button(resume ? "Stop recording" : "Pause recording"));
  }
  expect(fixtures.takes.at(-1)!.notes).toHaveLength(2);
});


it.each([false, true])("keeps audible clicks while piano is gated (resume: %s)", async resume => {
  await click(metronomeSwitch());
  if (resume) { await start(); await click(button("Pause recording")); }
  const clicks = fixtures.clicks.mock.calls.length;
  await click(button(resume ? "Resume recording" : "Start recording"));
  const onsets = vi.mocked(browserAudio.noteOn).mock.calls.length;
  await keys(0); await keys();
  await advance(500);
  expect(fixtures.clicks.mock.calls.length).toBeGreaterThan(clicks);
  expect(browserAudio.noteOn).toHaveBeenCalledTimes(onsets);
  await advance(1500);
  expect(host.querySelector(".ms-beat")).toBeNull();
  await click(button("Stop recording"));
});

async function remountWithSong() {
  await act(async () => root.unmount());
  localStorage.setItem("makeshift:recordings:v1", JSON.stringify([{
    id: "song", name: "Song", bpm: 120, createdAt: "2026-10-31T00:00:00Z",
    notes: [{ pitch: "C4", velocity: 80, startMs: 0, durationMs: 500 }],
  }]));
  root = createRoot(host);
  await act(async () => root.render(<Home />));
  await advance(0);
  await keys();
}

// The songs dialog renders in a portal outside the page host.
function dialogButton(label: RegExp) {
  const result = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
    .find(button => label.test(button.textContent?.trim() ?? ""));
  if (!result) throw new Error(`Missing dialog button: ${label}`);
  return result;
}

async function openPlayAlong() {
  await click(button("My recordings (1)"));
  await click(dialogButton(/^Song/));
  return dialogButton(/^Play along$/);
}

it("prepares piano audio from the Play along click and starts the song only once playing (#131)", async () => {
  await remountWithSong();
  let finish!: () => void;
  fixtures.initializeAudio.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  const calls = fixtures.initializeAudio.mock.calls.length;
  await click(await openPlayAlong());
  expect(fixtures.initializeAudio.mock.calls.length).toBe(calls + 1);
  expect(getPlayAlong()).toBeNull();
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();

  await act(async () => finish());
  await advance(0);
  expect(getPlayAlong()?.title).toBe("Song");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(soundAvailable()).toBe(false);

  // Leaving the page (e.g. for About) ends the song.
  const song = getPlayAlong()!;
  await act(async () => root.unmount());
  root = createRoot(host);
  expect(getPlayAlong()).toBeNull();
  expect(song.timeline.getSnapshot().state).toBe("disposed");
});

it("keeps the songs dialog open with the reason when Play along cannot start audio (#131)", async () => {
  await remountWithSong();
  fixtures.initializeAudio.mockRejectedValue(new Error("blocked"));
  await click(await openPlayAlong());
  await advance(0);
  expect(getPlayAlong()).toBeNull();
  expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain("Play along could not start");
  expect(dialogButton(/^Play along$/).disabled).toBe(false);
});

it("ends a Play Along round built for the previous range without changing the saved song", async () => {
  await remountWithSong();
  await click(await openPlayAlong());
  const song = getPlayAlong()!;
  expect(song.notes[0].midi).toBe(60);
  await chooseStartingNote(60);
  expect(getPlayAlong()).toBeNull();
  expect(song.timeline.getSnapshot().state).toBe("disposed");
  expect(button("My recordings (1)")).toBeTruthy();
});

// #225 diagnostics: message delivery is delayed independently of the real
// processor clock. Tracking stays fresh to isolate this from readiness loss.
async function mountTimingFixture() {
  await act(async () => root.unmount());
  localStorage.setItem("makeshift:playback-settings:v1", JSON.stringify({
    tempo: 300, metronome: false, meter: { numerator: 4, denominator: 4 },
  }));
  root = createRoot(host);
  await act(async () => root.render(<Home />));
  await advance(0);
  await keys();
}

async function deliverClickMessages() {
  const queued = fixtures.deferredClickMessages ?? [];
  fixtures.deferredClickMessages = null;
  // Separate acts model separate message tasks, not one artificial React batch.
  for (const notify of queued) await act(async () => notify());
}

it("#225 diagnostic: an overdue beat must not replace the current countdown with beat 1", async () => {
  await mountTimingFixture();
  fixtures.deferredClickMessages = [];
  await click(button("Start recording"));
  await advance(650); // Beat 4 started at 600 ms; beat 1's message is still queued.
  expect(host.querySelector(".ms-beat")).toBeNull();
  const first = fixtures.deferredClickMessages!.shift()!;
  await act(async () => first());
  expect(host.querySelector(".ms-beat")?.textContent).toBe("4");
  const animationMs = parseFloat(host.querySelector<HTMLElement>(".ms-beat")!.style.animationDuration);
  expect(animationMs).toBeGreaterThan(0);
  expect(animationMs).toBeLessThan(200);
});

it.each(["start", "resume"])("keeps the %s overlay pending until a beat arrives and allows Stop", async action => {
  if (action === "resume") {
    await start();
    await keys(0);
    await advance(100);
    await keys();
    await click(button("Pause recording"));
  }
  fixtures.deferredClickMessages = [];
  await click(button(action === "resume" ? "Resume recording" : "Start recording"));
  await advance(100);
  expect(host.textContent).toContain("Piano paused for count-in");
  expect(host.querySelector(".ms-beat")).toBeNull();
  expect(button("Stop recording").disabled).toBe(false);
  expect(button(action === "resume" ? "Resume recording" : "Start recording").disabled).toBe(true);
  await deliverClickMessages();
  expect(host.querySelector(".ms-beat")?.textContent).toBe("1");
  await click(button("Stop recording"));

  fixtures.deferredClickMessages = [];
  await click(button("Start recording"));
  await advance(100);
  expect(host.querySelector(".ms-beat")).toBeNull();
  await click(button("Stop recording"));
  await deliverClickMessages();
  expect(host.querySelector(".ms-beat")).toBeNull();
  expect(host.textContent).not.toContain("Piano paused for count-in");
});

it.each(["start", "resume"])("#225 diagnostic: delayed %s completion preserves the audio recording boundary", async action => {
  await mountTimingFixture();
  if (action === "resume") {
    await click(button("Start recording"));
    await advance(800);
    await keys(0);
    await advance(100);
    await keys();
    await click(button("Pause recording"));
  }
  await click(button(action === "resume" ? "Resume recording" : "Start recording"));
  await advance(600); // Deliver the four count-in beat notifications normally.
  fixtures.deferredClickMessages = [];
  fixtures.deferredClickFrames = [];
  await advance(400); // Completion at 800 ms is now delivered 200 ms late.
  expect(fixtures.recorder!.getState()).toBe(action === "resume" ? "paused" : "stopped");
  expect(host.textContent).toContain("Piano paused for count-in");
  expect(fixtures.deferredClickMessages.length).toBeGreaterThan(0);
  expect(fixtures.deferredClickFrames.length).toBeGreaterThan(0);
  const frames = fixtures.deferredClickFrames;
  fixtures.deferredClickFrames = null;
  await deliverClickMessages();
  for (const notify of frames) await act(async () => notify());
  expect(fixtures.recorder!.getState()).toBe("recording");
  await keys(2);
  await advance(100);
  await keys();
  await click(button("Stop recording"));
  const notes = fixtures.takes.at(-1)!.notes;
  expect(notes.at(-1)!.startMs).toBe(action === "resume" ? 300 : 200);
});

it("#225 diagnostic control: Stop rejects delayed completion without starting a take", async () => {
  await mountTimingFixture();
  fixtures.deferredClickMessages = [];
  await click(button("Start recording"));
  await advance(600);
  await advance(400);
  await click(button("Stop recording"));
  await deliverClickMessages();
  expect(fixtures.takes).toHaveLength(0);
  expect(button("Start recording").disabled).toBe(false);
  expect(button("Stop recording").disabled).toBe(true);
});
