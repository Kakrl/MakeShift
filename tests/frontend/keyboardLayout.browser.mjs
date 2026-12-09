import assert from "node:assert/strict";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chromium", args: [
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
] });
try {
  const page = await browser.newPage();
  const origin = process.env.MAKE_SHIFT_URL ?? "http://127.0.0.1:3000";
  await page.addInitScript(() => localStorage.setItem("hasVisited", "true"));
  const lowestC = page.getByLabel("Lowest C", { exact: true });
  const keyboard = page.getByRole("button", { name: /^Keyboard: / });
  const fit = page.getByRole("checkbox", { name: "Allow the full keyboard to extend beyond my paper" });
  const openKeyboard = async () => {
    if (await keyboard.getAttribute("aria-expanded") !== "true") await keyboard.click();
    await page.getByRole("group", { name: "Keyboard", exact: true }).waitFor();
  };
  await page.goto(origin);
  for (const octaves of [1, 2, 3]) {
    await openKeyboard();
    await page.locator("#paper-octaves").selectOption(String(octaves));
    await page.locator("#octave-count").selectOption(String(octaves));
    assert.equal(await keyboard.getAttribute("aria-label"),
      `Keyboard: ${octaves} octave${octaves === 1 ? "" : "s"}`);
    await lowestC.selectOption("60");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("makeshift:keyboard-layout:v1")));
    assert.deepEqual({ paperOctaves: saved.octaves, paperFitOverride: false, ...saved },
      { octaves, startingMidi: 60, whiteKeys: 7 * octaves + 1,
      paperOctaves: octaves, paperFitOverride: false });
    await page.reload();
    assert.equal(await lowestC.inputValue(), "60");
    await openKeyboard();
    assert.equal(await page.locator("#octave-count").inputValue(), String(octaves));
    assert.equal(await page.locator("#paper-octaves").inputValue(), String(octaves));
  }
  await page.locator("#paper-octaves").selectOption("1");
  await page.getByRole("alert").filter({ hasText: "does not fit" }).waitFor();
  await fit.check();
  await page.reload();
  await openKeyboard();
  assert.equal(await fit.isChecked(), true);
  await lowestC.selectOption("72");
  const options = await lowestC.locator("option").evaluateAll(options => options.map(option => Number(option.value)));
  assert.deepEqual(options, [0, 12, 24, 36, 48, 60, 72, 84]);
  await page.setViewportSize({ width: 320, height: 800 });
  const control = await lowestC.boundingBox();
  assert(control && control.x >= 0 && control.x + control.width <= 320);
  await lowestC.selectOption("84");
  assert.equal(await lowestC.inputValue(), "84");
  await page.reload();
  await openKeyboard();
  assert.equal(await fit.isChecked(), true);
  await page.locator("#paper-octaves").selectOption("2");
  assert.equal(await fit.isChecked(), false);
  console.info("PASS: Home Keyboard popover octave/paper controls, Lowest C, persistence, warning/override and MIDI bounds (fake camera)");
} finally {
  await browser.close();
}
