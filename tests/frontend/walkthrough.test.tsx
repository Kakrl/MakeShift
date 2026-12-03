// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Walkthrough from "../../frontend/src/app/tutorial/Walkthrough";
import { FLOWS } from "../../frontend/src/app/tutorial/flows";
import { placeCard } from "../../frontend/src/app/tutorial/placeCard";

const onClose = vi.fn();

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
  document.body.replaceChildren();
});

describe("tutorial flows (#310)", () => {
  it("has separate play, record and pedals flows", () => {
    expect(FLOWS.map(({ id }) => id)).toEqual(["play", "record", "pedals"]);
  });

  it("starts play with printing, points at calibration and ends with the paper", () => {
    const { steps } = FLOWS[0];
    expect(steps[0].title).toBe("Download and print the paper piano sheet");
    expect(steps.map(({ target }) => target)).toContain("calibration");
    expect(steps.at(-1)!.title).toBe("Position the paper in camera view");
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
    render(createElement(Walkthrough, { onClose }));
    fireEvent.click(screen.getByRole("button", { name: "Download piano sheets" }));
    expect(clicked).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Calibrate" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByText("Next"));
  });

  it("previews other controls without running them", () => {
    const clicked = addTarget("calibration");
    render(createElement(Walkthrough, { onClose }));
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(document.querySelector(".ms-tour-spot")!);
    expect(clicked).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Turn on sound" })).toBeTruthy();
  });

  it("does not finish when the camera highlight is clicked", () => {
    render(createElement(Walkthrough, { onClose }));
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText("Next"));
    fireEvent.click(document.querySelector(".ms-tour-spot")!);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Done"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("goes back, and restarts at step one when the flow changes", () => {
    render(createElement(Walkthrough, { onClose }));
    expect(screen.queryByText("Back")).toBeNull();
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Back"));
    expect(screen.getByRole("heading").textContent).toMatch(/print/);
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
  });

  it("turns on the glide only after the first placement", async () => {
    render(createElement(Walkthrough, { onClose }));
    const tour = screen.getByRole("dialog");
    expect(document.querySelector<HTMLElement>(".ms-tour-card")!.style.transform).toMatch(/^translate/);
    expect(tour.hasAttribute("data-ready")).toBe(false);
    await vi.waitFor(() => expect(tour.hasAttribute("data-ready")).toBe(true));
  });

  it("locks page scroll only while open", () => {
    const { unmount } = render(createElement(Walkthrough, { onClose }));
    expect(document.documentElement.style.overflow).toBe("hidden");
    unmount();
    expect(document.documentElement.style.overflow).toBe("");
  });
});

describe("placeCard", () => {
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
