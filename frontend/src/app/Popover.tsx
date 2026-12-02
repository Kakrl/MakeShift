"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** Opens upward from the transport bar; content stays mounted. */
export default function Popover({
  label,
  trigger,
  triggerLabel,
  triggerClassName = "",
  align = "start",
  panelClassName = "",
  disabled = false,
  children,
}: {
  label: string;
  trigger: ReactNode;
  triggerLabel?: string;
  triggerClassName?: string;
  align?: "start" | "end";
  panelClassName?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative max-sm:static">
      <button
        ref={button}
        type="button"
        aria-label={triggerLabel}
        disabled={disabled}
        aria-expanded={open && !disabled}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      <div
        id={id}
        role="group"
        aria-label={label}
        hidden={!open || disabled}
        className={`ms-popover absolute bottom-full z-40 mb-2 ${align === "end" ? "right-0 origin-bottom-right" : "left-0 origin-bottom-left"} ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
