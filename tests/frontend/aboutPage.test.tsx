// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getLatestRelease = vi.fn<() => Promise<string | null>>();
vi.mock("../../frontend/src/lib/release", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../frontend/src/lib/release")>()),
  getLatestRelease: () => getLatestRelease(),
}));

const { default: About } = await import("../../frontend/src/app/about/page");

async function renderAbout() {
  render(await About());
  return screen.getByText(/MakeShift turns paper into a piano/);
}

afterEach(() => {
  cleanup();
  getLatestRelease.mockReset();
});

describe("About page (#313)", () => {
  it("shows the latest GitHub release beside the description", async () => {
    getLatestRelease.mockResolvedValue("v0.7.1");
    const description = await renderAbout();
    expect(description.textContent).toBe(
      "MakeShift turns paper into a piano. Your webcam watches your fingers and plays the notes.",
    );
    expect(screen.getByText("Release v0.7.1")).toBeTruthy();
  });

  it("keeps only the description, version, open source note and GitHub link", async () => {
    getLatestRelease.mockResolvedValue(null);
    await renderAbout();
    expect(screen.queryByText(/release/i)).toBeNull();
    expect(screen.getByRole("heading", { name: "About MakeShift" })).toBeTruthy();
    expect(screen.getByText("Anyone can help build MakeShift.")).toBeTruthy();
    expect(screen.queryByText(/Requirements|Output/i)).toBeNull();
    const link = screen.getByRole("link", { name: /See the code on GitHub/ });
    expect(link.getAttribute("href")).toBe("https://github.com/Kakrl/MakeShift");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("offers the piano sheet download, like Home and Calibration", async () => {
    getLatestRelease.mockResolvedValue(null);
    await renderAbout();
    expect(screen.getByRole("link", { name: "Print piano sheets" }).getAttribute("href")).toBe("/piano-sheets.zip");
  });
});
