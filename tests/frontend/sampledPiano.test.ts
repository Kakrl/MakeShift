import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  PIANO_SAMPLES,
  PIANO_BASS_DB,
  PIANO_LEVEL,
  PIANO_BOOST_DB,
  preparePianoSample,
  SampledPiano,
} from "../../frontend/public/audio/sampled-piano.js";
import { loadPianoSamples } from "../../frontend/src/app/audio/pianoSamples";
import { volumeGain } from "../../frontend/src/app/audio/volume";
import { strikeVelocity } from "../../frontend/src/cv/strikeApproach";

function buffer(rate = 48000, note = 69, duration = 0.5) {
  const left = Float32Array.from(
    { length: Math.round(rate * duration) },
    (_, i) =>
      0.5 * Math.sin((2 * Math.PI * 440 * 2 ** ((note - 69) / 12) * i) / rate),
  );
  const right = left.map((x) => -x);
  return {
    sampleRate: rate,
    length: left.length,
    numberOfChannels: 2,
    getChannelData: (channel: number) => (channel ? right : left),
  };
}
function bank(rate = 48000) {
  return PIANO_SAMPLES.map(({ note }) =>
    preparePianoSample(note, buffer(rate, Number(note))),
  );
}
function start(rate = 48000, note = 69, velocity = 1) {
  const piano = new SampledPiano(rate, bank(rate));
  piano.handle({ type: "reset", session: 1 });
  piano.handle({ type: "note-on", session: 1, press: 1, note, velocity });
  return piano;
}
function render(piano: SampledPiano, length = 4800) {
  const left = new Float32Array(length),
    right = new Float32Array(length);
  piano.render(left, right);
  return { left, right };
}
function rms(data: Float32Array) {
  return Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length);
}
afterEach(() => vi.unstubAllGlobals());

describe("piano volume and strike dynamics (#315)", () => {
  it.each([0.1, 0.3, 0.6, 1])("doubles signal amplitude at maximum for velocity %s", velocity => {
    const normal = start(48000, 60, velocity);
    const boosted = start(48000, 60, velocity);
    const baseline = new Float32Array(4800), maximum = new Float32Array(4800);
    normal.render(baseline, new Float32Array(4800), new Float32Array([volumeGain(50)]));
    boosted.render(maximum, new Float32Array(4800), new Float32Array([volumeGain(100)]));
    expect(rms(maximum) / rms(baseline)).toBeCloseTo(2, 6);
    expect(boosted.voices.find(v => v.press)?.gain).toBe(normal.voices.find(v => v.press)?.gain);
  });
  it("doubles the preceding piano gain across the strike curve and preserves velocity order", () => {
    const previousLoudA4 = start(48000, 69, 0.95);
    previousLoudA4.voices[0].gain = 2.1 * 0.95 ** 1.5;
    const previousLevel = rms(render(previousLoudA4).left);
    const peakLevel = rms(render(start(48000, 69, 1)).left);
    expect(peakLevel / previousLevel).toBeCloseTo(4, 6);
    for (const velocity of [0.15, 0.42, 0.6, 0.9, 1]) {
      const preceding = start(48000, 69, velocity);
      preceding.voices[0].gain = 2 * (2.1 * 0.95 ** 1.5) * velocity ** 2;
      const level = rms(render(start(48000, 69, velocity)).left);
      expect(level / rms(render(preceding).left)).toBeCloseTo(2, 6);
      expect(level / peakLevel).toBeCloseTo(velocity ** 2, 6);
    }
  });
  it("renders distinct, increasing levels over the camera's entire usable velocity range", () => {
    const piano = new SampledPiano(48000, bank());
    const levels = Array.from({ length: 63 }, (_, index) => {
      const session = index + 1;
      const velocity = strikeVelocity((1 + index / 2) * 40);
      piano.handle({ type: "reset", session });
      piano.handle({ type: "note-on", session, press: 1, note: 69, velocity });
      return rms(render(piano).left);
    });
    const peak = levels.at(-1)!;
    expect(levels[0] / peak).toBeCloseTo(0.0225, 7);
    expect(levels[19] / peak).toBeCloseTo(0.9188679245283019 ** 2, 7);
    expect(levels[38] / peak).toBeCloseTo(0.9773584905660377 ** 2, 7);
    expect(levels.every((level, index) => index === 0 || level > levels[index - 1])).toBe(true);
  });

  it("scales downward, mutes held notes and processes audio-rate changes without changing strike velocity", () => {
    const reference = start(48000, 60, 0.3), piano = start(48000, 60, 0.3);
    const baseline = new Float32Array(4800), changed = new Float32Array(4800);
    reference.render(baseline, new Float32Array(4800), new Float32Array([1]));
    const ramp = Float32Array.from({ length: 4800 }, (_, i) => i < 2400 ? 0.25 : 0);
    piano.render(changed, new Float32Array(4800), ramp);
    expect(rms(changed.subarray(0, 2400)) / rms(baseline.subarray(0, 2400))).toBeCloseTo(0.25, 6);
    expect(changed.subarray(2400).every(x => x === 0)).toBe(true);
    expect(piano.voices.find(v => v.press)?.gain).toBe(reference.voices.find(v => v.press)?.gain);
  });
});

describe("sampled piano (#210)", () => {
  it("boosts every MIDI pitch by the same +6 dB", () => {
    expect(PIANO_BOOST_DB).toBe(6);
    const samples = bank();
    const piano = new SampledPiano(48000, samples);
    const reference = new SampledPiano(48000, samples);
    for (let note = 0; note < 128; note++) {
      for (const synth of [piano, reference]) {
        synth.handle({ type: "reset", session: note + 1 });
        synth.handle({ type: "note-on", session: note + 1, press: 1, note, velocity: 0.5 });
      }
      reference.voices[0].gain /= 10 ** (6 / 20);
      expect(rms(render(piano).left) / rms(render(reference).left)).toBeCloseTo(10 ** (6 / 20), 6);
    }
  });

  it("clamps exceptional coherent overloads in both stereo channels", () => {
    const samples = bank();
    for (const sample of samples) {
      sample.left.fill(1); sample.right.fill(-1); sample.gain = 0.085;
    }
    const piano = new SampledPiano(48000, samples);
    piano.handle({ type: "reset", session: 1 });
    for (let press = 1; press <= 10; press++)
      piano.handle({ type: "note-on", session: 1, press, note: 69, velocity: 1 });
    const output = render(piano);
    expect(output.left[1000]).toBeCloseTo(0.95, 6);
    expect(output.right[1000]).toBeCloseTo(-0.95, 6);
    const workletLeft = new Float32Array(4800);
    const workletRight = new Float32Array(4800);
    piano.render(workletLeft, workletRight, new Float32Array([2]));
    expect(workletLeft[1000]).toBeGreaterThan(0.75);
    expect(workletLeft[1000]).toBeLessThan(1.1);
    expect(workletRight[1000]).toBeCloseTo(-workletLeft[1000], 6);
  });

  it("preserves sampled sustain, sostenuto, soft strikes and reset", () => {
    const piano = start(48000, 21); render(piano);
    const pedals = (sustain = false, sostenuto = false, soft = false, session = 1) =>
      piano.handle({ type: "pedals", version: 1, session, sustain, sostenuto, soft });
    const on = (press: number, note = 21) => piano.handle({ type: "note-on", session: 1, press, note, velocity: 1 });
    const off = (press: number) => piano.handle({ type: "note-off", session: 1, press });
    pedals(false, true); on(2); render(piano); off(1); off(2);
    expect(piano.voices[0].releasing).toBe(false);
    expect(piano.voices[1].releasing).toBe(true);
    pedals(true); expect(piano.voices[0].releasing).toBe(false);
    pedals(); expect(piano.voices[0].releasing).toBe(true);
    pedals(true, true, true, 2); expect(piano.pedals.soft).toBe(false);
    const gain = piano.voices[0].gain;
    pedals(false, false, true); on(3);
    expect(piano.voices[2].gain).toBeCloseTo(gain * 0.65, 10);
    expect(piano.voices[0].gain).toBe(gain);
    pedals(true, true);
    for (let press = 4; press <= 11; press++) on(press, 108);
    expect(piano.voices[0].press).toBe(11);
    expect(piano.voices[0].captured).toBe(false);
    off(1); expect(piano.voices[0].held).toBe(true);
    piano.handle({ type: "reset", session: 2 });
    expect(piano.voices.every(v => !v.press && !v.captured)).toBe(true);
    expect(piano.pedals).toEqual({ sustain: false, sostenuto: false, soft: false });
  });

  it("pins the auditioned +6 dB normalization and preserves stereo", () => {
    const b = buffer();
    const low = preparePianoSample(36, b),
      high = preparePianoSample(69, b);
    const middle = preparePianoSample(48, b);
    expect(PIANO_BASS_DB).toBe(6);
    expect(high.gain * rms(b.getChannelData(0))).toBeCloseTo(PIANO_LEVEL, 10);
    expect(20 * Math.log10(low.gain / high.gain)).toBeCloseTo(6, 10);
    expect(20 * Math.log10(middle.gain / high.gain)).toBeCloseTo(
      (6 * 21) / 33,
      10,
    );
    expect(low.left).not.toBe(b.getChannelData(0));
    const output = render(start());
    expect(rms(output.left)).toBeGreaterThan(0);
    output.left.forEach((x, i) => expect(output.right[i] + x).toBe(0));
  });

  it("copies finite PCM, trims only leading silence and bounds unusual crest factors", () => {
    const b = buffer();
    b.getChannelData(0).fill(0, 0, 2000);
    b.getChannelData(1).fill(0, 0, 2000);
    const prepared = preparePianoSample(36, b);
    expect(prepared.offset).toBeGreaterThan(1900);
    expect(prepared.offset).toBeLessThan(2001);
    const impulse = buffer();
    impulse.getChannelData(0).fill(0);
    impulse.getChannelData(1).fill(0);
    impulse.getChannelData(0)[100] = 1;
    const capped = preparePianoSample(24, impulse);
    expect(capped.gain).toBe(0.085);
    impulse.getChannelData(0)[100] = NaN;
    expect(() => preparePianoSample(24, impulse)).toThrow();
    expect(() =>
      preparePianoSample(24, { ...b, numberOfChannels: 0 }),
    ).toThrow();
    expect(() => preparePianoSample(24, { ...b, sampleRate: NaN })).toThrow();
    expect(() => new SampledPiano(48000, [])).toThrow();
    const samples = bank();
    samples[1] = samples[0];
    expect(() => new SampledPiano(48000, samples)).toThrow();
  });

  it.each([8000, 44100, 48000, 96000, 192000, 384000])(
    "keeps all MIDI pitches and coherent/mixed ten-note chords bounded at %i Hz",
    (rate) => {
      const piano = new SampledPiano(rate, bank(rate));
      for (let note = 0; note < 128; note++) {
        piano.handle({ type: "reset", session: note + 1 });
        for (let press = 1; press <= 10; press++)
          piano.handle({
            type: "note-on",
            session: note + 1,
            press,
            note,
            velocity: 1,
          });
        const output = render(piano, 256);
        if (440 * 2 ** ((note - 69) / 12) >= rate * 0.45) {
          expect(rms(output.left)).toBe(0);
          expect(rms(output.right)).toBe(0);
        }
        expect(
          [...output.left, ...output.right].every(
            (x) => Number.isFinite(x) && Math.abs(x) <= 0.950001,
          ),
        ).toBe(true);
      }
      piano.handle({ type: "reset", session: 129 });
      [21, 28, 36, 48, 55, 60, 67, 76, 96, 108].forEach((note, i) =>
        piano.handle({
          type: "note-on",
          session: 129,
          press: i + 1,
          note,
          velocity: 1,
        }),
      );
      const chord = render(piano, rate / 4);
      for (const channel of [chord.left, chord.right]) {
        expect(channel.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.950001)).toBe(true);
        expect(rms(channel)).toBeGreaterThan(0);
      }
    },
    15000,
  );

  it("retains velocity ordering in bass/mid/treble and correct transposed pitch", () => {
    for (const note of [24, 36, 48, 60, 69, 84, 96]) {
      let previous = 0;
      for (const velocity of [0.2, 0.5, 1]) {
        const level = rms(render(start(48000, note, velocity)).left);
        expect(level).toBeGreaterThan(previous);
        previous = level;
      }
    }
    const output = render(start(48000, 70), 16000).left.slice(1000);
    let crossings = 0;
    for (let i = 1; i < output.length; i++)
      if (output[i - 1] <= 0 && output[i] > 0) crossings++;
    expect(
      Math.abs((crossings * 48000) / output.length - 440 * 2 ** (1 / 12)),
    ).toBeLessThan(4);
  });

  it("keeps a blended voice playing when one recording ends first", () => {
    const samples = bank();
    samples[0] = preparePianoSample(24, buffer(48000, 24, 0.03));
    const piano = new SampledPiano(48000, samples);
    piano.handle({ type: "reset", session: 1 });
    piano.handle({ type: "note-on", session: 1, press: 1, note: 31, velocity: 1 });
    render(piano);
    expect(piano.voices[0].press).toBe(1);
    const tail = render(piano);
    expect(rms(tail.left)).toBeGreaterThan(0);
    expect(rms(tail.right)).toBeCloseTo(rms(tail.left), 7);
    piano.handle({ type: "note-off", session: 1, press: 1 });
    render(piano, 9600);
    expect(rms(render(piano).left)).toBe(0);
  });

  it("is block independent and preserves release, stealing, reset and malformed-input safety", () => {
    const a = start(),
      b = start();
    const whole = render(a).left,
      blocks = new Float32Array(4800);
    for (let i = 0; i < blocks.length; i += 31)
      b.render(blocks.subarray(i, i + 31));
    expect(blocks).toEqual(whole);
    const held = a.voices[0].level;
    a.handle({ type: "note-off", session: 1, press: 1 });
    render(a, 4800);
    expect(a.voices[0].level).toBeCloseTo(held / 2, 8);
    a.handle({ type: "note-off", session: 1, press: 1 });
    render(a, 4800);
    expect(rms(render(a).left)).toBe(0);
    for (let press = 2; press <= 10; press++)
      b.handle({ type: "note-on", session: 1, press, note: 36, velocity: 1 });
    render(b, 1000);
    const old = b.voices[0].lastL;
    b.handle({ type: "note-on", session: 1, press: 11, note: 84, velocity: 1 });
    expect(b.voices[0].oldL).toBe(old);
    b.handle({ type: "note-off", session: 1, press: 1 });
    expect(b.voices[0].releasing).toBe(false);
    b.handle({ type: "note-on", session: 1, press: 11, note: 60, velocity: 1 });
    b.handle({
      type: "note-on",
      session: 1,
      press: 12,
      note: 60,
      velocity: NaN,
    });
    expect(b.lastPress).toBe(11);
    expect(render(b, 3000).left.every((x) => Math.abs(x) <= 0.950001)).toBe(
      true,
    );
    b.handle({ type: "release-all", session: 1 });
    expect(rms(render(b).left)).toBe(0);
    b.handle({ type: "reset", session: 2 });
    b.handle({ type: "note-on", session: 1, press: 13, note: 36, velocity: 1 });
    expect(rms(render(b).left)).toBe(0);
    expect(rms(render(start(), 48000).left.slice(30000))).toBe(0);
  });

  it("pins all committed recordings to the manifest hashes", () => {
    const base = new URL(
      "../../frontend/public/audio/piano-samples/",
      import.meta.url,
    );
    const manifest = JSON.parse(
      readFileSync(new URL("manifest.json", base), "utf8"),
    );
    expect(manifest.files.map((f: { name: string }) => f.name).sort()).toEqual(
      PIANO_SAMPLES.map(({ name }) => `${name}.mp3`).sort(),
    );
    for (const file of manifest.files) {
      const data = readFileSync(new URL(file.name, base));
      expect(data.length).toBe(file.bytes);
      expect(createHash("sha256").update(data).digest("hex")).toBe(file.sha256);
    }
  });
});

describe("sample loading", () => {
  it("fetches locally with at most four outstanding decodes and preserves manifest order", async () => {
    let pending = 0,
      max = 0;
    const fetcher = vi.fn(async (url: string) => {
      expect(url).toMatch(/^\/audio\/piano-samples\//);
      max = Math.max(max, ++pending);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
    });
    vi.stubGlobal("fetch", fetcher);
    const decode = vi.fn(async () => {
      await Promise.resolve();
      pending--;
      return buffer();
    });
    const context = {
      sampleRate: 48000,
      decodeAudioData: decode,
    } as unknown as AudioContext;
    const result = await loadPianoSamples(
      context,
      new AbortController().signal,
    );
    expect(max).toBeLessThanOrEqual(4);
    expect(fetcher).toHaveBeenCalledTimes(19);
    expect(result.map((s) => s.note)).toEqual(PIANO_SAMPLES.map((s) => s.note));
  });

  it.each(["http", "decode", "abort", "rate"])(
    "rejects %s failures before readiness",
    async (cause) => {
      const controller = new AbortController();
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: cause !== "http",
          arrayBuffer: async () => new ArrayBuffer(1),
        })),
      );
      const context = {
        sampleRate: 48000,
        decodeAudioData: async () => {
          if (cause === "decode") throw new Error("Decode failed");
          if (cause === "abort") controller.abort();
          return buffer(cause === "rate" ? 44100 : 48000);
        },
      } as unknown as AudioContext;
      await expect(
        loadPianoSamples(context, controller.signal),
      ).rejects.toThrow();
    },
  );
});
