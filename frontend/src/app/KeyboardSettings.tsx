"use client";

import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import { paperFits, paperOctaves, sameLayout, startingNotes, type KeyboardLayout } from "../cv/keyboardLayout";
import { saveKeyboardLayout } from "../lib/keyboardSettings";
import {
  PROFILE_NAME_MAX,
  cleanName,
  deleteProfile,
  listProfiles,
  profileLayout,
  renameProfile,
  saveProfile,
  type CalibrationProfile,
  type ProfileResult,
} from "../lib/calibrationProfiles";
import { useKeyboardLayout, useVelocityEnabled } from "./useKeyboardLayout";
import { saveVelocityEnabled } from "../lib/velocitySetting";

const OCTAVE_OPTIONS = [1, 2, 3];

function profileError(result: Exclude<ProfileResult, { ok: true }>): string {
  switch (result.reason) {
    case "invalid-name": return "Enter a profile name.";
    case "invalid-layout": return "These keyboard settings cannot be saved as a profile.";
    case "duplicate-name": return "Another profile already uses that name.";
    case "not-found": return "That profile no longer exists.";
    case "quota": return "Browser storage is full. Free some space and retry.";
    default: return "Could not save profiles. Enable browser storage and retry.";
  }
}

/** Octaves, paper and saved profiles; moved from the Calibration page (#312). */
export default function KeyboardSettings({ disabled = false }: { disabled?: boolean }) {
  const layout = useKeyboardLayout();
  const velocity = useVelocityEnabled();
  const [profiles, setProfiles] = useState<CalibrationProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [draft, setDraft] = useState<{ mode: "save" | "rename"; name: string } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "replace"; name: string; clash: string } | { kind: "delete"; name: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setProfiles(listProfiles()), 0);
    return () => clearTimeout(timer);
  }, []);

  const selected = profiles.find(
    (p) => p.id === selectedProfileId && sameLayout(profileLayout(p), layout),
  ) ?? null;
  const fits = paperFits(layout);
  const paper = paperOctaves(layout);

  function changeLayout(patch: Partial<KeyboardLayout>): boolean {
    setStatus(null);
    setAlert(null);
    const octaves = patch.octaves ?? layout.octaves;
    const startingMidi = Math.min(patch.startingMidi ?? layout.startingMidi, startingNotes(octaves).at(-1)!);
    const result = saveKeyboardLayout({ ...layout, paperOctaves: paper,
      paperFitOverride: false, ...patch, octaves, startingMidi, whiteKeys: octaves * 7 + 1 });
    if (!result.ok) setAlert("Could not save keyboard settings. Enable browser storage and retry.");
    return result.ok;
  }

  function applyProfile(id: string) {
    setDraft(null);
    setSelectedProfileId(id);
    const profile = profiles.find((p) => p.id === id);
    if (!profile) return;
    const target = profileLayout(profile);
    const loaded = sameLayout(target, layout) || changeLayout({
      octaves: target.octaves,
      startingMidi: target.startingMidi,
      paperOctaves: paperOctaves(target),
      paperFitOverride: !!target.paperFitOverride,
    });
    if (loaded) setStatus(`Loaded "${profile.name}".`);
  }

  function finish(result: ProfileResult, success: (profile: CalibrationProfile) => string) {
    setProfiles(listProfiles());
    if (!result.ok) {
      setStatus(null);
      setAlert(profileError(result));
      return false;
    }
    setAlert(null);
    setStatus(success(result.profile));
    return true;
  }

  function submitDraft(name: string) {
    if (!draft) return;
    if (draft.mode === "rename") {
      if (!selected) return setDraft(null);
      if (finish(renameProfile(selected.id, name), (p) => `Renamed to "${p.name}".`)) setDraft(null);
      return;
    }
    const clash = profiles.find((p) => p.name.toLocaleLowerCase() === cleanName(name).toLocaleLowerCase());
    if (clash && clash.id !== selected?.id) return setConfirm({ kind: "replace", name, clash: clash.name });
    saveDraft(name);
  }

  function saveDraft(name: string) {
    const result = saveProfile(name, layout);
    if (finish(result, (p) => `Saved "${p.name}".`)) {
      if (result.ok) setSelectedProfileId(result.profile.id);
      setDraft(null);
    }
  }

  function deleteSelected() {
    if (!selected) return;
    setDraft(null);
    if (finish(deleteProfile(selected.id), (p) => `Deleted "${p.name}".`)) setSelectedProfileId("");
  }

  const fitAlert = fits ? null
    : `It does not fit ${paper} octave${paper === 1 ? "" : "s"} of paper. ${layout.paperFitOverride ? "It will go past the edge." : "Add more, or tick the box."}`;

  return (
    <div className="flex w-[260px] flex-col gap-3">
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
        <label htmlFor="keyboard-profile" className="ms-label">Profile</label>
        <select id="keyboard-profile" disabled={disabled} value={selected?.id ?? ""} onChange={(e) => applyProfile(e.target.value)} className="ms-input w-full py-1.5">
          <option value="">{profiles.length ? "Custom" : "None saved"}</option>
          {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label htmlFor="octave-count" className="ms-label">Octaves</label>
        <select id="octave-count" aria-describedby="octave-help" disabled={disabled} value={layout.octaves} onChange={(e) => changeLayout({ octaves: Number(e.target.value) })} className="ms-input w-full py-1.5">
          {OCTAVE_OPTIONS.map((o) => <option key={o}>{o}</option>)}
        </select>
        <label htmlFor="paper-octaves" className="ms-label">Paper octaves</label>
        <select id="paper-octaves" aria-describedby="octave-help" disabled={disabled} value={paper} onChange={(e) => changeLayout({ paperOctaves: Number(e.target.value) })} className="ms-input w-full py-1.5">
          {OCTAVE_OPTIONS.map((o) => <option key={o}>{o}</option>)}
        </select>
      </div>
      <p id="octave-help" className="text-[13px] leading-snug text-ink-muted">
        An octave is the 8 white keys from one C to the next. Octaves is how many you play. Paper octaves is how many sheets you laid out: the starter is 1, and each extension adds 1.
      </p>
      <div className="flex items-center justify-between gap-3">
        <label id="velocity-label" htmlFor="velocity" className="ms-label">Velocity</label>
        <button
          id="velocity"
          type="button"
          role="switch"
          aria-labelledby="velocity-label"
          aria-checked={velocity}
          className="ms-switch"
          onClick={() => {
            if (!saveVelocityEnabled(!velocity).ok) setAlert("Could not save keyboard settings. Enable browser storage and retry.");
          }}
        >
          <span />
        </button>
      </div>
      {!fits && (
        <label className="flex items-start gap-2 text-[13px] leading-snug text-ink">
          <input type="checkbox" disabled={disabled} className="mt-0.5 accent-(--color-focus)" checked={!!layout.paperFitOverride} onChange={(e) => changeLayout({ paperFitOverride: e.target.checked })} />
          Allow the full keyboard to extend beyond my paper
        </label>
      )}
      {draft ? (
        <form
          key={draft.mode}
          className="flex w-full flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitDraft(nameRef.current?.value ?? "");
          }}
        >
          <input
            ref={nameRef}
            aria-label="Profile name"
            autoFocus
            maxLength={PROFILE_NAME_MAX}
            defaultValue={draft.name}
            className="ms-input min-w-0 flex-1 py-1.5"
          />
          <button type="submit" className="ms-key ms-key-primary px-3 py-1.5 text-[14px]">
            {draft.mode === "rename" ? "Save name" : "Save"}
          </button>
          <button type="button" onClick={() => { setDraft(null); setAlert(null); }} className="ms-key ms-key-ghost px-3 py-1.5 text-[14px]">Cancel</button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={disabled} onClick={() => setDraft({ mode: "save", name: selected?.name ?? "" })} className="ms-key px-3 py-1.5 text-[14px]">Save profile</button>
          {selected && (
            <>
              <button type="button" disabled={disabled} onClick={() => setDraft({ mode: "rename", name: selected.name })} className="ms-key ms-key-ghost px-3 py-1.5 text-[14px]">Rename</button>
              <button type="button" disabled={disabled} onClick={() => setConfirm({ kind: "delete", name: selected.name })} className="ms-key ms-key-ghost ms-key-danger px-3 py-1.5 text-[14px]">Delete</button>
            </>
          )}
        </div>
      )}
      {(alert ?? fitAlert) && <p role="alert" className="text-[13px] leading-snug text-danger">{alert ?? fitAlert}</p>}
      {status && <p role="status" className="text-[13px] leading-snug text-ink-muted">{status}</p>}
      {confirm && (
        <ConfirmDialog
          title={confirm.kind === "delete" ? "Delete profile?" : "Replace profile?"}
          description={confirm.kind === "delete"
            ? `"${confirm.name}" will be removed from this browser.`
            : `A profile named "${confirm.clash}" already exists.`}
          confirmLabel={confirm.kind === "delete" ? "Delete profile" : "Replace profile"}
          destructive={confirm.kind === "delete"}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            if (confirm.kind === "delete") deleteSelected();
            else saveDraft(confirm.name);
          }}
        />
      )}
    </div>
  );
}
