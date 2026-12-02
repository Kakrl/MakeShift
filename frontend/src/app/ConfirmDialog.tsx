"use client";

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "./useDialogFocus";

/** Asks before a destructive action; can stack above another dialog. */
export default function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = true,
  onConfirm,
  onCancel,
}: {
  title: string;
  description?: ReactNode;
  /** A specific verb, like "Delete recording". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Red confirm key; false gives the black primary key. */
  destructive?: boolean;
  onConfirm: () => void;
  /** Cancel, Escape and the backdrop all call this. */
  onCancel: () => void;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(ref, true, onCancel);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  // Keeps these keys from reaching a dialog underneath.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    const items = [cancelRef.current, confirmRef.current].filter((item) => item !== null);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.shiftKey ? -1 : 1;
    const next = index === -1 ? (event.shiftKey ? items.length - 1 : 0) : (index + step + items.length) % items.length;
    items[next]?.focus();
  }

  return createPortal(
    <div
      className="ms-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4"
      onClick={(event) => {
        event.stopPropagation();
        onCancel();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        className="ms-dialog w-[420px] max-w-full p-6 text-ink focus:outline-none sm:p-7"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <h2 id={`${id}-title`} className="font-display text-[22px] font-bold leading-tight tracking-tight">
          {title}
        </h2>
        {description && (
          <p id={`${id}-description`} className="mt-2 text-[15px] leading-relaxed text-ink-muted">
            {description}
          </p>
        )}
        <div className="mt-6 flex gap-2 sm:justify-end">
          <button ref={cancelRef} type="button" className="ms-key flex-1 px-4 py-2.5 text-[15px] sm:flex-none" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`ms-key ${destructive ? "ms-key-danger" : "ms-key-primary"} flex-1 px-4 py-2.5 text-[15px] sm:flex-none`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
