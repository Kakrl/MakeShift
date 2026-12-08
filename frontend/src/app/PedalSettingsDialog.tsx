"use client";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { pedalIds, type Binding, type Bindings, type Pedal } from "../events/pedals";
import { useDialogFocus } from "./useDialogFocus";

export const pedalNames: Record<Pedal, string> = { sustain: "Sustain", sostenuto: "Sostenuto", soft: "Soft", none: "Release all" };
export const keyName = (code: string) => code.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ");
export type PedalNote = { target: Pedal | "reset"; text: string; tone: "hint" | "error" | "quiet" };

const modes: { mode: Binding["mode"]; label: string }[] = [{ mode: "hold", label: "Hold" }, { mode: "toggle", label: "Toggle" }];

function NoteText({ note }: { note: PedalNote | null }) {
  if (!note) return null;
  if (note.tone === "quiet") return <span className="sr-only">{note.text}</span>;
  return <span className={`mt-1.5 block ${note.tone === "error" ? "text-danger" : "text-ink-muted"}`}>{note.text}</span>;
}

export default function PedalSettingsDialog({ bindings, capture, note, onCapture, onMode, onClearKey, onReset, onClose, onHelp }: {
  bindings: Bindings;
  capture: Pedal | null;
  note: PedalNote | null;
  onCapture: (id: Pedal) => void;
  onMode: (id: Pedal, mode: Binding["mode"]) => void;
  onClearKey: (id: Pedal) => void;
  onReset: () => void;
  onClose: () => void;
  /** Opens the pedal tutorial. */
  onHelp?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chips = useRef<Partial<Record<Pedal, HTMLButtonElement | null>>>({});
  useDialogFocus(ref, true, onClose);
  const noteFor = (target: PedalNote["target"]) => (note?.target === target ? note : null);

  return createPortal(
    <div className="ms-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pedal-settings-title"
        aria-describedby="pedal-settings-help"
        className="ms-dialog w-[480px] max-w-full max-h-[90dvh] overflow-y-auto text-ink focus:outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-6">
          <div>
            <h2 id="pedal-settings-title" className="font-display text-[22px] sm:text-[24px] font-bold leading-tight tracking-tight">Pedal keys</h2>
            <p id="pedal-settings-help" className="mt-1 text-[14px] text-ink-muted">Assign a letter or digit. Foot pedals that type a key work too.</p>
          </div>
          <button type="button" className="ms-key ms-key-ghost ms-key-icon -mr-2 -mt-1 shrink-0" aria-label="Close" onClick={onClose}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <ul className="mt-3 px-5 sm:px-7">
          {pedalIds.map(id => {
            const { code, mode } = bindings[id];
            const listening = capture === id;
            const shown = listening ? "Press a key…" : code ? keyName(code) : "Not set";
            return (
              <li key={id} className="grid border-t border-divider-subtle first:border-t-0 grid-cols-[minmax(0,1fr)_32px_124px] sm:grid-cols-[minmax(0,1fr)_112px_32px_124px] items-center gap-x-2 py-3">
                <span className="col-span-3 mb-2 text-[16px] sm:col-span-1 sm:mb-0">{pedalNames[id]}</span>
                <button
                  ref={el => { chips.current[id] = el; }}
                  type="button"
                  aria-label={`${pedalNames[id]} key: ${shown}`}
                  data-listening={listening || undefined}
                  data-empty={!code || undefined}
                  className="ms-key ms-pedal-chip"
                  onClick={() => onCapture(id)}
                >
                  {shown}
                </button>
                <span className="flex size-8 items-center justify-center">
                  {code && !listening && (
                    <button
                      type="button"
                      aria-label={`Clear ${pedalNames[id]} key`}
                      className="ms-key ms-key-ghost size-8 p-0"
                      onClick={() => { onClearKey(id); chips.current[id]?.focus(); }}
                    >
                      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}
                </span>
                {id === "none" ? <span /> : (
                  <div role="group" aria-label={`${pedalNames[id]} mode`} className="ms-segment">
                    {modes.map(m => (
                      <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => { if (mode !== m.mode) onMode(id, m.mode); }}>
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}
                <p role="status" className="col-span-full text-[13px] leading-snug">
                  <NoteText note={noteFor(id)} />
                </p>
              </li>
            );
          })}
        </ul>

        <p className="px-5 pt-2 text-[14px] text-ink-muted sm:px-7">
          Pedals are included in new recordings and MIDI exports.{onHelp && <> <button type="button" className="underline" onClick={onHelp}>Pedal help</button></>}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pt-4 pb-5 sm:px-7 sm:pb-6">
          <button type="button" className="ms-key ms-key-ghost -ml-3 px-3 py-2 text-[15px]" onClick={onReset}>Reset to defaults</button>
          <p role="status" className="text-[13px] [&>span]:mt-0">
            <NoteText note={noteFor("reset")} />
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
