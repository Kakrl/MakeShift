/* Production library regression: reload/restart persistence and real MIDI downloads. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { chromium } = require("playwright");
const tempRoot = await realpath(tmpdir());
const profile = await mkdtemp(path.join(tempRoot, "makeshift-midi-"));
const options = {
  channel: process.env.MIDI_BROWSER_CHANNEL || "msedge",
  headless: true,
  acceptDownloads: true,
};
let context;
try {
  context = await chromium.launchPersistentContext(profile, options);
  let page = context.pages()[0] ?? await context.newPage();
  // This fixture tests export, so skip the first-visit welcome overlay.
  await page.addInitScript(() => {
    localStorage.setItem("hasVisited", "true");
    if (localStorage.getItem("makeshift:recordings:v1") === null) localStorage.setItem("makeshift:recordings:v1", JSON.stringify([{
      id: "export-regression", name: "Export regression", bpm: 120,
      createdAt: "2026-09-29T00:00:00.000Z",
      notes: [{ pitch: "C3", velocity: 80, startMs: 0, durationMs: 500 }],
    }]));
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000");
  // Takes live in the songs dialog: My recordings, then the take's own view.
  const openTake = async (name) => {
    await page.getByRole("button", { name: "My recordings (1)", exact: true }).click();
    await page.getByRole("dialog", { name: "Songs" }).getByRole("button", { name: new RegExp(`^${name}`) }).click();
  };
  await openTake("Export regression");
  let originalBytes;
  for (let attempt = 0; attempt < 2; attempt++) {
    const pending = page.waitForEvent("download", { timeout: 10000 });
    await page.getByRole("button", { name: "Download MIDI", exact: true }).click();
    const download = await pending;
    assert.equal(await download.failure(), null);
    assert.equal(download.suggestedFilename(), "Export regression.mid");
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    if (attempt === 0) originalBytes = bytes;
    else assert.deepEqual(bytes, originalBytes);
    assert.equal(bytes.toString("ascii", 0, 4), "MThd");
    assert.equal(bytes.readUInt32BE(4), 6);
    assert.equal(bytes.readUInt16BE(10), 1);
    assert.equal(bytes.readUInt16BE(12), 128);
    assert.equal(bytes.toString("ascii", 14, 18), "MTrk");
    assert.equal(bytes.readUInt32BE(18), bytes.length - 22);
    // Tempo 120 and 4/4; C3 on at tick 0, velocity round(80/100*127)=102;
    // C3 off at tick 128 (500 ms), then end of track.
    assert.deepEqual([...bytes.subarray(22)], [
      0, 255, 81, 3, 7, 161, 32,
      0, 255, 88, 4, 4, 2, 24, 8,
      0, 144, 48, 102,
      129, 0, 128, 48, 102,
      0, 255, 47, 0,
    ]);
    await page.getByRole("button", { name: "Export", exact: true }).waitFor({ state: "hidden" });
    await download.delete();
  }
  assert.deepEqual(errors, []);
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await page.getByLabel("Recording name", { exact: true }).fill("Renamed take");
  await page.getByLabel("Recording name", { exact: true }).press("Enter");
  await page.reload();
  await openTake("Renamed take");
  const storedBeforeRestart = await page.evaluate(() => localStorage.getItem("makeshift:recordings:v1"));
  assert.ok(storedBeforeRestart);

  // Closing the persistent context terminates its browser process. The next
  // process uses the same disk profile, with no storage-seeding init script.
  const previousBrowser = context.browser();
  const browserVersion = previousBrowser.version();
  await context.close();
  assert.equal(previousBrowser.isConnected(), false);
  context = await chromium.launchPersistentContext(profile, options);
  page = context.pages()[0] ?? await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("makeshift:recordings:v1")),
    storedBeforeRestart,
  );
  await openTake("Renamed take");
  const pending = page.waitForEvent("download", { timeout: 10000 });
  await page.getByRole("button", { name: "Download MIDI", exact: true }).click();
  const download = await pending;
  assert.equal(await download.failure(), null);
  assert.equal(download.suggestedFilename(), "Renamed take.mid");
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), originalBytes);
  await download.delete();

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete recording", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "My recordings", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(`PASS: library reload, full browser restart without reseeding, rename/delete and three exact MIDI downloads (${browserVersion})`);
} finally {
  try {
    await context?.close();
  } finally {
    // Delete only the unique temporary profile created by this runner.
    assert.equal(path.dirname(profile), tempRoot);
    assert.ok(path.basename(profile).startsWith("makeshift-midi-"));
    await rm(profile, { recursive: true, force: true });
  }
}
