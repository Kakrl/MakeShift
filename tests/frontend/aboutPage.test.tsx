// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { version } from "../../frontend/package.json";
import About from "../../frontend/src/app/about/page";

afterEach(cleanup);

describe("About page (#313)", () => {
  it("shows the build's package version without fetching a release", () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    try {
      render(<About />);
      expect(screen.getByText(/MakeShift turns paper into a piano/).textContent).toBe(
        "MakeShift turns paper into a piano. Your webcam watches your fingers and plays the notes.",
      );
      expect(screen.getByText(`Release v${version}`)).toBeTruthy();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it("keeps only the description, version, open source note and GitHub link", () => {
    render(<About />);
    expect(screen.getByRole("heading", { name: "About MakeShift" })).toBeTruthy();
    expect(screen.getByText("Anyone can help build MakeShift.")).toBeTruthy();
    expect(screen.queryByText(/Requirements|Output/i)).toBeNull();
    const link = screen.getByRole("link", { name: /See the code on GitHub/ });
    expect(link.getAttribute("href")).toBe("https://github.com/Kakrl/MakeShift");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("offers the piano sheet download, like Home and Calibration", () => {
    render(<About />);
    expect(screen.getByRole("link", { name: "Print piano sheets" }).getAttribute("href")).toBe("/piano-sheets.zip");
  });
});
