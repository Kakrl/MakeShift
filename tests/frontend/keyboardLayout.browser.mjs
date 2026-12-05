import assert from "node:assert/strict";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chromium", args: [
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
] });
try {
  const page = await browser.newPage();
  const origin = process.env.MAKE_SHIFT_URL ?? "http://127.0.0.1:3000";
  await page.addInitScript(() => localStorage.setItem("hasVisited", "true"));
  await page.goto(`${origin}/calibration`);
  assert.equal(await page.getByLabel("Lowest C", { exact: true }).count(), 0);
  for (const octaves of [1, 2, 3]) {
    await page.locator("#paper-octaves").selectOption(String(octaves));
    await page.locator("#octave-count").selectOption(String(octaves));
    await page.goto(origin);
    const lowestC = page.getByLabel("Lowest C", { exact: true });
    await lowestC.selectOption("60");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("makeshift:keyboard-layout:v1")));
    assert.deepEqual({ paperOctaves: saved.octaves, paperFitOverride: false, ...saved },
      { octaves, startingMidi: 60, whiteKeys: 7 * octaves + 1,
      paperOctaves: octaves, paperFitOverride: false });
    await page.reload();
    assert.equal(await lowestC.inputValue(), "60");
    await page.goto(`${origin}/calibration`);
    assert.equal(await page.locator("#octave-count").inputValue(), String(octaves));
    assert.equal(await page.locator("#paper-octaves").inputValue(), String(octaves));
  }
  await page.locator("#paper-octaves").selectOption("1");
  await page.getByRole("alert").filter({ hasText: "does not fit" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Next step", exact: true }).count(), 0);
  await page.getByRole("checkbox", { name: "Allow the full keyboard to extend beyond my paper" }).check();
  assert.equal(await page.getByRole("button", { name: "Next step", exact: true }).count(), 1);
  await page.reload();
  assert.equal(await page.getByRole("checkbox").isChecked(), true);
  const prior = await page.evaluate(() => {
    const calibration = {
      version: 2, coordinates: "unmirrored-frame-pixels/marker-unit-square",
      sheet: "aruco-0-3-white-keys-v1", detector: "vision-reference-v1",
      layout: { octaves: 3, startingMidi: 60, whiteKeys: 22, paperOctaves: 3 },
      camera: { deviceId: "fixture", width: 640, height: 480, facingMode: "" },
      corners: [{ x: 80, y: 60 }, { x: 560, y: 60 }, { x: 560, y: 420 }, { x: 80, y: 420 }],
    };
    const bytes = JSON.stringify(calibration);
    localStorage.setItem("makeshift.calibration.v2", bytes);
    localStorage.setItem("depthCalibrationLines", "legacy fixture");
    return bytes;
  });
  await page.goto(origin);
  const nextC = page.getByLabel("Lowest C", { exact: true });
  await nextC.selectOption("72");
  const options = await nextC.locator("option").evaluateAll(options => options.map(option => Number(option.value)));
  assert.deepEqual(options, [0, 12, 24, 36, 48, 60, 72, 84]);
  assert.equal(await page.evaluate(() => localStorage.getItem("makeshift.calibration.v2")), prior);
  await page.setViewportSize({ width: 320, height: 800 });
  const control = await nextC.boundingBox();
  assert(control && control.x >= 0 && control.x + control.width <= 320);
  await nextC.selectOption("84");
  assert.equal(await nextC.inputValue(), "84");
  await page.goto(`${origin}/calibration`);
  assert.equal(await page.getByRole("checkbox").isChecked(), true);
  await page.locator("#paper-octaves").selectOption("2");
  assert.equal(await page.getByRole("checkbox").isChecked(), false);
  assert.equal(await page.getByRole("button", { name: "Next step", exact: true }).count(), 0);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem("makeshift.calibration.v2"),
    localStorage.getItem("depthCalibrationLines")]), [null, null]);
  console.info("PASS: production octave/start/paper controls, persistence, warning/override, invalidation and MIDI bounds (fake camera)");
} finally {
  await browser.close();
}
