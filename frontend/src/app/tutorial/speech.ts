export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

// On-device voices keep reading aloud offline.
function pickVoice() {
  const local = window.speechSynthesis.getVoices().filter((voice) => voice.localService && voice.lang.startsWith("en"));
  return local.find((voice) => voice.default) ?? local[0] ?? null;
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/** Reads text aloud and returns a function that stops it. */
export function speak(text: string): () => void {
  if (!canSpeak()) return () => {};
  stopSpeaking();
  // Some browsers drop speech queued right after cancel.
  const timer = setTimeout(() => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.voice = pickVoice();
    window.speechSynthesis.speak(utterance);
  }, 60);
  return () => {
    clearTimeout(timer);
    stopSpeaking();
  };
}
