export type TourTarget =
  | "print" | "calibration" | "sound" | "camera"
  | "record" | "stop" | "recordings"
  | "pedals" | "pedal-keys";

export type TourStep = {
  target: TourTarget;
  title: string;
  body: string;
  /** Names the highlight when it runs the real control. */
  action?: string;
};

export type FlowId = "play" | "record" | "pedals";

export const FLOWS: { id: FlowId; label: string; steps: TourStep[] }[] = [
  {
    id: "play",
    label: "Play",
    steps: [
      {
        target: "print",
        title: "Download and print the paper piano sheet",
        body: "Click here to download it. Print at 100% or Actual size.",
        action: "Download piano sheets",
      },
      {
        target: "calibration",
        title: "Calibrate",
        body: "When your paper is ready, click here to calibrate.",
      },
      {
        target: "sound",
        title: "Turn on sound",
        body: "After you calibrate and scan the keyboard, click here to hear your piano.",
      },
      {
        target: "camera",
        title: "Position the paper in camera view",
        body: "Lay it flat with all four markers showing. To play, tap the squares at the tips of the keys.",
      },
    ],
  },
  {
    id: "record",
    label: "Record",
    steps: [
      {
        target: "record",
        title: "Record",
        body: "Click here, then play after the count-in. Click again to pause or resume.",
      },
      {
        target: "stop",
        title: "Stop",
        body: "Click here when you're done, then choose Keep.",
      },
      {
        target: "recordings",
        title: "Download",
        body: "Click here, open your recording, then choose Download MIDI.",
      },
    ],
  },
  {
    id: "pedals",
    label: "Pedals",
    steps: [
      {
        target: "pedals",
        title: "Use the pedals",
        body: "With sound on, click a pedal or press its key.",
      },
      {
        target: "pedal-keys",
        title: "Choose your keys",
        body: "Click here to set pedal keys. Foot pedals that type a key work too.",
      },
      {
        target: "camera",
        title: "Point the camera down",
        body: "Keep all four markers in view, then press your pedal keys as you play.",
      },
    ],
  },
];
