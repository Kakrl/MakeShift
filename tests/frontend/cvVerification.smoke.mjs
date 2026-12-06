/** Synthetic browser plumbing check, not representative-camera evidence.
 * Requires a built native fixture oracle and a running production frontend. */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { visionReplayVideo } from "./visionReplayVideo.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "frontend/package.json"));
const { chromium } = require("playwright");
const directory = await mkdtemp(path.join(tmpdir(), "makeshift-cv-verification-"));
execFileSync(process.env.VISION_NATIVE_ORACLE ?? path.join(root, "build/vision/wasm_parity_native"), [directory]);
const manifest = JSON.parse(await readFile(path.join(directory, "manifest.json"), "utf8"));
const empty = manifest.steps.find(s => s.action === "frame");
const press = manifest.steps.find(s => s.expected?.pressedKeys?.length);
assert(press, "Synthetic native fixture needs a press");
const reference = await readFile(path.join(directory, empty.file));
const original = await readFile(path.join(directory, press.file));
const target = Buffer.from(reference);
// Same translation as visionLive.browser.mjs: place native contact in current rectangle.
for (let i = 0; i < original.length; i += 4) {
  if (original.readUInt32LE(i) === reference.readUInt32LE(i)) continue;
  const pixel = i / 4, x = pixel % press.width - 13, y = Math.floor(pixel / press.width) + 76;
  assert(x >= 0 && x < press.width && y >= 0 && y < press.height);
  target.writeUInt32LE(original.readUInt32LE(i), (y * press.width + x) * 4);
}
const base = process.env.MAKE_SHIFT_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true, channel: process.env.CV_BROWSER_CHANNEL ?? "chrome" });
try {
  const page = await browser.newPage();
  await page.route("**/vision-fixtures/*.rgba", route => route.fulfill({ contentType: "application/octet-stream",
    body: route.request().url().endsWith("/target.rgba") ? target : reference }));
  await page.goto(`${base}/cv-verification`);
  const png = await page.evaluate(async ({ bytes, width, height }) => {
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    context.putImageData(new ImageData(new Uint8ClampedArray(bytes), width, height), 0, 0);
    const valid = canvas.toDataURL("image/png").split(",")[1];
    context.fillStyle = "white"; context.fillRect(0, 0, width, height);
    return { valid, invalid: canvas.toDataURL("image/png").split(",")[1] };
  }, { bytes: [...reference], width: empty.width, height: empty.height });
  for (const folder of ["sheet-discovery/images", "accuracy/videos", "accuracy/labels", "latency/videos", "latency/labels"])
    await mkdir(path.join(directory, folder), { recursive: true });
  for (const [name, data] of [["valid.png", png.valid], ["blank.png", png.invalid], ["fresh.png", png.valid]])
    await writeFile(path.join(directory, "sheet-discovery/images", name), Buffer.from(data, "base64"));
  await writeFile(path.join(directory, "sheet-discovery/cases.json"), JSON.stringify([
    { image: "valid.png", expected: "pass", octaves: 1 },
    { image: "blank.png", expected: "fail", octaves: 1 },
    { image: "fresh.png", expected: "pass", octaves: 1 },
  ]));
  const clip = await visionReplayVideo(page, { emptyFile: empty.file, pressFile: "target.rgba", width: empty.width, height: empty.height });
  await writeFile(path.join(directory, "accuracy/videos/synthetic.webm"), clip);
  await writeFile(path.join(directory, "accuracy/labels/synthetic.json"), JSON.stringify({
    video: "synthetic.webm", fps: 12, octaves: 1, referenceFrame: 0, labeledRange: [1, 17], keys: { F4: [[6, 12]] },
  }));
} finally { await browser.close(); }
const results = path.join(root, "frontend/test-results/cv-verification-smoke");
await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [path.join(root, "tests/frontend/runCvVerification.mjs"), "--require-fixtures"], {
    cwd: root, stdio: "inherit", env: { ...process.env, MAKE_SHIFT_URL: base, CV_VERIFICATION_DIR: directory, CV_RESULT_DIR: results },
  });
  child.on("error", reject); child.on("exit", code => code === 0 ? resolve() : reject(new Error(`Synthetic verification exited ${code}`)));
});
const latency = JSON.parse(await readFile(path.join(results, "latency-synthetic.json"), "utf8"));
assert(latency.frameToAudioWorklet.all.count >= 1, "At least one matched note must render");
assert.equal(latency.frameToAudioWorklet.clockValid, true);
assert.deepEqual(latency.frameToAudioWorklet.missingAcknowledgments, []);
process.stdout.write("Synthetic sheet, compact accuracy, paced Vision-to-AudioWorklet: PASS (no physical accuracy claim)\n");
