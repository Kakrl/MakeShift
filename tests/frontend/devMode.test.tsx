import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import SideNav from "../../frontend/src/app/SideNav";
import { isDevMode } from "../../frontend/src/debugFlags";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function at(search: string) {
  vi.stubGlobal("window", { location: { search } });
}

it("enables dev mode only for ?dev=1 outside production", () => {
  at("?dev=1");
  expect(isDevMode()).toBe(true);
  at("?dev=0");
  expect(isDevMode()).toBe(false);
  at("");
  expect(isDevMode()).toBe(false);
  at("?dev=1");
  vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "production");
  expect(isDevMode()).toBe(false);
});

it("has no Calibration tab now that scanning calibrates on Home (#312)", () => {
  const html = renderToStaticMarkup(createElement(SideNav, { onTutorialClick: () => {} }));
  expect(html).not.toMatch(/Calibration/);
  expect(html).not.toMatch(/<button[^>]*disabled/);
});
