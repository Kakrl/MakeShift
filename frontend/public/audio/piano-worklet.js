import { SampledPiano } from "./sampled-piano.js";

/* global AudioWorkletProcessor, registerProcessor, sampleRate, currentFrame */
export class PianoProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: "volume", defaultValue: 1, minValue: 0, maxValue: 2, automationRate: "a-rate" }];
  }
  constructor(options) {
    super();
    this.measureOutput = options.processorOptions.measureOutput === true;
    this.synth = new SampledPiano(sampleRate, options.processorOptions.samples, this.measureOutput);
    this.received = 0;
    this.port.onmessage = ({ data }) => {
      // The owner permits at most 64 unacknowledged events plus one reset.
      this.synth.handle(data);
      this.received++;
    };
    this.port.postMessage("ready");
  }

  process(_inputs, outputs, parameters) {
    const channels = outputs[0];
    if (channels?.[0]) {
      this.synth.render(channels[0], channels[1] ?? channels[0], parameters.volume,
        this.measureOutput ? currentFrame : 0);
      if (this.measureOutput) {
        for (const voice of this.synth.voices) {
          if (voice.outputFrame < 0 || voice.outputReported) continue;
          voice.outputReported = true;
          this.port.postMessage({ type: "rendered-note", session: this.synth.session,
            press: voice.press, sampleFrame: voice.outputFrame, blockFrames: channels[0].length });
        }
      }
    }
    if (this.received) {
      this.port.postMessage(this.received);
      this.received = 0;
    }
    return true;
  }
}
registerProcessor("makeshift-piano", PianoProcessor);
