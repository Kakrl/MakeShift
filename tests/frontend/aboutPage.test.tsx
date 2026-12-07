// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { version } from "../../frontend/package.json";
import About from "../../frontend/src/app/about/page";

afterEach(cleanup);

it("shows the build's package version without fetching a release", () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  try {
    render(<About />);
    expect(screen.getByText(/MakeShift turns paper into a piano/).textContent)
      .toContain(`You’re using MakeShift v${version}.`);
    expect(screen.getByRole("link", { name: /See the code on GitHub/ }).getAttribute("href"))
      .toBe("https://github.com/Kakrl/MakeShift");
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
});
