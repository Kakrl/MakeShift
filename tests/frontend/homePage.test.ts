// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Regression coverage for #112: merge 30706c4 dropped the home page modals and
// overlays while leaving the state that opens them, so the controls did nothing.

import type { LiveSession } from "../../frontend/src/events/liveSession";
import { storageKey } from "../../frontend/src/lib/storage";
import {
  CALIBRATION_KEY,
  CURRENT_LAYOUT,
  SHEET_ID,
} from "../../frontend/src/cv/calibration";

function validCalibration() {
  return {
    version: 2,
    coordinates: "unmirrored-frame-pixels/marker-unit-square",
    sheet: SHEET_ID,
    camera: { deviceId: "camera", width: 1000, height: 1000, facingMode: "" },
    layout: { ...CURRENT_LAYOUT },
    corners: [
      { x: 100, y: 100 },
      { x: 900, y: 100 },
      { x: 900, y: 900 },
      { x: 100, y: 900 },
    ],
    detector: "vision-reference-v1",
  };
}

vi.mock("../../frontend/src/app/audio/metronome", async original => {
  const actual = await original<typeof import("../../frontend/src/app/audio/metronome")>();
  const { createSimulatedMetronome } = await import("./simulatedMetronome");
  return { ...actual, createMetronome: () => createSimulatedMetronome({ prepare: async () => true, click() {}, silence() {}, close() {} }, actual.createMetronome) };
});

const push = vi.fn();
const camera = vi.hoisted(() => ({
  value: {
    stream: null,
    cameraReady: true,
    status: "ready" as "requesting" | "ready" | "error",
    error: null as null | { kind: string; title: string; detail: string },
    retry: () => {},
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, back: vi.fn() }) }));
// The dynamic CVOverlayCoordinator feeds calibration and tracking to the live
// session; this stub keeps a valid session fresh when `calibration.valid` is
// set instead of running CV.
const calibration = vi.hoisted(() => ({ valid: false }));
vi.mock("next/dynamic", async () => {
  const { default: LibraryPanel } = await import("../../frontend/src/app/midi/RecordingsLibraryPanel");
  const { createElement: h, useEffect } = await import("react");
  return {
    default: (loader: () => unknown) =>
      loader.toString().includes("RecordingsLibraryPanel") ? LibraryPanel :
      function CoordinatorStub({ session }: { session: LiveSession }) {
        useEffect(() => {
          if (!calibration.valid) return;
          const saved = validCalibration();
          const observe = () => {
            session.observeCalibration(saved, saved.camera, saved.corners);
            session.observeTracking();
          };
          // Child effects run before the page subscribes to the session.
          const first = setTimeout(observe, 0);
          const timer = setInterval(observe, 100);
          return () => {
            clearTimeout(first);
            clearInterval(timer);
          };
        }, [session]);
        return h("div", { "data-tour": "scan" });
      },
  };
});
vi.mock("../../frontend/src/app/CameraContext", () => ({ useCamera: () => camera.value }));
vi.mock("../../frontend/src/app/audio/audioEngine", () => ({
  browserAudio: {
    initialize: vi.fn(async () => {}),
    status: "ready",
    subscribeInvalidation: () => () => {},
    noteOn: vi.fn(() => ({ session: 1, press: 1 })),
    noteOff: vi.fn(() => true),
    pauseInput: vi.fn(),
    setVolume: vi.fn(),
    resumeInput: vi.fn(),
    releaseAll: vi.fn(),
  },
}));
vi.mock("../../frontend/src/app/midi/midiUtils", async (original) => ({
  ...(await original<typeof import("../../frontend/src/app/midi/midiUtils")>()),
  downloadMidi: vi.fn(),
}));

// Node 25+ defines its own global localStorage that shadows jsdom's and is
// undefined without --localstorage-file, so provide an in-memory one.
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, String(value)),
  removeItem: (key: string) => void store.delete(key),
  clear: () => store.clear(),
});

const sessionStore = new Map<string, string>();
vi.stubGlobal("sessionStorage", {
  getItem: (key: string) => sessionStore.get(key) ?? null,
  setItem: (key: string, value: string) => void sessionStore.set(key, String(value)),
  removeItem: (key: string) => void sessionStore.delete(key),
});

const { default: Home } = await import("../../frontend/src/app/page");

// Playback settings unlock only once a calibration is saved.
function saveCalibration() {
  localStorage.setItem(CALIBRATION_KEY, JSON.stringify(validCalibration()));
}

function renderHome() {
  render(createElement(Home));
  // The page reads localStorage in a zero-delay timeout after mount.
  act(() => vi.advanceTimersByTime(0));
}

const songsPanel = () => screen.getByRole("region", { name: "Songs" });

describe("home page", () => {
  it("loads multiple takes and persists per-take rename/delete across remounts", async () => {
    const take = { id: "one", name: "First", bpm: 120, createdAt: "2026-10-03T00:00:00Z", notes: [] };
    localStorage.setItem("makeshift:recordings:v1", JSON.stringify([take, { ...take, id: "two", name: "Second" }]));
    renderHome();
    // Takes live in the songs dialog's My recordings tab.
    fireEvent.click(within(songsPanel()).getByRole("button", { name: "My recordings (2)" }));
    fireEvent.click(screen.getByRole("button", { name: /^First/ }));
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    const field = screen.getByLabelText("Recording name");
    fireEvent.change(field, { target: { value: "Renamed" } });
    fireEvent.keyDown(field, { key: "Enter" });
    // Back to the list.
    fireEvent.click(within(screen.getByRole("dialog", { name: "Songs" })).getByRole("button", { name: "My recordings" }));
    fireEvent.click(screen.getByRole("button", { name: /^Second/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete this recording?" })).getByRole("button", { name: "Delete recording" }));
      await vi.advanceTimersByTimeAsync(400);
    });
    cleanup(); renderHome();
    fireEvent.click(within(songsPanel()).getByRole("button", { name: "My recordings (1)" }));
    expect(screen.getByRole("button", { name: /^Renamed/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Second/ })).toBeNull();
  });

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    push.mockClear();
    calibration.valid = false;
    camera.value = { ...camera.value, cameraReady: true, status: "ready", error: null };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    window.history.replaceState(null, "", "/");
  });

  it.each([undefined, null, {numerator:0,denominator:4}, {numerator:7,denominator:3}])("restores corrupt/legacy meter independently of tempo and metronome", meter => {
    saveCalibration();
    localStorage.setItem(storageKey("playback-settings",1), JSON.stringify({tempo:180,metronome:false,meter}));
    renderHome();
    expect((screen.getByLabelText("Time signature numerator") as HTMLInputElement).value).toBe("4");
    expect((screen.getByLabelText("Time signature denominator") as HTMLSelectElement).value).toBe("4");
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe("180");
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("false");
  });

  it("commits meter only on Enter/blur, explains invalid drafts, and restores preferences", () => {
    saveCalibration(); renderHome();
    const numerator = screen.getByLabelText("Time signature numerator") as HTMLInputElement;
    fireEvent.change(numerator, { target: { value: "" } });
    expect(numerator.value).toBe("");
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!).meter.numerator).toBe(4);
    fireEvent.keyDown(numerator, { key: "Enter" });
    expect(numerator.value).toBe("4");
    expect(screen.getByRole("alert", { hidden: true }).textContent).toContain("Restored 4/4");
    fireEvent.change(numerator, { target: { value: "7.5" } });
    fireEvent.blur(numerator);
    expect(numerator.value).toBe("4");
    fireEvent.change(numerator, { target: { value: "7" } });
    fireEvent.keyDown(numerator, { key: "Enter" });
    fireEvent.change(screen.getByLabelText("Time signature denominator"), { target: { value: "8" } });
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!).meter).toEqual({ numerator: 7, denominator: 8 });
    cleanup(); renderHome();
    expect((screen.getByLabelText("Time signature numerator") as HTMLInputElement).value).toBe("7");
    expect((screen.getByLabelText("Time signature denominator") as HTMLSelectElement).value).toBe("8");
  });

  it("restores saved preferences without overwriting them on initial render", () => {
    const key = storageKey("playback-settings", 1);
    localStorage.setItem(key, JSON.stringify({ tempo: 180, metronome: false }));
    render(createElement(Home));
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ tempo: 180, metronome: false });
    act(() => vi.advanceTimersByTime(0));
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe("180");
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("false");
  });

  it("allows metronome settings before calibration while piano audio remains unavailable", async () => {
    renderHome();
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText("Time signature numerator") as HTMLInputElement).disabled).toBe(false);
    const toggle = screen.getByRole("switch", { name: "Metronome", hidden: true }) as HTMLButtonElement;
    expect(toggle.disabled).toBe(false);
    await act(async () => fireEvent.click(toggle));
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: "Turn on sound" })).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Start recording")).toHaveProperty("disabled", true);
  });

  it("persists tempo but resets the metronome to off across a remount", () => {
    saveCalibration();
    renderHome();
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe("60");
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("false");
    fireEvent.change(screen.getByLabelText("Tempo"), { target: { value: "175" } });
    fireEvent.blur(screen.getByLabelText("Tempo"));
    fireEvent.click(screen.getByRole("switch", { name: "Metronome", hidden: true }));
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("true");
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!)).toEqual({ tempo: 175, meter: { numerator: 4, denominator: 4 } });
    cleanup();
    renderHome();
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe("175");
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("false");
  });

  it("keeps the active tempo unchanged while typing and commits on Enter or blur", () => {
    saveCalibration(); renderHome();
    const input = screen.getByLabelText("Tempo") as HTMLInputElement;
    const stored = () => JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!).tempo;
    expect(stored()).toBe(60);
    fireEvent.change(input, { target: { value: "75" } });
    expect(input.value).toBe("75"); expect(stored()).toBe(60);
    fireEvent.keyDown(input, { key: "Enter" }); expect(stored()).toBe(75);
    fireEvent.change(input, { target: { value: "90" } }); expect(stored()).toBe(75);
    fireEvent.blur(input); expect(stored()).toBe(90);
    fireEvent.change(input, { target: { value: "10" } }); fireEvent.blur(input);
    expect(input.value).toBe("90"); expect(stored()).toBe(90);
    expect(screen.getByRole("alert", { hidden: true }).textContent).toContain("Tempo unchanged");
  });

  it.each([
    "broken JSON", "null", "[]",
    JSON.stringify({ tempo: 19, metronome: false }),
    JSON.stringify({ tempo: 301, metronome: false }),
    JSON.stringify({ tempo: 120.5, metronome: false }),
    JSON.stringify({ tempo: "120", metronome: false }),
  ])("uses defaults for invalid stored settings: %s", (raw) => {
    localStorage.setItem(storageKey("playback-settings", 1), raw);
    renderHome();
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe("60");
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("false");
  });

  it.each([true, false, "invalid"])("ignores an old stored metronome value (%s) while restoring tempo", metronome => {
    localStorage.setItem(storageKey("playback-settings", 1), JSON.stringify({ tempo: 180, metronome }));
    renderHome();
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe("180");
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("false");
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!)).toEqual({ tempo: 180, meter: { numerator: 4, denominator: 4 } });
  });

  it.each([20, 300])("restores valid boundary tempo %s", (tempo) => {
    localStorage.setItem(storageKey("playback-settings", 1), JSON.stringify({ tempo, metronome: true }));
    renderHome();
    expect((screen.getByLabelText("Tempo") as HTMLInputElement).value).toBe(String(tempo));
  });

  it("rejects invalid input and keeps controls usable when settings storage fails", () => {
    // Calibration still loads; only the playback settings storage fails.
    saveCalibration();
    const read = window.localStorage.getItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "getItem").mockImplementation((key: string) => {
      if (key === CALIBRATION_KEY) return read(key);
      throw new Error("blocked");
    });
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    renderHome();
    const input = screen.getByLabelText("Tempo") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "350" } });
    fireEvent.blur(input);
    expect(input.value).toBe("60");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(input, { target: { value: "10" } });
    fireEvent.blur(input);
    expect(input.value).toBe("60");
    fireEvent.change(input, { target: { value: "90" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input.getAttribute("aria-invalid")).toBe("false");
    fireEvent.click(screen.getByRole("switch", { name: "Metronome", hidden: true }));
    expect(screen.getByRole("switch", { name: "Metronome", hidden: true }).getAttribute("aria-checked")).toBe("true");
  });

  it("allows intermediate digits and empty input without changing saved tempo", () => {
    saveCalibration(); renderHome();
    const input = screen.getByLabelText("Tempo") as HTMLInputElement;
    const key = storageKey("playback-settings", 1);
    for (const value of ["", "1", "12", "120"]) {
      fireEvent.change(input, { target: { value } });
      expect(input.value).toBe(value);
      expect(JSON.parse(localStorage.getItem(key)!).tempo).toBe(60);
    }
    fireEvent.keyDown(input, { key: "Enter" });
    expect(JSON.parse(localStorage.getItem(key)!).tempo).toBe(120);
  });

  it.each(["", "19", "301", "120.5"])("rejects committed invalid tempo %s and Escape restores active value", value => {
    saveCalibration(); renderHome();
    const input = screen.getByLabelText("Tempo") as HTMLInputElement;
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
    expect(input.value).toBe("60");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Enter a whole number from 20 to 300 BPM. Tempo unchanged.")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!).tempo).toBe(60);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.value).toBe("60");
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });

  it("restores the applied tempo after an invalid Enter commit", () => {
    saveCalibration(); renderHome();
    const input = screen.getByLabelText("Tempo") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "90" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "350" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input.value).toBe("90");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!).tempo).toBe(90);
  });

  it.each([20, 300])("commits boundary tempo %s on blur", value => {
    saveCalibration(); renderHome();
    const input = screen.getByLabelText("Tempo") as HTMLInputElement;
    fireEvent.change(input, { target: { value: String(value) } }); fireEvent.blur(input);
    expect(JSON.parse(localStorage.getItem(storageKey("playback-settings", 1))!).tempo).toBe(value);
  });

  it("shows the welcome modal on the first visit only", () => {
    renderHome();
    const welcome = screen.getByRole("dialog", { name: "Welcome to MakeShift" });
    expect(within(welcome).getAllByRole("button").map((button) => button.textContent)).toEqual(["Go to Tutorial", "Skip"]);
    expect(welcome.textContent).toBe(
      "Welcome to Your paper piano.Go to TutorialSkipAllow camera access when your browser asks.",
    );
    expect(welcome.classList.contains("inset-0")).toBe(true);
    expect(within(welcome).getByRole("img", { name: "MakeShift" }).getAttribute("src")).toContain("makeshift-logo.svg");
    expect(within(welcome).getByText("Go to Tutorial").classList.contains("ms-key-primary")).toBe(true);
    fireEvent.click(within(welcome).getByText("Skip"));
    expect(screen.queryByRole("dialog", { name: "Welcome to MakeShift" })).toBeNull();

    cleanup();
    renderHome();
    expect(screen.queryByRole("dialog", { name: "Welcome to MakeShift" })).toBeNull();
  });

  it("opens the tutorial from the welcome screen", () => {
    renderHome();
    fireEvent.click(screen.getByText("Go to Tutorial"));
    expect(screen.queryByRole("dialog", { name: "Welcome to MakeShift" })).toBeNull();
    const tour = screen.getByRole("dialog", { name: "Tutorial" });
    expect(within(tour).getByText("Step 1 of 4")).toBeTruthy();
    fireEvent.click(within(tour).getByText("Back"));
    expect(within(tour).getByRole("button", { name: "Set up" }).classList.contains("ms-key-primary")).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });

  it("opens the tutorial from the Tutorial tab and returns focus on Escape", () => {
    localStorage.setItem("hasVisited", "true");
    renderHome();
    const tab = screen.getByRole("button", { name: "Tutorial" });
    tab.focus();
    fireEvent.click(tab);
    expect(screen.getByRole("dialog", { name: "Tutorial" })).toBe(document.activeElement);
    expect(screen.getByRole("button", { name: "Set up" }).classList.contains("ms-key-primary")).toBe(false);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(tab);
  });

  it("opens the tutorial instead of the welcome screen for ?tutorial=1", () => {
    window.history.replaceState(null, "", "/?tutorial=1");
    renderHome();
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Welcome to MakeShift" })).toBeNull();
    expect(window.location.search).toBe("");
    expect(localStorage.getItem("hasVisited")).toBe("true");

    cleanup();
    window.history.replaceState(null, "", "/?tutorial=1");
    renderHome();
    expect(screen.getByRole("heading", { name: "Learn how to" })).toBeTruthy();
  });

  it.each([
    ["Set up", ["print", "camera", "scan", "sound"]],
    ["Record", ["record", "stop", "recordings"]],
    ["Use pedals", ["pedals", "pedal-keys", "camera"]],
  ])("highlights every %s tutorial target on Home, then closes", async (flow, targets) => {
    localStorage.setItem("hasVisited", "true");
    calibration.valid = true;
    saveCalibration();
    renderHome();
    act(() => vi.advanceTimersByTime(0));
    fireEvent.click(screen.getByRole("button", { name: "Tutorial" }));
    const tour = screen.getByRole("dialog", { name: "Tutorial" });
    fireEvent.click(within(tour).getByRole("button", { name: flow }));
    targets.forEach((target, i) => {
      const lit = [...document.querySelectorAll("[data-tour-active]")];
      expect(lit.map((el) => el.getAttribute("data-tour"))).toEqual([target]);
      if (i < targets.length - 1) fireEvent.click(within(tour).getByText("Next"));
    });
    // Set up finishes only once sound is on (#325 review).
    if (flow === "Set up") {
      expect(within(tour).getByText("Done")).toHaveProperty("disabled", true);
      await act(async () => {
        fireEvent.click(within(tour).getByRole("button", { name: "Turn on sound" }));
      });
    } else {
      fireEvent.click(within(tour).getByText("Done"));
    }
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector("[data-tour-active]")).toBeNull();
  });

  it("leaves the scan step to calibrate and resumes there after the trip", () => {
    localStorage.setItem("hasVisited", "true");
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Tutorial" }));
    fireEvent.click(screen.getByRole("button", { name: "Set up" }));
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByText("Next"));
    expect(screen.getByText("Next")).toHaveProperty("disabled", true);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Scan keyboard" }));
    expect(push).toHaveBeenCalledWith("/calibration");

    // Back without calibrating: same step, still locked.
    cleanup();
    renderHome();
    expect(screen.getByRole("heading", { name: "Scan the keyboard" })).toBeTruthy();
    expect(screen.getByText("Next")).toHaveProperty("disabled", true);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Scan keyboard" }));

    cleanup();
    saveCalibration();
    renderHome();
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Scan the keyboard" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });

    // Resumes once only.
    cleanup();
    renderHome();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("turns on piano audio with A once playing is ready, also during the tutorial", async () => {
    localStorage.setItem("hasVisited", "true");
    calibration.valid = true;
    saveCalibration();
    renderHome();
    act(() => vi.advanceTimersByTime(0));
    const sound = screen.getByRole("button", { name: "Turn on sound" });
    expect(sound.getAttribute("aria-keyshortcuts")).toBe("A");
    fireEvent.keyDown(document.body, { code: "KeyA", key: "a", ctrlKey: true });
    fireEvent.keyDown(screen.getByLabelText("Tempo"), { code: "KeyA", key: "a" });
    expect(screen.getByRole("button", { name: "Turn on sound" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tutorial" }));
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("dialog", { name: "Tutorial" }), { code: "KeyA", key: "a" });
    });
    expect(screen.queryByRole("button", { name: "Turn on sound" })).toBeNull();
  });

  it("ignores A before calibration and under other dialogs", async () => {
    renderHome();
    await act(async () => { fireEvent.keyDown(document.body, { code: "KeyA", key: "a" }); });
    fireEvent.click(screen.getByText("Skip"));
    await act(async () => { fireEvent.keyDown(document.body, { code: "KeyA", key: "a" }); });
    expect(screen.getByRole("button", { name: "Turn on sound" })).toBeTruthy();
  });

  it("hides the calibrate-first prompts while the tutorial is open", () => {
    localStorage.setItem("hasVisited", "true");
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Tutorial" }));
    expect(screen.queryByRole("heading", { name: "Calibrate first!" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Calibrate first to play" })).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("heading", { name: "Calibrate first!" })).toBeTruthy();
  });

  it("opens the calibration intro from the Calibration tab and navigates", () => {
    localStorage.setItem("hasVisited", "true");
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Calibration" }));
    expect(screen.getByText("Before you begin")).toBeTruthy();
    fireEvent.click(screen.getByText("Begin calibration"));
    expect(push).toHaveBeenCalledWith("/calibration");
  });

  it("moves focus into the welcome dialog, keeps Tab inside, and closes on Escape", () => {
    renderHome();
    const dialog = screen.getByRole("dialog", { name: "Welcome to MakeShift" });
    expect(document.activeElement).toBe(dialog);

    const first = screen.getByText("Go to Tutorial");
    const last = screen.getByText("Skip");
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("returns focus to the Calibration tab when the calibration intro closes", () => {
    localStorage.setItem("hasVisited", "true");
    renderHome();
    const tab = screen.getByRole("button", { name: "Calibration" });
    tab.focus();
    fireEvent.click(tab);
    const dialog = screen.getByRole("dialog", { name: "Before you begin" });
    expect(document.activeElement).toBe(dialog);
    // Tab from the dialog itself lands on its first control, not the page behind.
    document.body.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(tab);
  });

  it("prompts for calibration over a ready, uncalibrated camera", () => {
    localStorage.setItem("hasVisited", "true");
    renderHome();
    expect(screen.getByRole("heading", { name: "Calibrate first!" })).toBeTruthy();
    // Locked recording only shakes; the camera card starts calibration.
    fireEvent.click(screen.getByRole("button", { name: "Calibrate first to play" }));
    expect(screen.queryByText("Before you begin")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start calibration" }));
    expect(screen.getByText("Before you begin")).toBeTruthy();
  });

  it("hides the calibrate-first prompts once a calibration is saved", () => {
    localStorage.setItem("hasVisited", "true");
    saveCalibration();
    renderHome();
    expect(screen.queryByRole("heading", { name: "Calibrate first!" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Calibrate first to play" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Calibrate first to set tempo and metronome" })).toBeNull();
  });

  it("shows camera error feedback", () => {
    localStorage.setItem("hasVisited", "true");
    camera.value = {
      ...camera.value,
      cameraReady: false,
      status: "error",
      error: { kind: "denied", title: "Camera access blocked", detail: "Allow access." },
    };
    renderHome();
    expect(screen.getByText("Camera access blocked")).toBeTruthy();
  });

  it.each([false, true])("saves a stopped take and supports quota retry (quota=%s)", async (quota) => {
    localStorage.setItem("hasVisited", "true");
    calibration.valid = true;
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(validCalibration()));
    renderHome();
    // Exercise recording with the metronome explicitly on via simulated audio.
    fireEvent.click(screen.getByRole("switch", { name: "Metronome", hidden: true }));

    // Play awaits audio initialization before starting the count-in.
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Start recording"));
    });
    expect(screen.queryByText("1", { selector: "span.ms-beat" })).toBeNull();
    act(() => vi.advanceTimersByTime(0));
    expect(screen.getByText("1", { selector: "span.ms-beat" })).toBeTruthy();
    // One 4/4 measure at the default 60 BPM. Advanced through the simulated worklet clock.
    for (let beat = 0; beat < 4; beat++) act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("Recording started")).toBeTruthy();

    const write = quota ? vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    }) : null;
    fireEvent.click(screen.getByLabelText("Stop recording"));
    // The take is kept already; closing the question leaves it in My recordings.
    const review = screen.getByRole("dialog", { name: "Keep this recording?" });
    fireEvent.click(within(review).getByRole("button", { name: "Close" }));

    if (quota) {
      expect(screen.getByText(/Storage is full/)).toBeTruthy();
      expect(screen.getByText(/not saved/i)).toBeTruthy();
      write!.mockRestore();
      fireEvent.click(screen.getByText("Retry saving"));
      expect(screen.queryByText(/not saved/i)).toBeNull();
    }
    cleanup(); renderHome();
    fireEvent.click(within(songsPanel()).getByRole("button", { name: "My recordings (1)" }));
    fireEvent.click(screen.getByRole("button", { name: /^Untitled recording/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete this recording?" })).getByRole("button", { name: "Delete recording" }));
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(within(songsPanel()).getByRole("button", { name: "My recordings" })).toBeTruthy();
  });

  async function recordTake() {
    localStorage.setItem("hasVisited", "true");
    calibration.valid = true;
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(validCalibration()));
    renderHome();
    fireEvent.click(screen.getByRole("switch", { name: "Metronome", hidden: true }));
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Start recording"));
    });
    for (let beat = 0; beat < 4; beat++) act(() => vi.advanceTimersByTime(1000));
    fireEvent.click(screen.getByLabelText("Stop recording"));
    return screen.getByRole("dialog", { name: "Keep this recording?" });
  }

  it("asks to save after Stop and saves privately under a new name without asking for a name", async () => {
    const review = await recordTake();
    fireEvent.click(within(review).getByRole("button", { name: "Keep" }));

    const details = screen.getByRole("dialog", { name: "Save your recording" });
    fireEvent.change(within(details).getByLabelText("Recording name"), { target: { value: "Song for Mom" } });
    expect(within(details).getByRole("radio", { name: /Only me/ })).toHaveProperty("checked", true);
    expect(within(details).queryByLabelText("Your name")).toBeNull();
    fireEvent.click(within(details).getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "My recordings (1)" }));
    const card = screen.getByRole("button", { name: /^Song for Mom/ });
    expect(within(card).getByText("Only me")).toBeTruthy();
  });

  it("saves and shares to everyone, then shows the link", async () => {
    // The dev demo take has notes; a take with none can only stay private.
    // `mock=1` keeps sharing on the mock store; the API has its own spec.
    window.history.replaceState(null, "", "/?dev=1&demo=take&mock=1");
    localStorage.setItem("hasVisited", "true");
    renderHome();
    const review = screen.getByRole("dialog", { name: "Keep this recording?" });
    fireEvent.click(within(review).getByRole("button", { name: "Keep" }));
    const details = screen.getByRole("dialog", { name: "Save your recording" });
    fireEvent.change(within(details).getByLabelText("Recording name"), { target: { value: "Twinkle" } });
    fireEvent.click(within(details).getByRole("radio", { name: /Everyone/ }));
    fireEvent.change(within(details).getByLabelText("Your name"), { target: { value: "Jo" } });
    // The mock upload waits like a network call.
    await act(async () => {
      fireEvent.click(within(details).getByRole("button", { name: "Save and share" }));
      await vi.advanceTimersByTimeAsync(400);
    });

    const done = screen.getByRole("dialog", { name: "Your song is shared!" });
    expect(within(done).getByText(/\/play\//)).toBeTruthy();
    fireEvent.click(within(done).getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "My recordings (1)" }));
    // The name shared under becomes the profile's sharing name (#125),
    // shown and edited in My recordings.
    const profile = screen.getByRole("region", { name: "Sharing name" });
    expect(within(profile).getByText("Jo")).toBeTruthy();
    const card = screen.getByRole("button", { name: /^Twinkle/ });
    expect(within(card).getByText("Shared")).toBeTruthy();

    // Deleting a shared take stops its share too, so no link is left orphaned.
    fireEvent.click(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete this recording?" })).getByRole("button", { name: "Delete recording" }));
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(localStorage.getItem("makeshift:mock-shared-recordings:v1")).not.toContain("Twinkle");
    expect(localStorage.getItem("makeshift:take-shares:v1")).not.toContain("demo-take");
  });

  it("keeps a shared take and its token when stopping the share fails", async () => {
    window.history.replaceState(null, "", "/?dev=1&demo=take&mock=1");
    localStorage.setItem("hasVisited", "true");
    renderHome();
    const review = screen.getByRole("dialog", { name: "Keep this recording?" });
    fireEvent.click(within(review).getByRole("button", { name: "Keep" }));
    const details = screen.getByRole("dialog", { name: "Save your recording" });
    fireEvent.change(within(details).getByLabelText("Recording name"), { target: { value: "Twinkle" } });
    fireEvent.click(within(details).getByRole("radio", { name: /Everyone/ }));
    fireEvent.change(within(details).getByLabelText("Your name"), { target: { value: "Jo" } });
    await act(async () => {
      fireEvent.click(within(details).getByRole("button", { name: "Save and share" }));
      await vi.advanceTimersByTimeAsync(400);
    });
    // The share was made on the mock store, so its link stays there.
    const done = screen.getByRole("dialog", { name: "Your song is shared!" });
    expect(within(done).getByText(/\/play\/[\w-]+\?mock=1/)).toBeTruthy();
    fireEvent.click(within(done).getByRole("button", { name: "Done" }));
    expect(localStorage.getItem("makeshift:take-shares:v1")).toContain('"mock":true');

    // The store now fails: the take holds the only delete token, so it stays.
    window.history.replaceState(null, "", "/?dev=1&mock=error");
    fireEvent.click(screen.getByRole("button", { name: "My recordings (1)" }));
    fireEvent.click(screen.getByRole("button", { name: /^Twinkle/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete this recording?" })).getByRole("button", { name: "Delete recording" }));
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.getAllByRole("alert").some((alert) => /could not be stopped/.test(alert.textContent ?? ""))).toBe(true);
    expect(localStorage.getItem("makeshift:take-shares:v1")).toContain("demo-take");
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
  });

  it("undoes a share when this device can't keep its delete token", async () => {
    window.history.replaceState(null, "", "/?dev=1&demo=take&mock=1");
    localStorage.setItem("hasVisited", "true");
    renderHome();
    const write = localStorage.setItem.bind(localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key: string, value: string) => {
      if (key === "makeshift:take-shares:v1") throw new DOMException("full", "QuotaExceededError");
      write(key, value);
    });
    const review = screen.getByRole("dialog", { name: "Keep this recording?" });
    fireEvent.click(within(review).getByRole("button", { name: "Keep" }));
    const details = screen.getByRole("dialog", { name: "Save your recording" });
    fireEvent.change(within(details).getByLabelText("Recording name"), { target: { value: "Twinkle" } });
    fireEvent.click(within(details).getByRole("radio", { name: /Everyone/ }));
    fireEvent.change(within(details).getByLabelText("Your name"), { target: { value: "Jo" } });
    await act(async () => {
      fireEvent.click(within(details).getByRole("button", { name: "Save and share" }));
      await vi.advanceTimersByTimeAsync(800);
    });

    expect(screen.queryByRole("dialog", { name: "Your song is shared!" })).toBeNull();
    expect(within(details).getByRole("alert").textContent).toMatch(/undone/);
    expect(localStorage.getItem("makeshift:mock-shared-recordings:v1") ?? "").not.toContain("Twinkle");
  });

  it("asks for the sharing name only until it is set", async () => {
    localStorage.setItem("makeshift:profile:v1", JSON.stringify({ deviceId: "device-1", displayName: "Jo" }));
    window.history.replaceState(null, "", "/?dev=1&demo=take");
    localStorage.setItem("hasVisited", "true");
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    const details = screen.getByRole("dialog", { name: "Save your recording" });
    fireEvent.change(within(details).getByLabelText("Recording name"), { target: { value: "Twinkle" } });
    fireEvent.click(within(details).getByRole("radio", { name: /Everyone/ }));
    expect(within(details).queryByLabelText("Your name")).toBeNull();
    expect(within(details).getByText("Jo")).toBeTruthy();
    expect(within(details).getByRole("button", { name: "Save and share" })).toHaveProperty("disabled", false);
  });

  it("keeps an empty take private", async () => {
    const review = await recordTake();
    fireEvent.click(within(review).getByRole("button", { name: "Keep" }));
    const details = screen.getByRole("dialog", { name: "Save your recording" });
    expect(within(details).getByRole("radio", { name: /Everyone/ })).toHaveProperty("disabled", true);
    expect(within(details).getByText("Play a note first to share")).toBeTruthy();
  });

  it("deletes the take when the player says no", async () => {
    const review = await recordTake();
    fireEvent.click(within(review).getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete this recording?" })).getByRole("button", { name: "Delete recording" }));
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(songsPanel()).getByRole("button", { name: "My recordings" })).toBeTruthy();
  });
});
