"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../useDialogFocus";
import { FLOWS, type FlowId } from "./flows";
import { placeCard } from "./placeCard";

const PAD = 6;

// Previews controls; only steps with an `action` run one.
export default function Walkthrough({ onClose }: { onClose: () => void }) {
  const [flowId, setFlowId] = useState<FlowId>("play");
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  useDialogFocus(root, true, onClose);

  const { steps } = FLOWS.find((flow) => flow.id === flowId)!;
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    const { style } = document.documentElement;
    const previous = style.overflow;
    style.overflow = "hidden";
    return () => { style.overflow = previous; };
  }, []);

  useLayoutEffect(() => {
    const find = () => document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    let target: HTMLElement | null = null;
    let frame = 0;
    let placed = "";

    const place = () => {
      const found = find();
      if (found !== target) {
        target?.removeAttribute("data-tour-active");
        target = found;
        target?.setAttribute("data-tour-active", "");
        target?.scrollIntoView?.({ block: "center" });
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
    const follow = () => {
      place();
      frame = requestAnimationFrame(follow);
    };
    place();
    frame = requestAnimationFrame(() => {
      // Glide only after the first placement.
      root.current?.setAttribute("data-ready", "");
      follow();
    });
    return () => {
      cancelAnimationFrame(frame);
      target?.removeAttribute("data-tour-active");
    };
  }, [step]);

  function go(to: number) {
    if (to >= steps.length) return onClose();
    setIndex(to);
    nextButton.current?.focus();
  }

  function pickFlow(id: FlowId) {
    setFlowId(id);
    setIndex(0);
  }

  function runTarget() {
    document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)?.click();
    go(index + 1);
  }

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
        data-clickable={!last || undefined}
        onClick={step.action || last ? undefined : () => go(index + 1)}
      >
        {step.action && (
          <button type="button" aria-label={step.action} className="ms-tour-action" onClick={runTarget} />
        )}
      </div>

      <div ref={card} className="ms-tour-card">
        <div className="ms-tour-body">
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Tutorials" className="ms-segment flex-1">
              {FLOWS.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={id === flowId} onClick={() => pickFlow(id)}>
                  {label}
                </button>
              ))}
            </div>
            <button type="button" aria-label="Close tutorial" className="ms-key ms-key-ghost ms-key-icon -mr-2 shrink-0" onClick={onClose}>
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <div aria-live="polite" className="mt-4">
            <div key={`${flowId}-${index}`} className="ms-swap">
              <p className="sr-only">Step {index + 1} of {steps.length}</p>
              <h2 className="text-[20px] font-bold leading-tight tracking-tight">{step.title}</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink-muted">{step.body}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <span aria-hidden="true" className="flex gap-1.5">
              {steps.map(({ target }, i) => (
                <span key={target} className="ms-tour-dot" data-on={i === index || undefined} />
              ))}
            </span>
            <span className="flex gap-2">
              {index > 0 && (
                <button type="button" className="ms-key ms-key-ghost px-3" onClick={() => go(index - 1)}>Back</button>
              )}
              <button ref={nextButton} type="button" className="ms-key ms-key-primary" onClick={() => go(index + 1)}>
                {last ? "Done" : "Next"}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
