// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Walkthrough from "../../frontend/src/app/tutorial/Walkthrough";
import { FLOWS, resumeAt } from "../../frontend/src/app/tutorial/flows";
import { fitsBeside, placeCard } from "../../frontend/src/app/tutorial/placeCard";

const onClose = vi.fn();

const onCalibrate = vi.fn();
const onTurnOnSound = vi.fn();

const READY = { calibration: true, scan: true, sound: true };

function open(flow: string | null = "setup", firstVisit = false, ready = READY) {
  const view = render(createElement(Walkthrough, { onClose, firstVisit, ready, onCalibrate, onTurnOnSound }));
  if (flow) fireEvent.click(document.querySelector(`[data-flow="${flow}"]`)!);
  return view;
}

function addTarget(name: string) {
  const target = document.createElement("button");
  target.dataset.tour = name;
  document.body.append(target);
  const clicked = vi.fn();
  target.addEventListener("click", clicked);
  return clicked;
}

afterEach(() => {
  cleanup();
  onClose.mockReset();
  onCalibrate.mockReset();
  onTurnOnSound.mockReset();
  document.body.replaceChildren();
});

describe("tutorial flows (#310)", () => {
  it("has separate setup, record and pedals flows", () => {
    expect(FLOWS.map(({ id }) => id)).toEqual(["setup", "record", "pedals"]);
  });

  it("prints, positions the paper, calibrates, scans, then turns on sound", () => {
    const { steps } = FLOWS[0];
    expect(steps[0].title).toBe("Download and print the paper piano sheet");
    expect(steps.map(({ target }) => target)).toEqual(["print", "camera", "calibration", "scan", "sound"]);
    expect(steps[1].body).toBe("Tilt your screen down until all four markers show.");
  });

  it("points the camera down only on the last pedal step", () => {
    const { steps } = FLOWS[2];
    expect(steps.findIndex(({ target }) => target === "camera")).toBe(steps.length - 1);
  });

  it("explains how to start, pause and stop a recording", () => {
    const copy = FLOWS[1].steps.map(({ body }) => body).join(" ");
    expect(copy).toMatch(/count-in/);
    expect(copy).toMatch(/pause or resume/);
    expect(copy).toMatch(/when you're done/);
    expect(copy).toMatch(/Download MIDI/);
  });
});

describe("walkthrough (#310)", () => {
  it("runs the print control from the highlight and moves on with focus", () => {
    const clicked = addTarget("print");
    open();
    fireEvent.click(screen.getByRole("button", { name: "Download piano sheets" }));
    expect(clicked).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: /^Position/ })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByText("Next"));
  });

  it("shows the piano sheet on the print step only", () => {
    open();
    expect(screen.getByRole("img", { name: /piano sheet/i }).getAttribute("src")).toBe("/piano-sheet-starter.svg");
    fireEvent.click(screen.getByText("Next"));
    expect(screen.queryByRole("img", { name: /piano sheet/i })).toBeNull();
  });

  it("previews other controls without running them", () => {
    const clicked = addTarget("record");
    open("record");
    fireEvent.click(document.querySelector(".ms-tour-spot")!);
    expect(clicked).not.toHaveBeenCalled();
    expect(screen.getByText("Step 2 of 3")).toBeTruthy();
  });

  it("turns on sound from the last highlight and finishes", () => {
    open();
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByRole("button", { name: "Turn on sound" }));
    expect(onTurnOnSound).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("scans from the highlight and moves on only once the scan is done (#325 review)", () => {
    const area = document.createElement("div");
    area.dataset.tour = "scan";
    const scan = document.createElement("button");
    scan.setAttribute("data-tour-run", "");
    area.append(scan);
    document.body.append(area);
    const clicked = vi.fn();
    scan.addEventListener("click", clicked);
    const view = open("setup", false, { ...READY, scan: false, sound: false });
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText("Next"));
    expect(screen.getByText<HTMLButtonElement>("Next").disabled).toBe(true);
    expect(screen.getByText(/Press/).textContent).toBe("Press Enter to scan");

    fireEvent.click(screen.getByRole("button", { name: "Scan keyboard" }));
    expect(clicked).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Scan the keyboard" })).toBeTruthy();

    view.rerender(createElement(Walkthrough, { onClose, ready: { ...READY, sound: false }, onCalibrate, onTurnOnSound }));
    expect(screen.getByRole("heading", { name: "Turn on sound" })).toBeTruthy();
  });

  it("does not finish until sound is on (#325 review)", () => {
    const view = open("setup", false, { ...READY, sound: false });
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByText("Next"));
    expect(screen.getByText<HTMLButtonElement>("Done").disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Turn on sound" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(onTurnOnSound).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();

    view.rerender(createElement(Walkthrough, { onClose, ready: READY, onCalibrate, onTurnOnSound }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not move on by itself after the player goes back", () => {
    const view = open("setup", false, { ...READY, scan: false });
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByRole("button", { name: "Scan keyboard" }));
    fireEvent.click(screen.getByText("Back"));
    view.rerender(createElement(Walkthrough, { onClose, ready: READY, onCalibrate, onTurnOnSound }));
    expect(screen.getByRole("heading", { name: "Calibrate" })).toBeTruthy();
  });

  it("does not pass the calibrate step until calibrated", () => {
    const view = open("setup", false, { ...READY, calibration: false });
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByText("Next"));
    const dialog = screen.getByRole("dialog");
    expect(screen.getByText<HTMLButtonElement>("Next").disabled).toBe(true);
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "Calibrate" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Start calibration" }));
    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onCalibrate.mock.calls).toEqual([[{ flowId: "setup", index: 2 }], [{ flowId: "setup", index: 2 }]]);
    expect(screen.getByRole("heading", { name: "Calibrate" })).toBeTruthy();

    view.rerender(createElement(Walkthrough, { onClose, ready: READY, onCalibrate }));
    fireEvent.click(screen.getByText("Next"));
    expect(screen.getByRole("heading", { name: "Scan the keyboard" })).toBeTruthy();
  });

  it("lets a developer skip calibrating", () => {
    render(createElement(Walkthrough, { onClose, ready: READY }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "1" });
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByText("Next"));
    expect(screen.queryByRole("button", { name: "Start calibration" })).toBeNull();
    fireEvent.click(screen.getByText("Next"));
    expect(screen.getByRole("heading", { name: "Scan the keyboard" })).toBeTruthy();
  });

  it("shows the laptop tilting only when the player must look down", () => {
    for (const { id, steps } of FLOWS) {
      open(id);
      for (const { target } of steps) {
        expect(screen.queryAllByRole("img", { name: /lid tilts down/ })).toHaveLength(target === "camera" ? 1 : 0);
        fireEvent.click(screen.getByText(target === steps.at(-1)!.target ? "Done" : "Next"));
      }
      cleanup();
    }
  });

  it("does not finish when the camera highlight is clicked", () => {
    open("pedals");
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByText("Next"));
    fireEvent.click(document.querySelector(".ms-tour-spot")!);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Done"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("starts with a menu, and Back from step one returns to it", () => {
    open(null);
    expect(screen.getByRole("heading").textContent).toBe("Learn how to");
    expect([...document.querySelectorAll("[data-flow]")].map((el) => el.textContent)).toEqual(["Set up1", "Record2", "Use pedals3"]);
    expect(document.querySelector("[data-tour-active]")).toBeNull();
    expect(screen.queryByText("Next")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Back"));
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    fireEvent.click(screen.getByText("Back"));
    expect(screen.getByRole("heading").textContent).toBe("Learn how to");
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });

  it.each([["1", 5], ["2", 3], ["3", 3]])("picks a tutorial with %s", (key, count) => {
    open(null);
    fireEvent.keyDown(screen.getByRole("dialog"), { key });
    expect(screen.getByText(`Step 1 of ${count}`)).toBeTruthy();
  });

  it("makes Set up the main choice, on Enter too, for a first visit only", () => {
    const first = open(null, true);
    const primary = () => [...document.querySelectorAll("[data-flow].ms-key-primary")].map((el) => el.getAttribute("data-flow"));
    expect(primary()).toEqual(["setup"]);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
    first.unmount();

    open(null);
    expect(primary()).toEqual([]);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    expect(screen.getByRole("heading").textContent).toBe("Learn how to");
  });

  it("turns on the glide only after the first placement", async () => {
    open();
    const tour = screen.getByRole("dialog");
    expect(document.querySelector<HTMLElement>(".ms-tour-card")!.style.transform).toMatch(/^translate/);
    expect(tour.hasAttribute("data-ready")).toBe(false);
    await vi.waitFor(() => expect(tour.hasAttribute("data-ready")).toBe(true));
  });

  it("moves with Enter and the arrow keys, and ignores a held Enter", () => {
    open();
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(screen.getByRole("heading", { name: /^Position/ })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Enter", repeat: true });
    expect(screen.getByRole("heading", { name: /^Position/ })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(screen.getByText("Step 2 of 5")).toBeTruthy();
    for (let i = 0; i < 4; i++) fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("leaves Enter to a focused button, so it acts once", () => {
    open();
    fireEvent.keyDown(screen.getByText("Next"), { key: "Enter" });
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
  });

  it("downloads the sheet with D on the print step only", () => {
    const clicked = addTarget("print");
    open();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "d" });
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "d" });
    expect(clicked).toHaveBeenCalledOnce();
    expect(screen.getByText("Step 2 of 5")).toBeTruthy();
  });

  it("stays usable without speech support", () => {
    open();
    expect(screen.queryByRole("button", { name: /voice/ })).toBeNull();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "t" });
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
  });

  it("locks page scroll only while open", () => {
    const { unmount } = open();
    expect(document.documentElement.style.overflow).toBe("hidden");
    unmount();
    expect(document.documentElement.style.overflow).toBe("");
  });
});

describe("read aloud (#310)", () => {
  const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: vi.fn(() => voices) };
  const voices = [
    { name: "remote", lang: "en-US", localService: false, default: true },
    { name: "french", lang: "fr-FR", localService: true, default: false },
    { name: "local", lang: "en-GB", localService: true, default: false },
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("speechSynthesis", synth);
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    synth.speak.mockClear();
    synth.cancel.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const spoken = () => {
    act(() => vi.advanceTimersByTime(100));
    return synth.speak.mock.calls.map(([utterance]) => utterance.text);
  };

  const toLookDown = () => {
    const view = open();
    fireEvent.click(screen.getByText("Next"));
    return view;
  };

  it("reads only the look-down step, with an on-device English voice", () => {
    open();
    expect(spoken()).toEqual([]);
    expect(screen.queryByRole("button", { name: /voice/ })).toBeNull();
    fireEvent.click(screen.getByText("Next"));
    const line = "Position the paper in camera view. Tilt your screen down until all four markers show. Press Enter to go to the next step.";
    expect(spoken()).toEqual([line]);
    fireEvent.click(screen.getByText("Next"));
    expect(screen.queryByRole("button", { name: /voice/ })).toBeNull();
    expect(spoken()).toEqual([line]);
    expect(synth.speak.mock.calls[0][0].voice.name).toBe("local");
  });

  it("says to press A for piano audio", () => {
    const sound = FLOWS[0].steps.find(({ target }) => target === "sound")!;
    expect(sound.body).toMatch(/press A to turn on audio/);
  });

  it("stops and stays off after T, until T turns it back on", () => {
    const first = toLookDown();
    expect(spoken()).toHaveLength(1);
    synth.cancel.mockClear();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "t" });
    expect(synth.cancel).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Press T to turn on voice" })).toBeTruthy();
    first.unmount();

    toLookDown();
    expect(spoken()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Press T to turn on voice" }));
    expect(spoken()).toHaveLength(2);
  });

  it("says to tap, not press Enter, on a touch screen", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(hover: none) and (pointer: coarse)" }));
    toLookDown();
    expect(spoken()).toEqual(["Position the paper in camera view. Tilt your screen down until all four markers show. Tap Next to go to the next step."]);
    expect(screen.queryByText(/Enter/)).toBeNull();
    expect(screen.getByRole("button", { name: "Turn off voice" })).toBeTruthy();
  });

  it("stops reading when the tutorial closes", () => {
    const { unmount } = toLookDown();
    synth.cancel.mockClear();
    unmount();
    expect(synth.cancel).toHaveBeenCalled();
    expect(spoken()).toEqual([]);
  });

  it("never says click here aloud", () => {
    const aloud = FLOWS.flatMap(({ steps }) => steps).filter(({ lookDown }) => lookDown);
    expect(aloud.map(({ target }) => target)).toEqual(["camera", "camera"]);
    for (const { body } of aloud) expect(body).not.toMatch(/click here/i);
  });
});

describe("resumeAt", () => {
  it("moves past calibrate only once calibrated, and never past the last step", () => {
    expect(resumeAt({ flowId: "setup", index: 2 }, false)).toEqual({ flowId: "setup", index: 2 });
    expect(resumeAt({ flowId: "setup", index: 2 }, true)).toEqual({ flowId: "setup", index: 3 });
    expect(resumeAt({ flowId: "setup", index: 4 }, true)).toEqual({ flowId: "setup", index: 4 });
  });
});

describe("placeCard", () => {
  it("knows when a card fits above or below", () => {
    expect(fitsBeside({ top: 320, bottom: 380 }, 340, 700)).toBe(false);
    expect(fitsBeside({ top: 600, bottom: 660 }, 340, 700)).toBe(true);
  });

  const card = { width: 340, height: 200 };
  const view = { width: 1440, height: 900 };

  it.each([
    ["below", { left: 600, top: 100, width: 100, height: 40 }, { left: 480, top: 158 }],
    ["above", { left: 600, top: 800, width: 100, height: 40 }, { left: 480, top: 582 }],
    ["left", { left: 1100, top: 100, width: 300, height: 700 }, { left: 742, top: 350 }],
    ["right", { left: 20, top: 100, width: 300, height: 700 }, { left: 338, top: 350 }],
    ["centred without a target", null, { left: 550, top: 350 }],
  ])("%s", (_, target, expected) => {
    expect(placeCard(target, card, view)).toEqual(expected);
  });

  it("covers the lower edge of a target that fills the page", () => {
    expect(placeCard({ left: 60, top: 100, width: 1320, height: 720 }, card, view)).toEqual({ left: 550, top: 602 });
  });

  it.each([[320, 700], [390, 844]])("stays on a %sx%s screen", (width, height) => {
    const size = { width: Math.min(340, width - 24), height: 220 };
    const at = placeCard({ left: width - 60, top: height - 50, width: 80, height: 48 }, size, { width, height });
    expect(at.left).toBeGreaterThanOrEqual(12);
    expect(at.left + size.width).toBeLessThanOrEqual(width - 12);
    expect(at.top + size.height).toBeLessThanOrEqual(height - 12);
  });
});
