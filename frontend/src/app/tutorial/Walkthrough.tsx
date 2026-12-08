"use client";

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../useDialogFocus";
import { FLOWS, type FlowId, type TourStart, type TourWait } from "./flows";
import TiltVisual from "./TiltVisual";
import { readStored, writeStored } from "../../lib/storage";
import { canSpeak, speak } from "./speech";
import { fitsBeside, placeCard } from "./placeCard";

const PAD = 6;
const MENU_TITLE = "Learn how to";

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

const LOCKED_HINT: Record<TourWait, string> = {
  scan: "to scan",
  sound: "to turn on sound",
};

// Clicks must not steal Enter from Next.
const keepFocus = (event: MouseEvent) => event.preventDefault();

const isTouch = () => window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;

type Props = {
  onClose: () => void;
  firstVisit?: boolean;
  /** What each waiting step waits for is done. */
  ready: Record<TourWait, boolean>;
  /** Set while scanning needs a saved calibration first. */
  onCalibrate?: (at: TourStart) => void;
  /** Turns on piano sound if it is ready. */
  onTurnOnSound?: () => void;
  start?: TourStart | null;
};

// Previews controls; only steps with an `action` run one.
export default function Walkthrough({ onClose, firstVisit = false, ready, onCalibrate, onTurnOnSound, start = null }: Props) {
  // null shows the menu.
  const [flowId, setFlowId] = useState<FlowId | null>(start?.flowId ?? null);
  const [index, setIndex] = useState(start?.index ?? 0);
  const [voiceOn, setVoiceOn] = useState(() => readStored("tutorial-voice", 1, true, isBoolean));
  const [touch] = useState(isTouch);
  const root = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  useDialogFocus(root, true, onClose);

  const steps = FLOWS.find((flow) => flow.id === flowId)?.steps ?? [];
  const step = steps.at(index) ?? null;
  const last = index === steps.length - 1;
  const locked = !!step?.waitsFor && !ready[step.waitsFor];
  const action = step?.action;
  // Scan stays hidden until calibrated, so light the camera instead.
  const calibrateFirst = step?.waitsFor === "scan" && !!onCalibrate;
  const targetName = calibrateFirst ? "camera" : step?.target;
  const enterHint = locked ? LOCKED_HINT[step!.waitsFor!] : last ? "to finish" : "to go to the next step";
  const prompt = !touch ? `Press Enter ${enterHint}` : locked ? `Tap the highlight ${enterHint}` : `Tap ${last ? "Done" : "Next"} ${enterHint}`;
  const narration = step?.lookDown ? `${step.title}. ${step.body} ${prompt}.` : null;

  const waiting = useRef<string | null>(null);
  const focusedStep = useRef(`${flowId}-${index}`);
  useEffect(() => {
    const here = `${flowId}-${index}`;
    if (focusedStep.current === here) return;
    focusedStep.current = here;
    const next = nextButton.current;
    (next && !next.disabled ? next : root.current)?.focus();
  }, [flowId, index]);

  useEffect(() => {
    if (!voiceOn || !narration) return;
    const stop = speak(narration);
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [voiceOn, narration]);

  useEffect(() => {
    const { style } = document.documentElement;
    const previous = style.overflow;
    style.overflow = "hidden";
    return () => { style.overflow = previous; };
  }, []);

  useLayoutEffect(() => {
    const find = () => targetName ? document.querySelector<HTMLElement>(`[data-tour="${targetName}"]`) : null;
    let target: HTMLElement | null = null;
    let frame = 0;
    let placed = "";
    const schedule = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };
    // jsdom has no ResizeObserver.
    const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    const mounted = new MutationObserver(schedule);

    const place = () => {
      const found = find();
      if (found !== target) {
        target?.removeAttribute("data-tour-active");
        if (target) resized?.unobserve(target);
        target = found;
        target?.setAttribute("data-tour-active", "");
        if (target) resized?.observe(target);
        for (const block of ["center", "end", "start", "center"] as const) {
          target?.scrollIntoView?.({ block });
          if (!target || !card.current || fitsBeside(target.getBoundingClientRect(), card.current.offsetHeight + PAD, window.innerHeight)) break;
        }
      }
      if (!card.current || !spot.current) return;
      const rect = target?.getBoundingClientRect();
      const box = rect
        ? { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
        : null;
      const size = { width: card.current.offsetWidth, height: card.current.offsetHeight };
      const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const at = placeCard(box, size, view);
      // An empty hole still dims the page.
      const hole = box ?? { left: view.width / 2, top: view.height / 2, width: 0, height: 0 };
      const next = [hole.left, hole.top, hole.width, hole.height, at.left, at.top].map(Math.round).join();
      if (next === placed) return;
      placed = next;
      Object.assign(spot.current.style, {
        transform: `translate(${hole.left}px, ${hole.top}px)`,
        width: `${hole.width}px`,
        height: `${hole.height}px`,
      });
      card.current.style.transform = `translate(${at.left}px, ${at.top}px)`;
    };
    place();
    // Glide only after the first placement.
    const ready = requestAnimationFrame(() => root.current?.setAttribute("data-ready", ""));
    // Re-place on layout changes, not every frame.
    resized?.observe(document.body);
    if (card.current) resized?.observe(card.current);
    mounted.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(ready);
      cancelAnimationFrame(frame);
      resized?.disconnect();
      mounted.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      target?.removeAttribute("data-tour-active");
    };
  }, [step, targetName]);

  function go(to: number) {
    waiting.current = null;
    if (to > index && locked) return;
    if (to >= steps.length) return onClose();
    if (to < 0) return pickFlow(null);
    setIndex(to);
  }

  function pickFlow(id: FlowId | null) {
    setFlowId(id);
    setIndex(0);
  }

  // A step whose action is still running moves on once it is done.
  useEffect(() => {
    if (locked || waiting.current !== `${flowId}-${index}`) return;
    waiting.current = null;
    go(index + 1);
  });

  function runTarget() {
    if (calibrateFirst && flowId) return onCalibrate?.({ flowId, index });
    if (step?.target === "sound") onTurnOnSound?.();
    else {
      const target = document.querySelector<HTMLElement>(`[data-tour="${step?.target}"]`);
      (target?.querySelector<HTMLElement>("[data-tour-run]") ?? target)?.click();
    }
    if (locked) waiting.current = `${flowId}-${index}`;
    else go(index + 1);
  }

  function toggleVoice() {
    setVoiceOn(!voiceOn);
    writeStored("tutorial-voice", 1, !voiceOn);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      // Holding Enter must not skip through the steps.
      if (event.repeat) {
        if (key === "enter") event.preventDefault();
        return;
      }
      const onControl = event.target instanceof Element && event.target.closest("button,a");
      const choice = step ? undefined : FLOWS[Number(key) - 1];
      if (key === "t" && step?.lookDown && canSpeak()) toggleVoice();
      else if (choice) pickFlow(choice.id);
      else if (!step && firstVisit && key === "enter" && !onControl) pickFlow(FLOWS[0].id);
      else if (!step) return;
      else if (key === "enter" && !onControl && locked) runTarget();
      else if (key === "enter" && !onControl) go(index + 1);
      else if (key === "arrowright" && !last) go(index + 1);
      else if (key === "arrowleft") go(index - 1);
      else if (key === "d" && step.target === "print") runTarget();
      else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  return createPortal(
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial"
      className="ms-tour fixed inset-0 z-[60] overflow-hidden text-ink focus:outline-none"
    >
      <div
        ref={spot}
        className="ms-tour-spot"
        data-clickable={(step && (action || !last)) || undefined}
        onClick={!step || action || last ? undefined : () => go(index + 1)}
      >
        {action && (
          <button type="button" aria-label={action} className="ms-tour-action" onClick={runTarget} />
        )}
      </div>

      <div ref={card} className="ms-tour-card">
        <div className="ms-tour-body">
          <button type="button" aria-label="Close tutorial" className="ms-key ms-key-ghost ms-key-icon absolute top-2 right-2" onClick={onClose}>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          </button>

          <div aria-live="polite">
            <div key={`${flowId}-${index}`} className="ms-swap">
              {step && <p className="sr-only">Step {index + 1} of {steps.length}</p>}
              {step?.image && (
                <Image {...step.image} alt={step.image.alt} loading="eager" unoptimized className="ms-tour-image" />
              )}
              {step?.lookDown && <TiltVisual />}
              <h2 className="pr-9 text-[23px] font-bold leading-tight tracking-tight sm:text-[28px]">{step?.title ?? MENU_TITLE}</h2>
              {step && <p className="mt-2 text-[18px] leading-snug text-ink sm:text-[20px]">{step.body}</p>}
            </div>
          </div>

          {!step && (
            <div className="mt-5 flex flex-col gap-3">
              {FLOWS.map(({ id, label }, i) => (
                <button
                  key={id}
                  type="button"
                  data-flow={id}
                  aria-keyshortcuts={String(i + 1)}
                  className={`ms-key justify-between py-3.5 text-[20px] ${firstVisit && i === 0 ? "ms-key-primary" : ""}`}
                  onClick={() => pickFlow(id)}
                >
                  {label}
                  <kbd aria-hidden="true" className="ms-tour-kbd text-[16px]">{i + 1}</kbd>
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-col items-start gap-1.5 text-[16px] leading-snug text-ink-muted">
            {step?.lookDown && canSpeak() && (
              <button type="button" className="ms-tour-hint" onMouseDown={keepFocus} onClick={toggleVoice}>
                {touch ? `Turn ${voiceOn ? "off" : "on"} voice` : <>Press <kbd className="ms-tour-kbd">T</kbd> to turn {voiceOn ? "off" : "on"} voice</>}
              </button>
            )}
            {step && !touch && <p className="max-sm:hidden">Press <kbd className="ms-tour-kbd">Enter</kbd> {enterHint}</p>}
          </div>

          {step && <div className="mt-4 flex items-center justify-between gap-3">
            <span aria-hidden="true" className="flex gap-1.5">
              {steps.map((_, i) => (
                <span key={i} className="ms-tour-dot" data-on={i === index || undefined} />
              ))}
            </span>
            <span className="flex gap-2">
              <button type="button" className="ms-key ms-key-ghost px-3 text-[18px]" onClick={() => go(index - 1)}>Back</button>
              <button ref={nextButton} type="button" disabled={locked} className="ms-key ms-key-primary px-6 text-[18px]" onClick={() => go(index + 1)}>
                {last ? "Done" : "Next"}
              </button>
            </span>
          </div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
