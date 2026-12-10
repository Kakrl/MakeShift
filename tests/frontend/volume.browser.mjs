// Production sample PCM through the exact shared output graph, plus native UI keys.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { chromium } = require("playwright");
const ts = require("typescript");
const data = source => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
async function module(path, imports = {}) {
  let source = ts.transpileModule(await readFile(new URL(`../../frontend/src/${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [from, to] of Object.entries(imports)) source = source.replaceAll(JSON.stringify(from), JSON.stringify(to));
  return data(source);
}
const storage = await module("lib/storage.ts");
const volume = await module("app/audio/volume.ts", { "../../lib/storage": storage });
const events = await module("events/noteEvents.ts");
const metrics = await module("diagnostics/performanceMetrics.ts", { "../events/noteEvents": events });
const audio = await module("app/audio/audioEngine.ts", {
  "../../diagnostics/performanceMetrics": metrics,
  "./volume": volume,
  "./pianoSamples": data("export async function loadPianoSamples(){return window.volumeBank;}"),
});
const browser = await chromium.launch({ channel: process.env.AUDIO_BROWSER_CHANNEL || "chromium", headless: true });
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const NativeContext = window.AudioContext;
    window.AudioContext = class extends NativeContext {
      createDynamicsCompressor() {
        const compressor = super.createDynamicsCompressor();
        window.volumeOutput = this.createAnalyser();
        compressor.connect(window.volumeOutput);
        return compressor;
      }
    };
    const Native = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Native {
      constructor(...args) {
        super(...args);
        window.volumeBank = args[2].processorOptions.samples;
        window.volumeRate = args[0].sampleRate;
        window.volumeParameter = this.parameters.get("volume");
      }
    };
  });
  const base = process.env.MAKE_SHIFT_URL || "http://127.0.0.1:3000";
  await page.goto(`${base}/audio`);
  await page.getByRole("button", { name: "Turn on sound", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Audio enabled" }).waitFor();
  const result = await page.evaluate(async urls => {
    const { createPianoOutput, DEFAULT_VOLUME, MAX_VOLUME, volumeGain } = await import(urls.volume);
    const maxGain = volumeGain(MAX_VOLUME);
    const { SampledPiano } = await import("/audio/sampled-piano.js");
    const rate = window.volumeRate, length = Math.round(rate * 1.2);
    async function render(notes, velocity, level, pedal = false, mute = false) {
      const synth = new SampledPiano(rate, window.volumeBank);
      synth.handle({ type: "reset", session: 1 });
      notes.forEach((note, i) => synth.handle({ type: "note-on", session: 1, press: i + 1, note, velocity }));
      if (pedal) {
        synth.handle({ type: "pedals", version: 1, session: 1, sustain: true, sostenuto: false, soft: false });
        notes.forEach((_, i) => synth.handle({ type: "note-off", session: 1, press: i + 1 }));
      }
      const ctx = new OfflineAudioContext(2, length, rate);
      const buffer = ctx.createBuffer(2, length, rate);
      const volume = Float32Array.from({ length }, (_, i) => {
        const gain = volumeGain(level);
        return mute ? gain * Math.max(0, Math.min(1, (0.33 - i / rate) / 0.03)) : gain;
      });
      synth.render(buffer.getChannelData(0), buffer.getChannelData(1), volume);
      const source = ctx.createBufferSource(); source.buffer = buffer;
      const { gain } = createPianoOutput(ctx);
      source.connect(gain); source.start();
      const output = await ctx.startRendering();
      let peak = 0, sum = 0, inputSum = 0, tail = 0;
      for (let channel = 0; channel < 2; channel++) {
        const pcm = output.getChannelData(channel);
        const input = buffer.getChannelData(channel);
        for (let i = 0; i < length; i++) {
          if (!Number.isFinite(pcm[i])) throw Error("Nonfinite volume output");
          peak = Math.max(peak, Math.abs(pcm[i])); sum += pcm[i] ** 2;
          inputSum += input[i] ** 2;
          if (i > rate * 0.4) tail = Math.max(tail, Math.abs(pcm[i]));
        }
      }
      return { peak, rms: Math.sqrt(sum / (length * 2)), inputRms: Math.sqrt(inputSum / (length * 2)), tail };
    }
    const rows = [];
    for (const note of [36, 60, 84]) {
      const baseline = await render([note], 0.6, DEFAULT_VOLUME);
      const maximum = await render([note], 0.6, MAX_VOLUME);
      const softBaseline = await render([note], 0.3, DEFAULT_VOLUME);
      const softMaximum = await render([note], 0.3, MAX_VOLUME);
      const inputBoost = maximum.inputRms / baseline.inputRms;
      const softInputBoost = softMaximum.inputRms / softBaseline.inputRms;
      if (Math.abs(inputBoost - 2) > 0.0001 || Math.abs(softInputBoost - 2) > 0.0001 ||
          maximum.rms <= baseline.rms || softMaximum.rms <= softBaseline.rms ||
          baseline.rms <= softBaseline.rms || maximum.rms <= softMaximum.rms || maximum.peak >= 1) {
        throw Error(`Register ${note} failed volume/velocity/headroom`);
      }
      rows.push({ note, inputBoost, softInputBoost, baseline, maximum, softBaseline, softMaximum });
    }
    // The same sampler at half master gain reconstructs the preceding #346
    // signal at the default setting before it enters peak protection.
    const previousLoudA4 = await render([69], 1, DEFAULT_VOLUME / 2);
    const loudA4 = await render([69], 1, DEFAULT_VOLUME);
    const loudA4Boost = {
      input: loudA4.inputRms / previousLoudA4.inputRms,
      output: loudA4.rms / previousLoudA4.rms,
      peak: loudA4.peak,
    };
    if (Math.abs(loudA4Boost.input - 2) >= 0.0001 || loudA4Boost.output <= 1 || loudA4Boost.peak >= 1)
      throw Error(`Full-strength A4 failed boost or peak headroom: ${JSON.stringify(loudA4Boost)}`);
    const chords = [];
    for (const notes of [...Array.from({ length: 128 }, (_, note) => Array(10).fill(note)), [36, 40, 43, 48, 52, 55, 60, 64, 67, 72]]) {
      const chord = await render(notes, 1, MAX_VOLUME, true);
      if (chord.peak >= 1 || chord.tail <= 0) throw Error(`Pedal chord ${notes} clipped or disappeared: ${chord.peak}`);
      chords.push(chord);
    }
    const muted = await render([60], 1, 0);
    const ramped = await render([60], 1, MAX_VOLUME, true, true);
    if (muted.peak !== 0 || ramped.tail !== 0) throw Error("Volume mute leaked");
    const { BrowserAudio } = await import(urls.audio);
    const owner = new BrowserAudio();
    try {
      await owner.initialize();
      if (owner.node.parameters.get("volume").value !== 1) throw Error("Worklet did not start at unity");
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      const analyser = owner.context.createAnalyser(); analyser.fftSize = 2048;
      owner.node.connect(analyser);
      const peak = () => {
        const pcm = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(pcm);
        return Math.max(...pcm.map(Math.abs));
      };
      await wait(50);
      owner.noteOn(60, 0.3);
      owner.setVolume(MAX_VOLUME); await wait(100);
      if (owner.node.parameters.get("volume").value !== maxGain || peak() <= 0) throw Error("Worklet volume parameter did not sound");
      owner.setVolume(0); await wait(100);
      if (peak() !== 0) throw Error("Held worklet note did not mute");
      owner.setVolume(MAX_VOLUME); await wait(100);
      if (peak() <= 0) throw Error("Held worklet note did not resume");
    } finally { await owner.close(); }
    return { rows, loudA4Boost, chordCases: chords.length, chordPeak: Math.max(...chords.map(c => c.peak)), muted, ramped, liveWorklet: "held-note volume/mute/unmute passed", rate, browser: navigator.userAgent, scale: { defaultLevel: DEFAULT_VOLUME, maxLevel: MAX_VOLUME, maxGain } };
  }, { volume, audio });
  const { defaultLevel, maxLevel, maxGain } = result.scale;
  const stepBelowMax = String(maxLevel - 1);
  // Mock recordings keep the page quiet; the Sound menu needs no setup.
  await page.goto(`${base}/?dev=1&mock=1`);
  const openSound = () => page.getByRole("button", { name: "Volume", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Volume" });
  await openSound();
  assert.equal(await slider.inputValue(), String(defaultLevel));
  await slider.focus(); await slider.press("End");
  assert.equal(await slider.inputValue(), String(maxLevel));
  await slider.press("ArrowLeft"); assert.equal(await slider.inputValue(), stepBelowMax);
  await page.reload(); await openSound(); assert.equal(await slider.inputValue(), stepBelowMax);
  await slider.focus(); await slider.press("Home"); assert.equal(await slider.getAttribute("aria-valuetext"), "Muted");
  await page.setViewportSize({ width: 320, height: 780 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Volume UI must fit mobile width");
  await slider.scrollIntoViewIfNeeded();
  const popover = await page.getByRole("group", { name: "Sound" }).boundingBox();
  assert(popover && popover.x >= 0 && popover.x + popover.width <= 320, "Sound popover must fit mobile width");
  await page.screenshot({ path: fileURLToPath(new URL("../../frontend/test-results/volume-mobile.png", import.meta.url)) });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Shared songs", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Songs", exact: true });
  const playbackSlider = dialog.getByRole("slider", { name: "Volume" });
  assert.equal(await playbackSlider.inputValue(), "0");
  await playbackSlider.focus(); await playbackSlider.press("End");
  assert.equal(await playbackSlider.inputValue(), String(maxLevel));
  await page.setViewportSize({ width: 1280, height: 800 });
  await dialog.getByRole("button", { name: /^Canon in C/ }).click();
  await dialog.getByRole("button", { name: "Play", exact: true }).click();
  await dialog.getByRole("button", { name: "Pause", exact: true }).waitFor();
  const waitForOutput = (muted) => page.waitForFunction(({ expectMute, expectedGain }) => {
    const analyser = window.volumeOutput;
    const expression = window.volumeParameter?.value;
    if (!analyser || expression !== expectedGain) return;
    window.volumeOutputSamples ??= new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(window.volumeOutputSamples);
    const peak = window.volumeOutputSamples.reduce(
      (maximum, sample) => Math.max(maximum, Math.abs(sample)), 0,
    );
    if (expectMute ? peak === 0 : peak > 0.00005) return { expression, peak };
  }, { expectMute: muted, expectedGain: muted ? 0 : maxGain }, { timeout: 5000 });
  const playing = await (await waitForOutput(false)).jsonValue();
  await playbackSlider.focus(); await playbackSlider.press("Home");
  assert.equal(await playbackSlider.getAttribute("aria-valuetext"), "Muted");
  const muted = await (await waitForOutput(true)).jsonValue();
  await playbackSlider.press("End");
  const restored = await (await waitForOutput(false)).jsonValue();
  await dialog.getByRole("button", { name: "Pause", exact: true }).click();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await openSound();
  assert.equal(await slider.inputValue(), String(maxLevel));
  console.log(JSON.stringify({
    result: "PASS",
    ...result,
    playbackSliderOutput: { playing, muted, restored },
    acousticVerification: "pending",
  }, null, 2));
} finally { await browser.close(); }
