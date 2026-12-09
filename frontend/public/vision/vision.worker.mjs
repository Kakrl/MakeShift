import loadVision from "./makeshift-vision.mjs";

let model;
const fail = (error) =>
  self.postMessage({
    type: "error",
    message: error instanceof Error ? error.message : "Vision failed",
  });
self.onmessage = ({ data }) => {
  try {
    if (!model) throw new Error("Vision is not ready");
    if (data.type === "reset") {
      model.reset();
      return;
    }
    if (data.type !== "frame") throw new Error("Unknown Vision worker request");
    if (data.setReference) model.setReference();
    const started = performance.now();
    const result = model.processFrame({
      rgba: data.rgba,
      width: data.width,
      height: data.height,
      octaves: data.octaves,
    });
    const processMs = performance.now() - started;
    // Replay inspection opts in. Live camera/audio frames retain the compact reply.
    const diagnostics = data.includeDiagnostics ? model.getDiagnostics() : undefined;
    const transfer = diagnostics ? [diagnostics.fingerMask.buffer, diagnostics.valid.buffer,
      diagnostics.rawDrop.buffer, diagnostics.score.buffer] : [];
    self.postMessage({
      type: "frame",
      id: data.id,
      epoch: data.epoch,
      result,
      processMs,
      ...(data.includeDiagnostics ? { diagnostics } : {}),
    }, transfer);
  } catch (error) {
    // The main thread retires this worker and releases the musical session.
    model?.destroy();
    model = undefined;
    fail(error);
  }
};
loadVision()
  .then((api) => {
    model = api.createVision();
    self.postMessage({ type: "ready" });
  })
  .catch(fail);
