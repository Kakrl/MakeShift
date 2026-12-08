"use client";
import { useEffect, useRef, useState } from "react";
import { browserAudio, type PedalState } from "./audio/audioEngine";
import { allowedCode, defaultBindings, pedalIds, PedalController, validBindings, type Binding, type Bindings, type Pedal } from "../events/pedals";
import { browserStorage, readStored, storageKey, writeStored } from "../lib/storage";
import PedalSettingsDialog, { keyName, pedalNames, type PedalNote } from "./PedalSettingsDialog";

const pressable = ["sustain", "sostenuto", "soft"] as const;
const blocked = "Storage blocked: works for this visit only.";

function commit(owner: PedalController | null, next: Bindings) {
  owner?.rebind(next);
  return writeStored("pedal-bindings", 1, next).ok;
}

function GearIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function KeyChip({ code }: { code: string }) {
  return code ? <kbd aria-hidden="true" className="ms-pedal-kbd">{keyName(code)}</kbd> : null;
}

export default function PedalControls({ active, locked = false, clearRef, onTransition, onHelp }: { onTransition?: (state: PedalState) => void; active: boolean; locked?: boolean; clearRef?: { current: (() => void) | null }; onHelp?: () => void }) {
  const [state, setState] = useState<PedalState>({ sustain: false, sostenuto: false, soft: false });
  const [bindings, setBindings] = useState(defaultBindings);
  const [capture, setCapture] = useState<Pedal | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<PedalNote | null>(null);
  const [loadNote, setLoadNote] = useState("");
  const transition = useRef(onTransition);
  useEffect(() => { transition.current = onTransition; });
  const controller = useRef<PedalController | null>(null);
  useEffect(() => {
    const loaded = readStored("pedal-bindings", 1, defaultBindings(), validBindings);
    // Stored bindings load after hydration to match SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBindings(loaded);
    try {
      const area = browserStorage();
      const raw = area?.getItem(storageKey("pedal-bindings", 1));
      if (!area) setLoadNote("Pedal keys won't be saved in this browser.");
      else if (raw && !validBindings(JSON.parse(raw))) setLoadNote("Saved pedal keys were invalid and have been reset.");
    } catch { setLoadNote("Saved pedal keys couldn't be read and have been reset."); }
    const owner = new PedalController(loaded, s => browserAudio.setPedals(s), s => { setState(s); transition.current?.(s); });
    controller.current = owner;
    if (clearRef) clearRef.current = () => owner.clear();
    const unsubscribe = browserAudio.subscribeInvalidation(() => owner.clear(false));
    return () => { owner.clear(); unsubscribe(); controller.current = null; if (clearRef) clearRef.current = null; };
  }, [clearRef]);
  useEffect(() => {
    const owner = controller.current;
    if (!active) owner?.clear();
    const clear = () => owner?.clear();
    const visibility = () => { if (document.hidden) clear(); };
    const down = (e: KeyboardEvent) => {
      if (capture) {
        if (e.code === "Tab") { setCapture(null); setNote(null); return; }
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat || e.isComposing) return;
        if (e.code === "Escape") { setCapture(null); setNote(null); return; }
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !allowedCode(e.code)) {
          setNote({ target: capture, tone: "error", text: "Use a letter or digit without modifier keys." }); return;
        }
        const taken = pedalIds.find(id => id !== capture && bindings[id].code === e.code);
        if (taken) {
          setNote({ target: capture, tone: "error", text: `${keyName(e.code)} is already assigned to ${pedalNames[taken]}.` }); return;
        }
        const next = { ...bindings, [capture]: { ...bindings[capture], code: e.code } };
        const ok = commit(owner, next);
        setBindings(next); setCapture(null);
        setNote(ok ? { target: capture, tone: "quiet", text: `${pedalNames[capture]} set to ${keyName(e.code)}.` } : { target: capture, tone: "error", text: blocked });
        if (ok) setLoadNote("");
        return;
      }
      if (!active || browserAudio.isInputPaused) { owner?.suppressKey(e.code); return; }
      if (!active || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
          (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=dialog]:not(.ms-tour)"))) return;
      if (owner?.keydown(e.code, e.repeat)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => owner?.keyup(e.code);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", down, true); window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", visibility);
    };
  }, [active, capture, bindings]);

  function save(next: Bindings, target: PedalNote["target"], done: string) {
    const ok = commit(controller.current, next);
    setBindings(next);
    setNote(ok ? { target, tone: "quiet", text: done } : { target, tone: "error", text: blocked });
    if (ok) setLoadNote("");
  }
  function startCapture(id: Pedal) {
    controller.current?.clear();
    setCapture(id);
    setNote({ target: id, tone: "hint", text: "Press a letter or digit. Escape cancels." });
  }
  function setMode(id: Pedal, mode: Binding["mode"]) {
    setCapture(null);
    save({ ...bindings, [id]: { ...bindings[id], mode } }, id, `${pedalNames[id]} set to ${mode === "hold" ? "Hold" : "Toggle"}.`);
  }
  function clearKey(id: Pedal) {
    setCapture(null);
    save({ ...bindings, [id]: { ...bindings[id], code: "" } }, id, `${pedalNames[id]} key cleared.`);
  }
  function reset() {
    setCapture(null);
    save(defaultBindings(), "reset", "Pedal keys reset.");
  }
  function close() {
    setOpen(false); setCapture(null); setNote(null);
  }

  const anyDown = state.sustain || state.sostenuto || state.soft;
  return <div role="group" aria-label="Piano pedals" data-tour="pedals" className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-ink">
    <div className="flex items-center gap-1.5">
      {pressable.map(id => {
        const code = bindings[id].code;
        return <button key={id} type="button" aria-pressed={state[id]} aria-label={`${pedalNames[id]} pedal`}
          aria-keyshortcuts={code && !code.startsWith("Numpad") ? keyName(code) : undefined}
          disabled={!active} onClick={() => controller.current?.toggle(id)} className="ms-key ms-pedal">
          {pedalNames[id]}<KeyChip code={code} />
        </button>;
      })}
    </div>
    <div className="flex items-center gap-0.5">
      <button type="button" aria-label={pedalNames.none} title={pedalNames.none} disabled={!active || !anyDown} onClick={() => controller.current?.toggle("none")} className="ms-key ms-key-ghost ms-pedal ms-pedal-release">
        <ReleaseIcon /><KeyChip code={bindings.none.code} />
      </button>
      <button type="button" aria-label="Pedal keys" data-tour="pedal-keys" aria-haspopup="dialog" disabled={locked} onClick={() => setOpen(true)} className="ms-key ms-key-ghost ms-key-icon">
        <GearIcon />
      </button>
    </div>
    {loadNote && <p role="status" className="basis-full text-[13px] text-ink-muted">{loadNote}</p>}
    {open && <PedalSettingsDialog bindings={bindings} capture={capture} note={note} onCapture={startCapture}
      onMode={setMode} onClearKey={clearKey} onReset={reset} onClose={close} onHelp={onHelp && (() => { close(); onHelp(); })} />}
  </div>;
}

function ReleaseIcon() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 16V5M7 10l5-5 5 5M5 20h14" />
  </svg>;
}
