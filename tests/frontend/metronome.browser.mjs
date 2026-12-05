/* Browser audio graph check for the exact TypeScript metronome controller.
 * Page integration is covered separately with simulated CV in Vitest.
 * This is graph evidence, not a human listening/physical-camera pass.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../../frontend/package.json", import.meta.url),
);
const { chromium } = require("playwright");
const ts = require("typescript");
// Only resource accounting is replaced; clock, lifecycle and click audio are real.
const source = readFileSync(
  new URL("../../frontend/src/app/audio/metronome.ts", import.meta.url),
  "utf8",
).replace(
  /import\s*\{[^}]*\}\s*from\s*"\.\.\/\.\.\/diagnostics\/performanceMetrics";/,
  "const trackAudioContext = context => context; const closeTrackedAudioContext = context => context.close();",
);
const code = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
  },
}).outputText;
const browser = await chromium.launch({
  channel: process.env.AUDIO_BROWSER_CHANNEL || "chromium",
});
try {
  const page = await browser.newPage();
  await page.goto(
    `${(process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(/\/+$/, "")}/audio`,
  );
  await page.evaluate(async (code) => {
    const NativeContext = window.AudioContext;
    window.AudioContext = class extends NativeContext {
      constructor() {
        super();
        window.clickContext = this;
        const analyser = this.createAnalyser();
        analyser.fftSize = 2048;
        analyser.connect(this.destination);
        window.clickAnalyser = analyser;
      }
    };
    const { createMetronome } = await import(
      `data:text/javascript;base64,${btoa(code)}`
    );
    window.audioBeats = [];
    window.testMetronome = createMetronome(undefined, (context) => {
      const node = new AudioWorkletNode(context, "makeshift-metronome", {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      const connect = node.connect.bind(node);
      node.connect = () => connect(window.clickAnalyser);
      node.port.addEventListener("message", (event) =>
        window.audioBeats.push(event.data),
      );
      return node;
    });
    window.countBeats = [];
    window.countCompletions = 0;
    window.configureClicks = (audible) =>
      window.testMetronome.configure(
        { tempo: 120, beatsPerMeasure: 4, audible },
        {
          onCountInBeat: (beat) => window.countBeats.push(beat),
          onCountInComplete: () => window.countCompletions++,
          onUnavailable: () => {
            throw new Error("Click audio became unavailable");
          },
        },
      );
    window.configureClicks(true);
    const button = document.createElement("button");
    button.textContent = "Start test metronome";
    button.onclick = async () => {
      window.clickReady = await window.testMetronome.prepare();
      window.testMetronome.setPlaying(true);
    };
    document.body.append(button);
    window.sampleClicks = async (milliseconds) => {
      const samples = new Float32Array(window.clickAnalyser.fftSize);
      let maxRms = 0;
      const end = performance.now() + milliseconds;
      while (performance.now() < end) {
        window.clickAnalyser.getFloatTimeDomainData(samples);
        maxRms = Math.max(
          maxRms,
          Math.sqrt(
            samples.reduce((sum, value) => sum + value * value, 0) /
              samples.length,
          ),
        );
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return maxRms;
    };
  }, code);
  await page.getByRole("button", { name: "Start test metronome" }).click();
  await page.waitForFunction(() => window.clickReady);
  const liveRms = await page.evaluate(() => window.sampleClicks(650));
  assert(liveRms > 0.001);
  // Block the UI thread for over three beats: the worklet must keep rendering.
  await page.evaluate(() => {
    window.audioBeats = [];
    const end = performance.now() + 1800;
    while (performance.now() < end) {
      /* Deliberate browser main-thread stall. */
    }
  });
  await page.waitForFunction(() => window.audioBeats.length >= 3);
  const busyBeats = await page.evaluate(() =>
    window.audioBeats.map(({ frame, rate }) => ({ frame, rate })),
  );
  for (let i = 1; i < busyBeats.length; i++)
    assert(
      Math.abs(
        busyBeats[i].frame - busyBeats[i - 1].frame - busyBeats[i].rate / 2,
      ) <= 1,
    );
  await page.evaluate(() => window.testMetronome.setPlaying(true, true));
  await page.waitForTimeout(150);
  assert((await page.evaluate(() => window.sampleClicks(600))) < 0.00001);
  await page.evaluate(() => window.testMetronome.beginCountIn());
  await page.waitForFunction(() => window.countCompletions === 1);
  assert.deepEqual(await page.evaluate(() => window.countBeats), [1, 2, 3, 4]);
  assert((await page.evaluate(() => window.sampleClicks(650))) > 0.001);
  await page.evaluate(() => window.testMetronome.setAudible(false));
  await page.waitForTimeout(150);
  assert((await page.evaluate(() => window.sampleClicks(600))) < 0.00001);
  await page.evaluate(() => {
    window.countBeats = [];
    window.testMetronome.beginCountIn();
  });
  assert((await page.evaluate(() => window.sampleClicks(650))) > 0.001);
  await page.waitForFunction(() => window.countCompletions === 2);
  assert.deepEqual(await page.evaluate(() => window.countBeats), [1, 2, 3, 4]);
  assert((await page.evaluate(() => window.sampleClicks(150))) < 0.00001);
  // Real audio clock, controller callbacks and a display fixture at 300 BPM.
  // This excludes Home/CV; full Home/recorder integration is covered by Vitest.
  await page.evaluate(() => {
    window.startTimelineProbe = () => {
      window.timelineProbe = [];
      window.probeCompletion = null;
      window.probeStart = null;
      window.testMetronome.configure({ tempo: 300, beatsPerMeasure: 4, audible: true }, {
        onCountInBeat(beat) {
          const first = window.audioBeats.findLast(event => event.beat === 1);
          window.probeStart = first.countStartFrame / first.rate;
          window.timelineProbe.push({ beat, received: performance.now() });
        },
        onCountInComplete(boundaryMs) {
          window.probeCompletion = { boundaryMs, received: performance.now() };
          window.timelineProbe.push({ beat: null, received: performance.now() });
        },
        onUnavailable() { throw new Error("Probe audio unavailable"); },
      });
      window.testMetronome.beginCountIn();
    };
    window.startTimelineProbe();
  });
  await page.waitForFunction(() => window.probeCompletion !== null);
  assert.deepEqual(await page.evaluate(() => window.timelineProbe.map(event => event.beat)), [1, 2, 3, 4, null]);
  await page.evaluate(() => window.startTimelineProbe());
  const afterStall = await page.evaluate(() => new Promise((resolve, reject) => {
    const deadline = performance.now() + 5000;
    function check() {
      if (performance.now() > deadline) {
        reject(new Error("Timed out waiting to start the count-in stall"));
        return;
      }
      const start = window.probeStart;
      const outputTime = window.clickContext.getOutputTimestamp().contextTime;
      if (start === null || outputTime < start + 0.55) {
        requestAnimationFrame(check);
        return;
      }
      // At 300 BPM, beat 3 starts at 400 ms and beat 4 at 600 ms.
      const lastBeat = window.timelineProbe.at(-1)?.beat;
      if (lastBeat !== 3 || outputTime >= start + 0.6) {
        reject(new Error("The stall did not begin before beat 4"));
        return;
      }
      // Start the stall in the same task that verifies the timing threshold.
      const index = window.timelineProbe.length;
      const end = performance.now() + 450;
      while (performance.now() < end) { /* Cross completion with no UI callbacks. */ }
      resolve(index);
    }
    check();
  }));
  await page.waitForFunction(() => window.probeCompletion !== null);
  const probe = await page.evaluate(index => ({
    tail: window.timelineProbe.slice(index).map(event => event.beat),
    delayMs: window.probeCompletion.received - window.probeCompletion.boundaryMs,
  }), afterStall);
  assert.deepEqual(probe.tail, [null]); // No obsolete beat 4 after the stall.
  assert(probe.delayMs > 100); // Completion carries the earlier audio boundary.
  await page.evaluate(() => window.testMetronome.close());
  await page.waitForFunction(() => window.clickContext.state === "closed");
  // Exercise cleanup/setup reuse with an actual second browser AudioContext.
  await page.getByRole("button", { name: "Start test metronome" }).click();
  await page.waitForFunction(() => window.clickContext.state === "running");
  await page.evaluate(() => window.configureClicks(true));
  assert((await page.evaluate(() => window.sampleClicks(650))) > 0.001);
  await page.evaluate(() => window.testMetronome.close());
  // Real Home UI: no camera/calibration and no piano Turn on sound gesture.
  const standalone = await browser.newPage();
  const standaloneErrors = [];
  standalone.on("pageerror", (error) => standaloneErrors.push(error.message));
  await standalone.addInitScript(() => {
    localStorage.setItem("hasVisited", "true");
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Test camera denial", "NotAllowedError");
    };
    const NativeNode = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends NativeNode {
      constructor(context, name, options) {
        super(context, name, options);
        if (name === "makeshift-metronome") {
          window.standaloneContext = context;
          const analyser = context.createAnalyser();
          analyser.fftSize = 2048;
          window.standaloneAnalyser = analyser;
          this.connect(analyser);
          const silent = context.createGain();
          silent.gain.value = 0;
          analyser.connect(silent);
          silent.connect(context.destination);
        }
      }
    };
    window.sampleStandalone = async () => {
      const samples = new Float32Array(2048);
      let rms = 0;
      for (let i = 0; i < 100; i++) {
        window.standaloneAnalyser.getFloatTimeDomainData(samples);
        rms = Math.max(
          rms,
          Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length),
        );
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return rms;
    };
  });
  await standalone.goto(
    (process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000").replace(/\/+$/, ""),
  );
  await standalone.getByRole("button", { name: /^Metronome:/ }).click();
  const toggle = standalone.getByRole("switch", { name: "Metronome", exact: true });
  await toggle.waitFor();
  await standalone.waitForFunction(
    () => !document.getElementById("metronome").disabled,
  );
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  assert.equal(
    await standalone
      .getByRole("button", { name: "Turn on sound", exact: true })
      .isDisabled(),
    true,
  );
  assert.equal(
    await standalone
      .getByRole("button", { name: "Start recording", exact: true })
      .isDisabled(),
    true,
  );
  await toggle.click();
  await standalone.waitForFunction(
    () => window.standaloneContext?.state === "running",
  );
  const standaloneRms = await standalone.evaluate(() =>
    window.sampleStandalone(),
  );
  assert(standaloneRms > 0.001);
  await standalone.getByLabel("Tempo", { exact: true }).fill("90");
  await standalone.getByLabel("Tempo", { exact: true }).press("Enter");
  await toggle.click();
  await standalone.waitForTimeout(150);
  assert(
    (await standalone.evaluate(() => window.sampleStandalone())) < 0.00001,
  );
  assert.deepEqual(standaloneErrors, []);
  await standalone.close();
  console.log(
    JSON.stringify({
      browser: browser.version(),
      liveRms,
      standaloneHomeRms: standaloneRms,
      standaloneHome:
        "camera denied; no piano Turn on sound; toggle and mute passed",
      busyThreadBeats: busyBeats.length,
      busyThreadSpacing: "within one audio sample of 500ms",
      countdown300Bpm: "ordered callbacks when idle; no stale beats after completion stall",
      delayedCompletionMs: probe.delayMs,
      pause: "silent",
      resume: "count-in and ongoing clicks",
      toggleOffCountIn: "audible count-off, silent accompaniment",
      toggleOff: "silent",
      cleanupReuse: "passed",
      audibleHardware: "not measured",
    }),
  );
} finally {
  await browser.close();
}
