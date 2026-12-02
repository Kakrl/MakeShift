"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  loadOrCreateProfile,
  saveProfile,
  isValidDisplayName,
  PROFILE_CHANGE_EVENT,
  type DeviceProfile,
} from "../../lib/deviceProfile";
import { blockedNameMessage, RECORDING_LIMITS } from "../../lib/recordings";
import { focusOnFinePointer } from "../share/focusOnFinePointer";

/**
 * The name shown on songs you share, at the top of My recordings. It reads
 * as one line until you edit it; the first share asks for it once, and
 * later shares use it without asking.
 */
export default function DeviceProfilePanel() {
  const [initial] = useState(() => loadOrCreateProfile());
  const [profile, setProfile] = useState(initial.profile);
  const [name, setName] = useState(initial.profile.displayName);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState(
    initial.result.ok
      ? ""
      : "Your device profile could not be saved. Try saving your name again.",
  );
  const [error, setError] = useState(!initial.result.ok);

  // Sharing a song with a new name updates this line as well.
  useEffect(() => {
    const changed = (event: Event) => {
      const next = (event as CustomEvent<DeviceProfile>).detail;
      setProfile(next);
      setName(next.displayName);
    };
    window.addEventListener(PROFILE_CHANGE_EVENT, changed);
    return () => window.removeEventListener(PROFILE_CHANGE_EVENT, changed);
  }, []);

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const blocked = blockedNameMessage("authorName", name);
    if (blocked) {
      setError(true);
      setMessage(blocked);
      return;
    }
    const next = { ...profile, displayName: name.trim() };
    const result = saveProfile(next);
    setError(!result.ok);
    if (!result.ok) {
      setMessage("Your profile could not be saved. Try again.");
      return;
    }
    setProfile(result.profile);
    setName(result.profile.displayName);
    setEditing(false);
    setMessage("Sharing name saved.");
  }

  function cancel() {
    setName(profile.displayName);
    setEditing(false);
  }

  return (
    <section aria-labelledby="profile-heading" className="ms-well mb-3 w-full rounded-[14px] px-3.5 py-2.5 text-ink">
      <h3 id="profile-heading" className="sr-only">
        Sharing name
      </h3>
      {editing ? (
        <form onSubmit={handleSave} className="ms-rise py-1">
          <label htmlFor="display-name" className="ms-label mb-1.5 block">
            Sharing name
          </label>
          <input
            id="display-name"
            value={name}
            maxLength={RECORDING_LIMITS.authorNameLength.max}
            placeholder="First name or nickname"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                cancel();
              }
            }}
            aria-describedby="display-name-help"
            autoComplete="nickname"
            className="ms-input w-full"
            ref={focusOnFinePointer}
          />
          <p id="display-name-help" className="mt-1.5 text-[13px] text-ink-muted">
            Shown on songs you share. Don&apos;t use your full name.
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="submit"
              disabled={!isValidDisplayName(name)}
              aria-label="Save sharing name"
              className="ms-key ms-key-primary flex-1 px-3 py-2 text-[14px]"
            >
              Save
            </button>
            <button type="button" className="ms-key flex-1 px-3 py-2 text-[14px]" onClick={cancel}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 text-[14px] text-ink-muted">
            {profile.displayName ? (
              <>
                Sharing as{" "}
                <span className="font-medium text-ink break-words">{profile.displayName}</span>
              </>
            ) : (
              "No sharing name yet"
            )}
          </p>
          <button
            type="button"
            className="ms-key ms-key-ghost -mr-2 shrink-0 px-2 py-1 text-[14px]"
            onClick={() => {
              setMessage("");
              setEditing(true);
            }}
          >
            {profile.displayName ? "Edit" : "Set name"}
          </button>
        </div>
      )}
      {message && (
        <p
          role={error ? "alert" : "status"}
          // Success is read out only; the line above already shows the name.
          className={error ? "mt-1.5 text-[13px] text-danger" : "sr-only"}
        >
          {message}
        </p>
      )}
    </section>
  );
}
