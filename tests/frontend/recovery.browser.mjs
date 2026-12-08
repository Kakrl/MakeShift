/* #220 production UI with fake camera; physical movement/listening stays manual.
 * #312 removed saved calibration, so recovery points to Scan keyboard on Home.
 * Run after build/start: BROWSER_CHANNEL=msedge node tests/frontend/recovery.browser.mjs
 */
import assert from "node:assert/strict";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chromium",
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
try {
  const page = await browser.newPage();
  const origin = process.env.MAKE_SHIFT_URL ?? "http://127.0.0.1:3000";
  await page.addInitScript(() => {
    localStorage.setItem("hasVisited", "true");
    // A record left by the old calibration page must not bring its prompts back.
    localStorage.setItem("makeshift.calibration.v2", JSON.stringify({ version: 2 }));
  });
  await page.goto(origin);
  await page.waitForFunction(() => {
    const video = document.querySelector("video");
    return video?.readyState >= 2 && video.srcObject?.getVideoTracks()[0]?.readyState === "live";
  });
  // The fake camera shows no marker sheet; only the camera pill prompts a scan.
  const message = "Move your hands off the paper, then select Scan keyboard.";
  const status = page.locator("[data-vision-status]").filter({ hasText: message });
  await status.waitFor({ timeout: 60_000 });
  assert.equal(await page.getByText(message).count(), 1);
  assert.equal(await page.getByRole("link", { name: "Calibrate", exact: true }).count(), 0);
  assert.equal(await page.getByRole("complementary", { name: "Sheet-reference alignment" }).count(), 0);
  assert.equal(await page.getByText(/calibrat/i).count(), 0);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await status.isVisible(), true, `recovery status visible at ${width}px`);
    const box = await status.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width, `status within ${width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no ${width}px page overflow`);
  }
  // The recovery action is the keyboard-accessible Scan keyboard button.
  const scan = page.getByRole("button", { name: "Scan keyboard", exact: true });
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find(b => b.textContent === "Scan keyboard");
    return button && !button.disabled;
  }, null, { timeout: 60_000 });
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  let reached = false;
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    reached = await scan.evaluate(el => el === document.activeElement);
    if (reached) break;
  }
  assert.ok(reached, "Tab reaches Scan keyboard");
  await page.keyboard.press("Enter");
  await page.locator("[data-vision-status]").filter({ hasText: "Show all four markers." }).waitFor({ timeout: 30_000 });
  console.log(JSON.stringify({ browser: browser.version(), responsiveWidths: [320, 390, 1440],
    recoveryStatus: "passed; fake camera has no marker sheet", keyboardScan: "passed",
    announcements: "scan prompt only in the camera pill; real screen reader untested" }, null, 2));
} finally { await browser.close(); }
