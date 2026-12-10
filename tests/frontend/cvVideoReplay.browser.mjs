/* Run one labeled clip through the browser's video decoder and production CV.
 * Usage: CV_VIDEO_FILE=/path/clip.mp4 CV_SIDECAR_FILE=/path/clip.json
 *        npm run test:cv-video
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
const requireFromFrontend = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { chromium } = requireFromFrontend("playwright");

const videoPath = process.env.CV_VIDEO_FILE;
const sidecarPath = process.env.CV_SIDECAR_FILE;
assert(videoPath, "Set CV_VIDEO_FILE to an MP4 clip");
assert(sidecarPath, "Set CV_SIDECAR_FILE to its JSON sidecar");
const base = (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CV_BROWSER_CHANNEL
    ? { channel: process.env.CV_BROWSER_CHANNEL }
    : {}),
});
try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  // Stub only the OS directory picker; exercise actual canvas PNG encoding and writes.
  await page.addInitScript(() => {
    window.snapshotWrites = [];
    window.showDirectoryPicker = async () => ({ getDirectoryHandle: async (name) => {
      if (name !== "images_test_cases") throw Error("Wrong snapshot directory");
      return { getFileHandle: async (filename) => ({ createWritable: async () => ({
        write: async (blob) => {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          window.snapshotWrites.push({ filename, signature: [...bytes.slice(0, 8)], size: bytes.length });
        }, close: async () => {},
      }) }) };
    } });
  });
  await page.goto(`${base}/cv-video-replay`);
  await page.locator("#clip").setInputFiles(videoPath);
  await page.locator("#sidecar").setInputFiles(sidecarPath);
  const regionMode = process.env.CV_REGION_MODE ?? "targets";
  assert(["targets", "legacy-squares", "full-keys"].includes(regionMode),
    "Set CV_REGION_MODE to targets, legacy-squares, or full-keys");
  await page.getByLabel("Contact regions").selectOption(regionMode);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Run replay" }).click();
  const next = page.getByRole("button", { name: "Next frame", exact: true });
  await next.click();
  const current = page.getByTestId("current-frame");
  await page.waitForFunction(() => document.querySelector('[data-testid="current-frame"]').textContent !== "none");
  await next.waitFor({ state: "visible" });
  const first = Number(await current.innerText());
  await page.waitForTimeout(200);
  assert.equal(Number(await current.innerText()), first, "Paused replay must stay on the same frame");
  await next.click();
  await page.waitForFunction(frame => Number(document.querySelector('[data-testid="current-frame"]').textContent) === frame, first + 1);
  const withOverlay = await page.locator("#detection").evaluate(canvas => canvas.toDataURL());
  await page.getByRole("checkbox", { name: "Detection overlay", exact: true }).uncheck();
  const withoutOverlay = await page.locator("#detection").evaluate(canvas => canvas.toDataURL());
  assert.notEqual(withOverlay, withoutOverlay, "Overlay must change rendered pixels");
  await page.getByRole("button", { name: "Choose project folder", exact: true }).click();
  await page.getByRole("button", { name: "Save picture", exact: true }).click();
  await page.waitForFunction(() => window.snapshotWrites.length === 3);
  const writes = await page.evaluate(() => window.snapshotWrites);
  const [saved] = writes;
  assert.match(saved.filename, new RegExp(`-frame-${String(first + 1).padStart(6, "0")}-.*-raw\\.png$`));
  assert.deepEqual(saved.signature, [137, 80, 78, 71, 13, 10, 26, 10]);
  assert(saved.size > 100);
  assert(writes.some(write => write.filename.endsWith("-shadow-classes.png")));
  assert(writes.some(write => write.filename.endsWith("-shadow-heatmap.png")));
  for (const id of ["shadow-classes", "shadow-heatmap"]) {
    const panel = await page.locator(`#${id}`).evaluate(canvas => ({ width: canvas.width, height: canvas.height, frame: canvas.dataset.frame }));
    assert(panel.width > 1 && panel.width <= 640 && panel.height > 1 && panel.height <= 640);
    assert.equal(panel.frame, String(first + 1));
  }
  for (const write of writes) assert.deepEqual(write.signature, [137, 80, 78, 71, 13, 10, 26, 10]);
  await page.getByRole("checkbox", { name: "Detection overlay", exact: true }).check();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  const status = page.getByRole("status");
  const deadline = Date.now() + 10 * 60 * 1000;
  let previousStatus = "";
  while (Date.now() < deadline) {
    const currentStatus = await status.innerText();
    if (currentStatus !== previousStatus) {
      process.stdout.write(`${currentStatus}\n`);
      previousStatus = currentStatus;
    }
    if (currentStatus === "Replay complete") break;
    if (currentStatus.startsWith("Replay failed:")) {
      throw new Error(currentStatus);
    }
    await page.waitForTimeout(1000);
  }
  assert.equal(previousStatus, "Replay complete", "CV replay timed out");
  assert.deepEqual(pageErrors, [], "CV replay must not throw browser errors");
  const output = JSON.parse(await page.locator("pre").innerText());
  assert.equal(output.regionMode, regionMode);
  const outputJson = JSON.stringify(output, null, 2);
  if (process.env.CV_RESULT_FILE) await writeFile(process.env.CV_RESULT_FILE, outputJson);
  process.stdout.write(`${outputJson}\n`);
  // Cancellation must wake a paused run and permit another run without reloading.
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Run replay", exact: true }).click();
  await page.getByRole("button", { name: "Cancel replay", exact: true }).click();
  await page.getByRole("button", { name: "Run replay", exact: true }).waitFor();
  await page.waitForFunction(() => ![...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Run replay").disabled);
  await page.getByRole("button", { name: "Run replay", exact: true }).click();
  await next.click();
  await page.waitForFunction(frame => document.querySelector('[data-testid="current-frame"]').textContent === String(frame), first);
  await page.getByRole("button", { name: "Cancel replay", exact: true }).click();
  process.stdout.write("Replay pause/step/overlay/PNG/cancel/restart checks: PASS (OS picker stubbed)\n");
} finally {
  await browser.close();
}
