/* Run against a production build. See tests/README.md for the protocol. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import os from "node:os";

const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { chromium } = require("playwright");
const base = (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const trialCount = 5;
const loadTargetMs = 3000;
// CDP uses bytes/second and applies latency to request response start.
const profile = {
  offline: false,
  latency: 40,
  downloadThroughput: 10_000_000 / 8,
  uploadThroughput: 2_000_000 / 8,
};

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chromium",
  headless: true,
});

async function coldPage(path, measure, initScript) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", profile);
    if (initScript) await page.addInitScript(initScript);
    const response = await page.goto(base + path, { waitUntil: "domcontentloaded" });
    assert.equal(response?.status(), 200, path);
    const timings = await measure(page);
    await page.waitForLoadState("load");
    const navigation = await page.evaluate(() => ({
      loadMs: performance.getEntriesByType("navigation")[0].loadEventEnd,
      fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
    }));
    assert(navigation.loadMs > 0, "Navigation must have a load event");
    assert.deepEqual(errors, [], path);
    return { ...navigation, ...timings };
  } finally {
    await context.close();
  }
}

function installOutputProbe() {
  const NativeAudioContext = window.AudioContext;
  window.AudioContext = class extends NativeAudioContext {
    createDynamicsCompressor() {
      const compressor = super.createDynamicsCompressor();
      // Tap the production output after gain and compression.
      window.readinessAnalyser = this.createAnalyser();
      compressor.connect(window.readinessAnalyser);
      return compressor;
    }
  };
}

async function measureVision(page) {
  const readyTime = await page.waitForFunction(() => {
    const state = document.querySelector("[data-vision-state]")?.dataset.visionState;
    if (state === "ready") return performance.now();
    if (state === "error") throw new Error("Home reported a Vision initialization error");
  });
  return { visionReadyMs: await readyTime.jsonValue() };
}

async function measureAudio(page) {
  // The developer-only picker appears after hydration and the mount effects.
  // The static button can receive clicks before its audio owner exists.
  await page.getByRole("combobox", { name: "Piano key" }).waitFor();
  await page.evaluate(() => {
    document.addEventListener("click", event => {
      const label = event.target.closest("button")?.textContent.trim();
      if (label === "Turn on sound") performance.mark("enable-click");
      if (label === "Soft A4") performance.mark("note-click");
    }, { capture: true });
  });
  await page.getByRole("button", { name: "Turn on sound", exact: true }).click();
  const status = page.getByRole("status").filter({
    hasNotText: /Select Turn on sound, then play a test tone|Turning on sound/,
  });
  // The Next route announcer is a separate, empty status region.
  const audioStatus = status.and(page.locator("p[role=status]"));
  await audioStatus.waitFor();
  assert.match(await audioStatus.innerText(), /^Audio enabled/);
  const enabledMs = await page.evaluate(() => performance.now());
  const probe = page.waitForFunction(() => {
    const analyser = window.readinessAnalyser;
    const note = performance.getEntriesByName("note-click")[0];
    if (!analyser || !note) return;
    window.readinessSamples ??= new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(window.readinessSamples);
    if (window.readinessSamples.some(sample => Math.abs(sample) > 0.00005)) {
      return performance.now();
    }
  });
  const [, firstSignal] = await Promise.all([
    page.getByRole("button", { name: "Soft A4", exact: true }).click(),
    probe,
  ]);
  const signalMs = await firstSignal.jsonValue();
  return page.evaluate(({ enabledMs, signalMs }) => ({
    enableToReadyMs: enabledMs - performance.getEntriesByName("enable-click")[0].startTime,
    noteToObservedSignalMs: signalMs - performance.getEntriesByName("note-click")[0].startTime,
    navigationToObservedSignalMs: signalMs,
  }), { enabledMs, signalMs });
}

try {
  const trials = [];
  for (let trial = 1; trial <= trialCount; trial++) {
    const home = await coldPage("/", measureVision);
    const audioCheck = await coldPage("/audio?dev=1", measureAudio, installOutputProbe);
    trials.push({ trial, home, audioCheck });
  }
  const atOrAboveTarget = trials.filter(({ home }) => home.loadMs >= loadTargetMs).length;
  console.log(JSON.stringify({
    base,
    browser: browser.version(),
    host: { os: os.platform(), release: os.release(), cpu: os.cpus()[0].model },
    profile,
    trials,
    homeLoadTarget: { loadTargetMs, atOrAboveTarget },
  }, null, 2));
  assert.equal(atOrAboveTarget, 0, "Each Home load must complete in under 3000 ms");
} finally {
  await browser.close();
}
