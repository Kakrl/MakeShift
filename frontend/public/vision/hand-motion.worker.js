// Classic worker so the packaged MediaPipe runtime can load its WASM glue with importScripts.
const assets = "/vision/mediapipe";
const landmarker = import(`${assets}/vision_bundle.mjs`).then(async ({ FilesetResolver, HandLandmarker }) => {
  const files = await FilesetResolver.forVisionTasks(assets);
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/models/hand_landmarker.task" },
    runningMode: "VIDEO",
    numHands: 2,
  });
});
const reportError = error => self.postMessage({ type: "error", message: String(error) });
landmarker.then(() => self.postMessage({ type: "ready" }), reportError);

self.onmessage = async ({ data: { image, id, timestampMs } }) => {
  try {
    const detector = await landmarker;
    const result = detector.detectForVideo(image, timestampMs);
    const hands = result.landmarks.map((points, index) => ({
      points,
      worldPoints: result.worldLandmarks[index],
      side: result.handedness[index]?.[0]?.categoryName,
    }));
    self.postMessage({ type: "motion", id, hands });
  } catch (error) {
    reportError(error);
  } finally {
    image.close();
  }
};
