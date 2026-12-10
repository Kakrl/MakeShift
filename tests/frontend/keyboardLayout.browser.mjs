import assert from "node:assert/strict";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chromium", args: [
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
] });
try {
  const page = await browser.newPage();
  const origin = process.env.MAKE_SHIFT_URL ?? "http://127.0.0.1:3000";
  await page.addInitScript(() => {
    if (localStorage.getItem("hasVisited")) return;
    localStorage.setItem("hasVisited", "true");
    localStorage.setItem("makeshift:keyboard-layout:v1", JSON.stringify({
      octaves: 2, startingMidi: 36, whiteKeys: 15, paperOctaves: 1, paperFitOverride: true,
    }));
    localStorage.setItem("makeshift:calibration-profiles:v1", JSON.stringify([{
      id: "desk", name: "Desk", octaves: 3, startingNote: 48, paperOctaves: 1,
    }]));
  });
  const lowestC = page.getByLabel("Lowest C", { exact: true });
  const keyboard = page.getByRole("button", { name: /^Keyboard: / });
  const octaveCount = page.getByLabel("Octaves", { exact: true });
  const velocity = page.getByRole("switch", { name: "Velocity", exact: true });
  const openKeyboard = async () => {
    if (await keyboard.getAttribute("aria-expanded") !== "true") await keyboard.click();
    await page.getByRole("group", { name: "Keyboard", exact: true }).waitFor();
  };
  await page.goto(origin);
  await openKeyboard();
  assert.equal(await octaveCount.inputValue(), "2");
  assert.equal(await lowestC.inputValue(), "36");
  assert.equal(await page.getByLabel("Paper octaves", { exact: true }).count(), 0);
  assert.equal(await velocity.getAttribute("aria-checked"), "false");
  await velocity.click();
  await page.reload();
  await openKeyboard();
  assert.equal(await velocity.getAttribute("aria-checked"), "true");
  await velocity.click();
  await page.locator('[data-vision-state="ready"]').waitFor();
  await page.getByLabel("Profile", { exact: true }).selectOption("desk");
  assert.equal(await octaveCount.inputValue(), "3");
  assert.equal(await lowestC.inputValue(), "48");
  assert.equal(await page.getByLabel("Profile", { exact: true }).inputValue(), "desk");
  for (const octaves of [1, 2, 3]) {
    await openKeyboard();
    await octaveCount.selectOption(String(octaves));
    assert.equal(await keyboard.getAttribute("aria-label"),
      `Keyboard: ${octaves} octave${octaves === 1 ? "" : "s"}`);
    await lowestC.selectOption("60");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("makeshift:keyboard-layout:v1")));
    assert.deepEqual(saved, { octaves, startingMidi: 60, whiteKeys: 7 * octaves + 1 });
    await page.reload();
    assert.equal(await lowestC.inputValue(), "60");
    await openKeyboard();
    assert.equal(await octaveCount.inputValue(), String(octaves));
  }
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
  assert.equal(await octaveCount.inputValue(), "3");
  assert.equal(await lowestC.inputValue(), "84");
  console.info("PASS: Home Octaves and Lowest C, legacy settings and profiles, persistence and MIDI bounds (fake camera)");
} finally {
  await browser.close();
}
