/* 4.2.2 and PROFILE-02: production My recordings tab, local storage only.
 * Run after build/start: cd frontend && node ../tests/frontend/myRecordings.browser.mjs
 */
import assert from "node:assert/strict";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const origin = process.env.MAKE_SHIFT_URL ?? "http://127.0.0.1:3000";
const RECORDINGS_KEY = "makeshift:recordings:v1";
const PROFILE_KEY = "makeshift:profile:v1";
const TAKES = [
  {
    id: "my-recordings-newer", name: "Morning scales", bpm: 120,
    meter: { numerator: 4, denominator: 4 }, createdAt: "2026-11-02T10:00:00.000Z",
    notes: [
      { pitch: "C4", velocity: 80, startMs: 0, durationMs: 2000 },
      { pitch: "E4", velocity: 70, startMs: 2000, durationMs: 2000 },
      { pitch: "G4", velocity: 60, startMs: 4000, durationMs: 2000 },
    ],
  },
  {
    id: "my-recordings-older", name: "Evening tune", bpm: 90,
    createdAt: "2026-11-01T10:00:00.000Z",
    notes: [{ pitch: "A3", velocity: 50, startMs: 0, durationMs: 1000 }],
  },
];

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "chromium", headless: true });

async function openPage(takes = null) {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const unexpectedApi = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/recordings" && route.request().method() === "GET")
      return route.fulfill({ json: { recordings: [], nextCursor: null } });
    unexpectedApi.push(`${route.request().method()} ${url.pathname}`);
    return route.fulfill({ status: 404, json: { error: "not stubbed" } });
  });
  await page.addInitScript((takes) => {
    localStorage.setItem("hasVisited", "true");
    if (takes && localStorage.getItem("makeshift:recordings:v1") === null)
      localStorage.setItem("makeshift:recordings:v1", JSON.stringify(takes));
  }, takes);
  return { context, page, errors, unexpectedApi };
}

async function openMine(page, label) {
  await page.getByRole("button", { name: label, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Songs" });
  const tab = dialog.getByRole("tab", { name: "My recordings", exact: true });
  await tab.waitFor();
  assert.equal(await tab.getAttribute("aria-selected"), "true", "My recordings tab is selected");
  return dialog;
}

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const position = (dialog) =>
  dialog.getByRole("slider", { name: "Song position" }).getAttribute("aria-valuenow").then(Number);

try {
  {
    const { context, page, errors, unexpectedApi } = await openPage(TAKES);
    await page.goto(origin);
    const dialog = await openMine(page, "My recordings (2)");

    const cards = dialog.getByRole("tabpanel").getByRole("listitem");
    assert.equal(await cards.count(), 2, "both saved takes are listed");
    assert.match(await cards.nth(0).innerText(), /Morning scales[\s\S]*3 notes/);
    assert.match(await cards.nth(1).innerText(), /Evening tune[\s\S]*1 notes?/);

    await dialog.getByRole("button", { name: /^Morning scales/ }).click();
    assert.equal(await dialog.getByRole("heading", { level: 3, name: "Morning scales" }).isVisible(), true);

    const play = dialog.getByRole("button", { name: "Play", exact: true });
    const pause = dialog.getByRole("button", { name: "Pause", exact: true });
    await play.click();
    await pause.waitFor();
    await page.waitForFunction(() =>
      Number(document.querySelector('[role="slider"][aria-label="Song position"]')?.getAttribute("aria-valuenow")) > 250);
    await pause.click();
    await play.waitFor();
    const stoppedAt = await position(dialog);
    await page.waitForTimeout(500);
    assert.equal(await position(dialog), stoppedAt, "position holds after Pause");
    assert.equal(await dialog.getByText(/Sound could not start/).count(), 0);

    const pending = page.waitForEvent("download", { timeout: 10_000 });
    await dialog.getByRole("button", { name: "Download MIDI", exact: true }).click();
    const download = await pending;
    assert.equal(await download.failure(), null);
    assert.equal(download.suggestedFilename(), "Morning scales.mid");
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    assert.equal(bytes.toString("ascii", 0, 4), "MThd");
    assert.equal(bytes.readUInt32BE(4), 6);
    assert.equal(bytes.toString("ascii", 14, 18), "MTrk");
    assert.equal(bytes.readUInt32BE(18), bytes.length - 22);
    await download.delete();

    await dialog.getByRole("button", { name: "Rename", exact: true }).click();
    const nameField = dialog.getByLabel("Recording name", { exact: true });
    await nameField.fill("  Renamed scales  ");
    await nameField.press("Enter");
    await dialog.getByRole("heading", { level: 3, name: "Renamed scales", exact: true }).waitFor();
    assert.equal((await stored(page, RECORDINGS_KEY)).find((t) => t.id === TAKES[0].id).name, "Renamed scales");

    await page.reload();
    await openMine(page, "My recordings (2)");
    assert.equal(await dialog.getByRole("button", { name: /^Renamed scales/ }).count(), 1, "rename survives reload");

    await dialog.getByRole("button", { name: /^Evening tune/ }).click();
    const remove = dialog.getByRole("button", { name: "Delete", exact: true });
    await remove.click();
    let confirm = page.getByRole("alertdialog", { name: "Delete this recording?" });
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await confirm.waitFor({ state: "hidden" });
    assert.equal((await stored(page, RECORDINGS_KEY)).length, 2, "Cancel keeps the take");
    await remove.click();
    confirm = page.getByRole("alertdialog", { name: "Delete this recording?" });
    await confirm.getByRole("button", { name: "Delete recording", exact: true }).click();
    await dialog.getByRole("tab", { name: "My recordings", exact: true }).waitFor();
    assert.equal(await dialog.getByRole("tabpanel").getByRole("listitem").count(), 1);
    assert.equal(await dialog.getByRole("button", { name: /^Evening tune/ }).count(), 0);
    assert.deepEqual((await stored(page, RECORDINGS_KEY)).map((t) => t.id), [TAKES[0].id]);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "My recordings (1)", exact: true }).waitFor();

    assert.deepEqual(errors, []);
    assert.deepEqual(unexpectedApi, []);
    console.log("PASS: 4.2.2 My recordings tab lists takes; Play/Pause, Download MIDI (MThd), rename and confirmed delete work");
    await context.close();
  }

  {
    const { context, page, errors, unexpectedApi } = await openPage();
    await page.goto(origin);
    const dialog = await openMine(page, "My recordings");
    const panel = dialog.getByRole("region", { name: "Sharing name" });
    await panel.getByText("No sharing name yet").waitFor();
    const created = await stored(page, PROFILE_KEY);
    assert.match(created.deviceId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(created.displayName, "");

    await panel.getByRole("button", { name: "Set name", exact: true }).click();
    await panel.getByLabel("Sharing name", { exact: true }).fill("  Ada  ");
    await panel.getByRole("button", { name: "Save sharing name", exact: true }).click();
    await panel.getByText("Sharing as Ada", { exact: true }).waitFor();
    assert.deepEqual(await stored(page, PROFILE_KEY), { deviceId: created.deviceId, displayName: "Ada" });

    await page.reload();
    await openMine(page, "My recordings");
    await panel.getByText("Sharing as Ada", { exact: true }).waitFor();
    assert.deepEqual(await stored(page, PROFILE_KEY), { deviceId: created.deviceId, displayName: "Ada" });

    await panel.getByRole("button", { name: "Edit", exact: true }).click();
    const field = panel.getByLabel("Sharing name", { exact: true });
    assert.equal(await field.inputValue(), "Ada");
    await field.fill("Grace");
    await panel.getByRole("button", { name: "Save sharing name", exact: true }).click();
    await panel.getByText("Sharing as Grace", { exact: true }).waitFor();
    assert.deepEqual(await stored(page, PROFILE_KEY), { deviceId: created.deviceId, displayName: "Grace" });

    await page.reload();
    await openMine(page, "My recordings");
    await panel.getByText("Sharing as Grace", { exact: true }).waitFor();
    assert.equal((await stored(page, PROFILE_KEY)).deviceId, created.deviceId);

    assert.deepEqual(errors, []);
    assert.deepEqual(unexpectedApi, []);
    console.log("PASS: PROFILE-02 sharing name set (trimmed), kept on reload, renamed via Edit; profile ID unchanged");
    await context.close();
  }
} finally {
  await browser.close();
}
