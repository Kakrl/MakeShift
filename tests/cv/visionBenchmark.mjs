// Paired software benchmark of two supplied builds on identical preloaded RGBA.
// Excludes diagnostics, fetch/decode and physical camera/audio latency.
export async function benchmarkVision(currentLoader, baselineLoader, manifest, readBytes, setTime, now) {
  const steps = await Promise.all(manifest.steps.map(async step => step.action === 'frame'
    ? { ...step, input: { width: step.width, height: step.height, octaves: step.octaves, rgba: await readBytes(step.file) } }
    : step));
  const apis = [await currentLoader(), await baselineLoader()];
  const models = apis.map(api => api.createVision());
  const samples = [[], []], refresh = [[], []];
  try {
    for (let round = 0; round < 7; round++) {
      for (const index of round % 2 ? [1, 0] : [0, 1]) {
        const model = models[index];
        model.reset();
        for (const step of steps) {
          if (step.action !== 'frame') { model[step.action](); continue; }
          setTime(step.time);
          const started = now();
          const result = model.processFrame(step.input);
          const elapsed = now() - started;
          if (round < 2 || !result.referenceReady) continue;
          (result.referenceScan.status === 'idle' ? samples : refresh)[index].push(elapsed);
        }
      }
    }
    const summary = values => {
      if (!values.length) throw new Error('Benchmark did not exercise ready frames');
      const sorted = values.toSorted((a, b) => a - b);
      const percentile = p => sorted[Math.ceil(p * sorted.length) - 1];
      return { count: values.length, meanMs: values.reduce((a, b) => a + b, 0) / values.length,
        p50Ms: percentile(0.5), p95Ms: percentile(0.95), maxMs: sorted.at(-1) };
    };
    return { warmupRounds: 2, measuredRounds: 5, framesPerRound: steps.filter(s => s.input).length,
      current: { playing: summary(samples[0]), refresh: summary(refresh[0]) },
      baseline: { playing: summary(samples[1]), refresh: summary(refresh[1]) } };
  } finally { models.forEach(model => model.destroy()); }
}
