"use client";

import { useId, useState, useSyncExternalStore } from "react";
import {
  changeLiveKeyVelocity,
  liveKeyVelocitySnapshot,
  serverLiveKeyVelocity,
  subscribeLiveKeyVelocity,
} from "../lib/liveKeyVelocity";

export default function LiveKeyVelocityControl() {
  const id = useId();
  const velocity = useSyncExternalStore(
    subscribeLiveKeyVelocity, liveKeyVelocitySnapshot, serverLiveKeyVelocity,
  );
  const [saved, setSaved] = useState(true);

  return (
    <div className="ms-card flex shrink-0 flex-wrap items-center gap-3 p-4">
      <label htmlFor={id} className="ms-label">Live key velocity</label>
      <input
        id={id}
        type="range"
        min="1"
        max="100"
        step="1"
        className="min-w-0 accent-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-focus)]"
        value={velocity}
        aria-valuetext={`${velocity}%`}
        onInput={event => setSaved(changeLiveKeyVelocity(event.currentTarget.valueAsNumber).ok)}
      />
      <output htmlFor={id}>{velocity}%</output>
      {!saved && <span role="status">Velocity changed for this visit. The preference could not be saved.</span>}
    </div>
  );
}
