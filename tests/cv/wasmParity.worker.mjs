import loadVision from '/dist/makeshift-vision.mjs';
import { checkContract } from '/tests/wasm_contract.mjs';
const wallNow = performance.now.bind(performance);
onmessage = async (event) => {
  let time = 0;
  Object.defineProperty(performance, 'now', { configurable: true, value: () => time });
  try {
    const manifest = await (await fetch('/fixtures/manifest.json')).json();
    const result = await checkContract(loadVision, manifest,
      async (name) => new Uint8Array(await (await fetch(`/fixtures/${name}`)).arrayBuffer()),
      (value) => { time = value; });
    let benchmark;
    if (event.data?.benchmark) {
      const { benchmarkVision } = await import('/tests/visionBenchmark.mjs');
      const { default: baseline } = await import('/baseline/makeshift-vision.mjs');
      benchmark = await benchmarkVision(loadVision, baseline, manifest,
        async name => new Uint8Array(await (await fetch(`/fixtures/${name}`)).arrayBuffer()),
        value => { time = value; }, wallNow);
    }
    postMessage({ status: 'PASS', runtime: 'browser module worker', ...result, ...(benchmark ? { benchmark } : {}) });
  } catch (error) { postMessage({ status: 'FAIL', error: error.stack || String(error) }); }
};
