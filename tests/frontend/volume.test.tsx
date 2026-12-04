// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import VolumeControl from "../../frontend/src/app/VolumeControl";
import { changeVolume, loadVolume, validVolume, volumeGain } from "../../frontend/src/app/audio/volume";
const setVolume = vi.hoisted(() => vi.fn());
vi.mock("../../frontend/src/app/audio/audioEngine", () => ({ browserAudio: { setVolume } }));
beforeEach(() => { changeVolume(50); localStorage.clear(); setVolume.mockClear(); });
afterEach(cleanup);
it("uses unity at the default midpoint and doubles it at the maximum", () => {
  expect([0, 25, 50, 75, 100].map(volumeGain)).toEqual([0, 0.5, 1, 1.5, 2]);
  for (const bad of [-1, 101, NaN, Infinity, "100", null]) expect(validVolume(bad)).toBe(false);
  localStorage.setItem("makeshift:piano-volume:v1", '"loud"');
  expect(loadVolume()).toBe(50);
});
it("converts legacy gain and prefers the new saved scale including mute", () => {
  for (const [legacy, expected] of [[0, 0], [50, 13], [100, 50], [120, 72], [200, 100]]) {
    localStorage.setItem("makeshift:piano-volume:v1", String(legacy));
    expect(loadVolume()).toBe(expected);
  }
  localStorage.setItem("makeshift:piano-volume:v2", "101");
  expect(loadVolume()).toBe(100);
  changeVolume(0);
  expect(localStorage.getItem("makeshift:piano-volume:v2")).toBe("0");
  expect(loadVolume()).toBe(0);
});
it("labels native keyboard sliders, synchronizes copies, saves mute and reloads it", () => {
  const view = render(<><VolumeControl /><VolumeControl /></>);
  const sliders = screen.getAllByRole("slider", { name: "Volume" });
  expect(sliders[0].getAttribute("max")).toBe("100");
  expect((sliders[0] as HTMLInputElement).value).toBe("50");
  fireEvent.change(sliders[0], { target: { value: "100" } });
  expect((sliders[1] as HTMLInputElement).value).toBe("100");
  expect(setVolume).toHaveBeenLastCalledWith(100);
  fireEvent.change(sliders[1], { target: { value: "0" } });
  expect(sliders[0].getAttribute("aria-valuetext")).toBe("Muted");
  view.unmount(); render(<VolumeControl />);
  expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("0");
  expect(setVolume).toHaveBeenLastCalledWith(0);
});
it("continues adjusting when saving is blocked", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("blocked"); });
  render(<VolumeControl />);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "75" } });
  expect(setVolume).toHaveBeenLastCalledWith(75);
  expect(screen.getByText(/preference could not be saved/).textContent).toContain("could not be saved");
  vi.restoreAllMocks();
});
