export type TourTarget =
  | "print" | "calibration" | "scan" | "sound" | "camera"
  | "record" | "stop" | "recordings"
  | "pedals" | "pedal-keys";

export type TourStep = {
  target: TourTarget;
  title: string;
  body: string;
  /** Names the highlight when it runs the real control. */
  action?: string;
  /** Next stays off until this is done. */
  waitsFor?: TourWait;
  /** Read aloud and drawn, since the screen faces down. */
  lookDown?: boolean;
  image?: { src: string; alt: string; width: number; height: number };
};

export type TourWait = "calibration" | "scan" | "sound";

export type FlowId = "setup" | "record" | "pedals";

export const FLOWS: { id: FlowId; label: string; steps: TourStep[] }[] = [
  {
    id: "setup",
    label: "Set up",
    steps: [
      {
        target: "print",
        title: "Download and print the paper piano sheet",
        body: "Click here or press D to download it. Print at 100% or Actual size.",
        action: "Download piano sheets",
        image: {
          src: "/piano-sheet-starter.svg",
          alt: "Printed piano sheet: one octave of keys with a square marker in each corner",
          width: 792,
          height: 612,
        },
      },
      {
        target: "camera",
        title: "Position the paper in camera view",
        body: "Tilt your screen down until all four markers show.",
        lookDown: true,
      },
      {
        target: "calibration",
        title: "Calibrate",
        body: "Click here to calibrate.",
        action: "Start calibration",
        waitsFor: "calibration",
      },
      {
        target: "scan",
        title: "Scan the keyboard",
        body: "Move your hands off the paper, then click here to scan.",
        action: "Scan keyboard",
        waitsFor: "scan",
      },
      {
        target: "sound",
        title: "Turn on sound",
        body: "Click here or press A to turn on audio. Tap the striped rectangles to play.",
        action: "Turn on sound",
        waitsFor: "sound",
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
    label: "Use pedals",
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
        lookDown: true,
      },
    ],
  },
];

export type TourStart = { flowId: FlowId; index: number };

export function isTourStart(value: unknown): value is TourStart {
  if (typeof value !== "object" || value === null) return false;
  const { flowId, index } = value as Record<string, unknown>;
  const flow = FLOWS.find(({ id }) => id === flowId);
  return !!flow && Number.isInteger(index) && flow.steps[index as number] !== undefined;
}

/** Where to pick up after the calibration page; a last step stays put. */
export function resumeAt(left: TourStart, calibrated: boolean): TourStart {
  if (!calibrated) return left;
  const count = FLOWS.find(({ id }) => id === left.flowId)?.steps.length ?? 1;
  return { ...left, index: Math.min(left.index + 1, count - 1) };
}
