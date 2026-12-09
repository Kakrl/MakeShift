/* Deployment smoke test (#89). Run against `npm run build && npm start`
 * or a Vercel URL:
 *   MAKE_SHIFT_URL=https://make-shift-chi.vercel.app npm run test:deployment
 * MAKE_SHIFT_URL defaults to http://127.0.0.1:3000. BROWSER_CHANNEL selects
 * the browser (default "chromium": full Chromium in new headless mode; the
 * headless shell has no camera support). Install: npx playwright install chromium
 * EXPECT_DATABASE=ok additionally requires /api/health to reach Supabase.
 * Uses fake media devices; real camera and speaker checks stay manual.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const requireFromFrontend = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { chromium } = requireFromFrontend("playwright");
const base = (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);
// Each page must finish its asynchronous model/WASM setup before the test
// moves on, since the app catches those failures and displays them instead.
const INIT_TIMEOUT = 60_000;
const PAGES = {
  "/": async (page) => {
    const status = page.locator('[data-vision-state]:not([data-vision-state="loading"])');
    await status.waitFor({ state: "attached", timeout: INIT_TIMEOUT });
    assert.equal(await status.getAttribute("data-vision-state"), "ready");
    // Scanning on Home is the only setup step (#312).
    assert.equal(await page.getByRole("button", { name: "Scan keyboard", exact: true }).count(), 1);
  },
  "/calibration": async (page) => {
    // The calibration page is gone; its URL lands on Home (#312).
    assert.equal(page.url(), base + "/");
  },
  "/audio": async (page) => {
    await page.getByRole("heading", { name: "Audio check", exact: true }).waitFor();
    await page.getByRole("button", { name: "Turn on sound", exact: true }).waitFor();
  },
  "/tutorial": async (page) => {
    await page.getByRole("dialog", { name: "Tutorial", exact: true }).waitFor();
    assert.equal(page.url(), base + "/");
  },
  "/about": async (page) => {
    await page.getByRole("heading", { name: "About MakeShift", exact: true }).waitFor();
  },
};
const ASSETS = [
  [base + "/vision/vision.worker.mjs", /javascript/],
  [base + "/vision/hand-motion.worker.js", /javascript/],
  [base + "/vision/mediapipe/vision_bundle.mjs", /javascript/],
  [base + "/vision/mediapipe/vision_wasm_internal.wasm", /application\/wasm/],
  [base + "/models/hand_landmarker.task", /application\/octet-stream/],
  [base + "/vision/makeshift-vision.mjs", /javascript/],
  [base + "/vision/makeshift-vision-core.mjs", /javascript/],
  [base + "/vision/makeshift-vision-core.wasm", /application\/wasm/],
  [base + "/audio/piano-worklet.js", /javascript/],
  [base + "/audio/synth.js", /javascript/],
  [base + "/audio/sampled-piano.js", /javascript/],
  [base + "/audio/piano-samples/manifest.json", /application\/json/],
  [base + "/audio/piano-samples/C2.mp3", /audio\/mpeg/],
  [base + "/piano-sheets.zip", /^application\/zip/],
  [base + "/piano-sheet-starter.svg", /^image\/svg/],
];

const results = {};

function observeSecureTraffic(context) {
  const insecure = [];
  const origin = new URL(base);
  const localHttp = origin.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  const check = raw => {
    const url = new URL(raw);
    if (!["http:", "ws:"].includes(url.protocol)) return;
    // The CI production server uses HTTP on loopback. No other HTTP origin
    // is allowed, and deployed HTTPS runs have no loopback exception.
    if (!(localHttp && url.host === origin.host)) insecure.push(url.origin + url.pathname);
  };
  context.on("request", request => check(request.url()));
  context.on("page", page => page.on("websocket", socket => check(socket.url())));
  return () => assert.deepEqual(insecure, [], "No insecure frontend requests or WebSockets");
}

async function checkAssets(request) {
  for (const [url, type] of ASSETS) {
    const response = await request.get(url);
    assert.equal(response.status(), 200, `${url} must load`);
    const contentType = response.headers()["content-type"] || "";
    assert.match(contentType, type, `${url} served as ${contentType}`);
    assert((await response.body()).length > 0, `${url} must not be empty`);
  }
  results.assets = `${ASSETS.length} loaded with expected types`;
}

async function checkLandmarkWorker(context) {
  const page = await context.newPage();
  await page.goto(base + "/audio");
  const result = await page.evaluate(async () => {
    const worker = new Worker("/vision/hand-motion.worker.js");
    const request = () => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Hand landmark worker timed out")), 30_000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.type === "error") reject(new Error(data.message));
        else resolve(data);
      };
      worker.onerror = error => {
        clearTimeout(timeout);
        reject(new Error(error.message));
      };
    });
    try {
      if ((await request()).type !== "ready") throw new Error("Hand landmark worker did not initialize");
      const image = await createImageBitmap(new ImageData(320, 240));
      const reply = request();
      worker.postMessage({ id: 1, timestampMs: performance.now(), image }, [image]);
      return await reply;
    } finally {
      worker.terminate();
    }
  });
  assert.deepEqual(result, { type: "motion", id: 1, hands: [] });
  await page.close();
  results.landmarkWorker = "local model and WASM initialized; blank frame produced no landmarks";
}

async function checkPages(context) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const [path, waitForInit] of Object.entries(PAGES)) {
    const response = await page.goto(base + path);
    assert.equal(response?.status(), 200, `${path} must return 200`);
    // Model status and page content establish readiness even while background
    // requests remain active. Network idleness is not an app readiness signal.
    await waitForInit(page);
    // Next's route announcer is an always-present, empty alert region.
    const alerts = (await page.getByRole("alert").allInnerTexts()).filter(
      (text) => text.trim(),
    );
    assert.deepEqual(alerts, [], `${path} must not display errors`);
    assert.deepEqual(errors, [], `${path} must load without uncaught errors`);
  }
  await page.close();
  results.pages = Object.keys(PAGES).join(", ");
}

async function checkPianoSheetDownloads(context) {
  const archive = await readFile(
    new URL("../../frontend/public/piano-sheets.zip", import.meta.url),
  );
  const page = await context.newPage();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => localStorage.setItem("hasVisited", "true"));
  for (const path of ["/", "/about", "/tutorial"]) {
    await page.goto(base + path);
    const label = "Print piano sheets";
    const onTour = path === "/tutorial";
    if (onTour) await page.getByRole("button", { name: "Set up", exact: true }).click();
    const link = onTour
      ? page.getByRole("button", { name: "Download piano sheets", exact: true })
      : page.getByRole("link", { name: label, exact: true });
    await link.waitFor();
    assert.equal(await link.isVisible(), true);
    if (!onTour) assert.equal(await link.innerText(), label);
    const bounds = await link.boundingBox();
    assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      link.click(),
    ]);
    assert.equal(download.suggestedFilename(), "piano-sheets.zip");
    assert.deepEqual(await readFile(await download.path()), archive);
    assert.equal(page.url(), base + (onTour ? "/" : path));
  }
  await page.close();
  results.pianoSheets = "matching ZIP downloads from home, about and tutorial at 320px";
}

// Recovery means the overlay is gone and the preview shows the new stream's
// frames; a live track alone could still sit behind a frozen preview.
async function expectLivePreview(page, status, message) {
  await page.waitForFunction(() => window.testCameraStream?.active);
  await status.filter({ hasText: message }).waitFor({ state: "detached" });
  await page.waitForFunction(
    () => document.querySelector("video")?.srcObject === window.testCameraStream,
  );
  await page.evaluate(async () => {
    const video = document.querySelector("video");
    const nextFrame = () =>
      new Promise((resolve) => video.requestVideoFrameCallback(resolve));
    const first = await nextFrame();
    let second = await nextFrame();
    while (second === first) second = await nextFrame();
  });
}

async function checkCameraRecovery(browser) {
  const context = await browser.newContext({ permissions: ["camera"] });
  const assertSecureTraffic = observeSecureTraffic(context);
  // Deterministic denial: the first request rejects like a blocked prompt.
  await context.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const original = devices.getUserMedia.bind(devices);
    let calls = 0;
    devices.getUserMedia = (constraints) => {
      calls += 1;
      if (calls === 1) {
        return Promise.reject(new DOMException("denied", "NotAllowedError"));
      }
      return original(constraints).then((stream) => {
        window.testCameraStream = stream;
        return stream;
      });
    };
  });
  await context.addInitScript(() => localStorage.setItem("hasVisited", "true"));
  const page = await context.newPage();
  // Home renders the camera status overlay (#112).
  await page.goto(base + "/");
  const status = page.getByRole("status");
  await status.filter({ hasText: "Camera access blocked" }).waitFor();
  await page.getByRole("button", { name: "Try again" }).click();
  await expectLivePreview(page, status, "Camera access blocked");
  // Camera loss: an ended track must surface an error, not a frozen preview.
  await page.evaluate(() => {
    for (const track of window.testCameraStream.getVideoTracks()) {
      track.stop();
      track.dispatchEvent(new Event("ended"));
    }
  });
  await status.filter({ hasText: "Camera disconnected" }).waitFor();
  await page.getByRole("button", { name: "Try again" }).click();
  await expectLivePreview(page, status, "Camera disconnected");
  await context.close();
  assertSecureTraffic();
  results.camera = "denial, retry, loss and recovery handled";
}

async function checkLocalPlaying(context) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base + "/audio");
  await PAGES["/audio"](page);
  const requests = [];
  // The browser itself may fetch the favicon lazily; that is not app traffic.
  page.on("request", (request) => {
    if (!new URL(request.url()).pathname.startsWith("/favicon")) {
      requests.push(request.url());
    }
  });
  for (let round = 0; round < 3; round += 1) {
    await page
      .getByRole("button", { name: "Turn on sound", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Audio enabled" })
      .waitFor();
    // The worklet module loads once per AudioContext; notes must not fetch.
    const beforeNotes = requests.length;
    for (const name of ["Soft A4", "Loud A4", "Ten-note chord"]) {
      await page.getByRole("button", { name }).click();
      await page.waitForTimeout(100);
    }
    await page.getByRole("button", { name: "Stop sound" }).click();
    await page.getByRole("status").filter({ hasText: "Stopped." }).waitFor();
    assert.deepEqual(
      requests.slice(beforeNotes),
      [],
      "playing notes must not make network requests",
    );
  }
  assert.deepEqual(errors, []);
  await page.close();
  results.localPlaying = "3 enable/play/stop rounds, 0 note requests";
}

async function checkHealth(request) {
  const response = await request.get(base + "/api/health");
  const body = await response.json();
  // Without Supabase secrets the route reports unconfigured; anything else
  // (including 503 error) means the health route or database is broken.
  const allowed =
    process.env.EXPECT_DATABASE === "ok"
      ? [[200, "ok"]]
      : [[200, "ok"], [503, "unconfigured"]];
  const actual = [response.status(), body.database?.status];
  assert(
    allowed.some(([code, state]) => code === actual[0] && state === actual[1]),
    `/api/health returned ${JSON.stringify(actual)}, expected one of ${JSON.stringify(allowed)}`,
  );
  results.database = body.database.status;
}

(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chromium",
    headless: true,
    args: [
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  try {
    const context = await browser.newContext();
    const assertSecureTraffic = observeSecureTraffic(context);
    await checkPianoSheetDownloads(context);
    await checkAssets(context.request);
    await checkLandmarkWorker(context);
    await checkPages(context);
    await checkLocalPlaying(context);
    await checkHealth(context.request);
    await context.close();
    assertSecureTraffic();
    await checkCameraRecovery(browser);
    results.transport = "No insecure frontend requests/WebSockets in exercised flows; same-origin loopback HTTP allowed only for local CI";
    console.log(
      JSON.stringify(
        { url: base, browser: browser.version(), ...results },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
