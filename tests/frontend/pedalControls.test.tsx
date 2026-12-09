// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import PedalControls from "../../frontend/src/app/PedalControls";

const audio = vi.hoisted(() => ({ send: vi.fn(() => true), invalidate: null as null | (() => void) }));
vi.mock("../../frontend/src/app/audio/audioEngine", () => ({ browserAudio: {
  setPedals: audio.send,
  subscribeInvalidation: (fn: () => void) => { audio.invalidate = fn; return () => {}; },
} }));
beforeEach(() => { localStorage.clear(); audio.send.mockClear(); });
afterEach(cleanup);

const sustain = () => screen.getByRole("button", { name: "Sustain pedal" });
const pressed = (el: HTMLElement) => el.getAttribute("aria-pressed");
const releaseAll = () => screen.getByRole("button", { name: "Release all" });
const dialog = () => screen.queryByRole("dialog", { name: "Pedal keys" });
const chip = (pedal: string) => screen.getByRole("button", { name: new RegExp(`^${pedal} key:`) });
function openSettings() {
  if (!dialog()) fireEvent.click(screen.getByRole("button", { name: "Pedal keys" }));
}
function closeSettings() {
  fireEvent.click(within(dialog()!).getByRole("button", { name: "Close" }));
}
function setMode(pedal: string, mode: "Hold" | "Toggle") {
  openSettings();
  fireEvent.click(within(screen.getByRole("group", { name: `${pedal} mode` })).getByRole("button", { name: mode }));
}
// Key events target the chip so capture is proven to work inside the dialog.
function assign(code = "KeyS", pedal = "Sustain") {
  openSettings();
  fireEvent.click(chip(pedal));
  fireEvent.keyDown(chip(pedal), { code });
  fireEvent.keyUp(chip(pedal), { code });
}

it.each(["Hold", "Toggle"] as const)("requires keyup and a fresh %s pedal press after a count-in", mode => {
  const view = render(<PedalControls active />); assign();
  setMode("Sustain", mode); closeSettings();
  fireEvent.click(sustain());
  view.rerender(<PedalControls active={false} />);
  expect(pressed(sustain())).toBe("false");
  fireEvent.keyDown(window, { code: "KeyS" });
  view.rerender(<PedalControls active />);
  fireEvent.keyDown(window, { code: "KeyS", repeat: true });
  fireEvent.keyDown(window, { code: "KeyS" });
  expect(pressed(sustain())).toBe("false");
  fireEvent.keyUp(window, { code: "KeyS" });
  fireEvent.keyDown(window, { code: "KeyS" });
  expect(pressed(sustain())).toBe("true");
});
it("publishes effective recording transitions after audio and includes release-all", () => {
  const observed: unknown[] = [];
  render(<PedalControls active onTransition={state => {
    expect(audio.send).toHaveBeenLastCalledWith(state);
    observed.push({ ...state });
  }} />);
  fireEvent.click(sustain());
  fireEvent.click(releaseAll());
  expect(observed).toEqual([
    { sustain: true, sostenuto: false, soft: false },
    { sustain: false, sostenuto: false, soft: false },
  ]);
});
it("exposes three plainly named pedal keys, release-all, key chips and immediate state", () => {
  render(<PedalControls active />);
  const keys = screen.getAllByRole("button", { pressed: false });
  expect(keys.map(k => k.getAttribute("aria-label"))).toEqual(["Sustain pedal", "Sostenuto pedal", "Soft pedal"]);
  expect(keys.every(k => !/On|Off/.test(k.textContent ?? ""))).toBe(true);
  expect(screen.queryByRole("status")).toBeNull();
  expect(releaseAll().hasAttribute("disabled")).toBe(true);
  assign(); closeSettings();
  expect(sustain().textContent).toBe("SustainS");
  expect(sustain().getAttribute("aria-keyshortcuts")).toBe("S");
  fireEvent.keyDown(window, { code: "KeyS" });
  expect(pressed(sustain())).toBe("true");
  expect(releaseAll().hasAttribute("disabled")).toBe(false);
  fireEvent.click(sustain()); fireEvent.keyUp(window, { code: "KeyS" });
  expect(pressed(sustain())).toBe("true");
  fireEvent.click(releaseAll());
  expect(pressed(sustain())).toBe("false");
  expect(releaseAll().hasAttribute("disabled")).toBe(true);
});
it("disables pedal keys while inactive but keeps settings available", () => {
  render(<PedalControls active={false} />);
  expect(sustain().hasAttribute("disabled")).toBe(true);
  expect(releaseAll().hasAttribute("disabled")).toBe(true);
  openSettings();
  expect(dialog()).not.toBeNull();
});
it("cancels capture with Escape or Tab without closing, then closes on Escape", () => {
  render(<PedalControls active />); openSettings();
  fireEvent.click(chip("Sustain"));
  expect(chip("Sustain").textContent).toBe("Press a key…");
  fireEvent.keyDown(chip("Sustain"), { code: "Escape", key: "Escape" });
  expect(dialog()).not.toBeNull();
  expect(chip("Sustain").textContent).toBe("Not set");
  fireEvent.click(chip("Sustain"));
  fireEvent.keyDown(chip("Sustain"), { code: "Tab", key: "Tab" });
  expect(chip("Sustain").textContent).toBe("Not set");
  fireEvent.keyDown(dialog()!, { code: "Escape", key: "Escape" });
  expect(dialog()).toBeNull();
});
it("plays pedal keys while the tutorial is open, not under other dialogs (#325 review)", () => {
  render(<PedalControls active />); assign(); closeSettings();
  const tour = document.createElement("div");
  tour.setAttribute("role", "dialog");
  tour.className = "ms-tour";
  const other = document.createElement("div");
  other.setAttribute("role", "dialog");
  document.body.append(tour, other);
  fireEvent.keyDown(other, { code: "KeyS" });
  expect(pressed(sustain())).toBe("false");
  fireEvent.keyUp(other, { code: "KeyS" });
  fireEvent.keyDown(tour, { code: "KeyS" });
  expect(pressed(sustain())).toBe("true");
  fireEvent.keyUp(tour, { code: "KeyS" });
  tour.remove(); other.remove();
});
it("closes Pedal keys and opens the pedal tutorial from Pedal help", () => {
  const onHelp = vi.fn();
  render(<PedalControls active onHelp={onHelp} />); openSettings();
  fireEvent.click(within(dialog()!).getByRole("button", { name: "Pedal help" }));
  expect(onHelp).toHaveBeenCalledOnce();
  expect(dialog()).toBeNull();
});
it("clears one key and returns focus to its chip", () => {
  render(<PedalControls active />); assign();
  expect(chip("Sustain").textContent).toBe("S");
  fireEvent.click(screen.getByRole("button", { name: "Clear Sustain key" }));
  expect(chip("Sustain").textContent).toBe("Not set");
  expect(document.activeElement).toBe(chip("Sustain"));
  expect(screen.queryByRole("button", { name: "Clear Sustain key" })).toBeNull();
  closeSettings();
  fireEvent.keyDown(window, { code: "KeyS" });
  expect(pressed(sustain())).toBe("false");
});
it("ignores editing/IME input and releases even if focus moved to an input", () => {
  render(<PedalControls active />); assign(); closeSettings();
  const input = document.createElement("input"); document.body.append(input);
  fireEvent.keyDown(input, { code: "KeyS" });
  fireEvent.keyDown(window, { code: "KeyS", isComposing: true });
  expect(pressed(sustain())).toBe("false");
  fireEvent.keyDown(window, { code: "KeyS" }); fireEvent.keyUp(input, { code: "KeyS" });
  expect(pressed(sustain())).toBe("false"); input.remove();
});
it("clears on blur, inactive session, Stop hook and invalidation", () => {
  const clearRef = { current: null as null | (() => void) };
  const view = render(<PedalControls active clearRef={clearRef} />);
  fireEvent.click(sustain()); fireEvent.blur(window);
  expect(pressed(sustain())).toBe("false");
  fireEvent.click(sustain()); openSettings();
  fireEvent.click(screen.getByRole("button", { name: "Reset to defaults" })); closeSettings();
  expect(pressed(sustain())).toBe("false");
  fireEvent.click(sustain());
  // Lifecycle callbacks use React's synchronous event wrapper for observation.
  const button = document.createElement("button"); button.onclick = () => clearRef.current?.();
  fireEvent.click(button); expect(pressed(sustain())).toBe("false");
  fireEvent.click(sustain()); button.onclick = () => audio.invalidate?.(); fireEvent.click(button);
  expect(pressed(sustain())).toBe("false");
  fireEvent.click(sustain()); view.rerender(<PedalControls active={false} clearRef={clearRef} />);
  expect(pressed(sustain())).toBe("false");
});
it("rejects duplicate/reserved capture, persists validated modes and reports blocked storage", () => {
  const view = render(<PedalControls active />); assign();
  fireEvent.click(chip("Sostenuto"));
  fireEvent.keyDown(chip("Sostenuto"), { code: "KeyS" });
  expect(screen.getByText("S is already assigned to Sustain.").closest("[role=status]")).not.toBeNull();
  fireEvent.keyDown(chip("Sostenuto"), { code: "KeyA", shiftKey: true });
  expect(screen.getByText(/without modifier keys/).closest("[role=status]")).not.toBeNull();
  fireEvent.keyDown(chip("Sostenuto"), { code: "Escape", key: "Escape" });
  expect(chip("Sostenuto").textContent).toBe("Not set");
  setMode("Sustain", "Toggle");
  view.unmount(); render(<PedalControls active />); openSettings();
  const modes = within(screen.getByRole("group", { name: "Sustain mode" }));
  expect(pressed(modes.getByRole("button", { name: "Toggle" }))).toBe("true");
  expect(pressed(modes.getByRole("button", { name: "Hold" }))).toBe("false");
  expect(chip("Sustain").textContent).toBe("S");
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  fireEvent.click(screen.getByRole("button", { name: "Reset to defaults" }));
  expect(screen.getByText(/Storage blocked/).closest("[role=status]")).not.toBeNull(); spy.mockRestore();
});
it("falls back with feedback on corrupt storage", () => {
  localStorage.setItem("makeshift:pedal-bindings:v1", "not json");
  render(<PedalControls active />);
  expect(screen.getByRole("status").textContent).toContain("couldn't be read");
  expect(pressed(sustain())).toBe("false");
});
