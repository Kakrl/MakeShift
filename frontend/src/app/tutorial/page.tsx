"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { rainbow } from "../rainbow";
import { useDialogFocus } from "../useDialogFocus";

export default function Tutorial() {
  const router = useRouter();
  // The tutorial is always a modal: focus moves in, Tab stays inside, Escape goes back.
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, true, () => router.back());

  const steps = [
    {
      step: "1",
      title: "Run Calibration",
      body: "Click Calibration and follow the three steps: setup, lighting, and empty-keyboard reference capture.",
    },
    {
      step: "2",
      title: "Position your paper",
      body: "Lay it flat where the camera can see all of it.",
    },
    {
      step: "3",
      title: "Set your playing reference",
      body: "On Home, remove your hands, show all four markers, then select Scan keyboard. Repeat after a camera change or reload.",
    },
    {
      step: "4",
      title: "Play!",
      body: "Choose Lowest C on Home to set the pitch of the leftmost key. Select Turn on sound, then tap the squares at the tips of the paper keys.",
    },
    {
      step: "5",
      title: "Record your song",
      // Covers start, pause/resume, stop and export (RVTM 6.3.1 to 6.3.3).
      body: "Press Record and play after the count-in. Keys are muted during the count-in, so release held keys and press again once it ends. Press Pause for a break, Stop when you're done, then Download MIDI next to your take.",
    },
  ];

  return (
    <div
      className="ms-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={() => router.back()}
    >
      {/* Modal card */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        className="ms-dialog relative w-full max-w-[740px] overflow-hidden flex flex-col focus:outline-none"
        style={{ maxHeight: "88dvh" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 sm:px-8 pt-7 pb-4">
          <div>
            <h1 id="tutorial-title" className="font-display text-[30px] sm:text-[34px] font-bold leading-none tracking-tight text-ink">Tutorial</h1>
          </div>
          <button
            onClick={() => router.back()}
            className="ms-key ms-key-icon shrink-0"
            aria-label="Close tutorial"
          >
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-6 sm:px-8 pb-8">
          <div className="ms-well mb-6 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <p className="text-ink-muted text-[15px]">
              Print the starter and any extensions at 100% / Actual size.
            </p>
            <a href="/piano-sheets.zip" download className="ms-key px-5">
              Print piano sheets
            </a>
          </div>

          {/* Step-by-step guide */}
          <ol className="flex flex-col gap-5 mb-8">
            {steps.map((s, i) => (
              <li key={s.step} className="flex gap-4">
                <span className={`ms-step mt-[1px] ${rainbow(i).fill}`}>{s.step}</span>
                <div>
                  <p className="text-ink text-[17px] font-semibold mb-[4px]">{s.title}</p>
                  <p className="text-ink-muted text-[15px] leading-relaxed">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <section className="text-ink mb-6">
            <h2 className="text-xl">Use piano pedals</h2>
            <p>While playing, press Sustain, Sostenuto or Soft under the camera. Release all clears every pedal. Sostenuto holds only notes already pressed. Soft affects new strikes. New recordings and MIDI exports include pedal changes.</p>
            <p>Open Pedal keys (the gear) to assign a letter or digit to each pedal, in Hold or Toggle mode. Foot pedals that type a key work too.</p>
          </section>
          {/* PDF download */}
          <div className="ms-well flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3">
              <svg aria-hidden="true" width="28" height="32" viewBox="0 0 28 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="0.75" y="0.75" width="26.5" height="30.5" rx="5" fill="var(--color-white)" stroke="var(--color-divider)" strokeWidth="1.5" />
                <text x="4.5" y="21" fontSize="9" fontWeight="bold" fill="var(--color-danger)" fontFamily="sans-serif">PDF</text>
              </svg>
              <div>
                <p className="text-ink text-[15px] font-semibold">MakeShift Quick-Start Guide</p>
                <p className="text-ink-muted text-[13px]">PDF · Coming soon</p>
              </div>
            </div>
            <a href="/tutorial/makeshift-guide.pdf" download className="ms-key px-5">
              Download
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
