// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import KeyboardSettings from "../../frontend/src/app/KeyboardSettings";

afterEach(cleanup);

describe("keyboard settings octave help (#337)", () => {
  it("links the printed sheet guidance to the single Octaves control", () => {
    render(createElement(KeyboardSettings));
    const help = document.getElementById("octave-help")!;
    expect(help.textContent).toMatch(/octave is the 8 white keys from one C to the next/);
    expect(help.textContent).toMatch(/starter is 1, and each extension adds 1/);
    const select = screen.getByRole("combobox", { name: "Octaves" });
    expect(select.getAttribute("aria-describedby")).toBe("octave-help");
    expect(screen.queryByRole("combobox", { name: "Paper octaves" })).toBeNull();
  });
});
