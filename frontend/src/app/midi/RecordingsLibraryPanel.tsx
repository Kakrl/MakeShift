"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  createRecordingsLibrary,
  type LibraryEntry,
} from "./recordingsLibrary";
import type { Recording } from "./midiUtils";
import type { WriteResult } from "../../lib/storage";
import SongsDialog, { type MyRecordings, type SongsTab } from "../share/SongsDialog";
import SaveTakeDialog from "../share/SaveTakeDialog";
import { loadTakeShares, saveTakeShares, stopShare, type TakeShare } from "../share/shareStore";
import ConfirmDialog from "../ConfirmDialog";

type Question = { title: string; description: string; confirmLabel: string };
const DELETE: Question = {
  title: "Delete this recording?",
  description: "This can't be undone.",
  confirmLabel: "Delete recording",
};

export type RecordingsLibraryHandle = {
  completeTake(take: Recording): void;
  /** Asks whether to keep a just-finished take, then names and shares it. */
  reviewTake(takeId: string): void;
};
type Props = {
  ref: Ref<RecordingsLibraryHandle>;
  onStatusChange: (loaded: boolean, hasRecordings: boolean) => void;
  onPlayAlong?: (recording: Recording) => Promise<string | null>;
};

export default function RecordingsLibrary({ ref, onStatusChange, onPlayAlong }: Props) {
  const [library] = useState(() => createRecordingsLibrary());
  const [recordings, setRecordings] = useState<LibraryEntry[]>(() =>
    library.list(),
  );
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [shares, setShares] = useState(() => loadTakeShares());
  // Shares live here first, so a token that failed to save isn't lost.
  const sharesRef = useRef(shares);
  const [sharesUnsaved, setSharesUnsaved] = useState(false);
  const [reviewingTake, setReviewingTake] = useState<Recording | null>(null);
  // A share link (`/play/<id>` redirects to `?song=<id>`) opens that song.
  const [linkedSongId, setLinkedSongId] = useState(() => new URLSearchParams(window.location.search).get("song"));
  const [songsTab, setSongsTab] = useState<SongsTab | null>(linkedSongId !== null ? "shared" : null);
  const [asking, setAsking] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);

  const ask = useCallback(
    (question: Question) =>
      new Promise<boolean>((resolve) => {
        setAsking({
          ...question,
          answer(yes) {
            setAsking(null);
            resolve(yes);
          },
        });
      }),
    [],
  );

  const refreshLibrary = useCallback(
    (result: WriteResult) => {
      setRecordings(library.list());
      setLibraryError(
        result.ok
          ? null
          : result.reason === "quota"
            ? "Storage is full. Unsaved recordings will be lost when you leave. Download them or free space and retry."
            : "The change could not be saved. Download any unsaved recordings before leaving.",
      );
    },
    [library],
  );

  const keepShare = useCallback((id: string, share: TakeShare | null) => {
    const next = { ...sharesRef.current };
    if (share) next[id] = share;
    else delete next[id];
    sharesRef.current = next;
    setShares(next);
    const result = saveTakeShares(next);
    setSharesUnsaved(!result.ok);
    return result;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      completeTake(take: Recording) {
        refreshLibrary(library.completeTake(take));
      },
      reviewTake(takeId: string) {
        const entry = library.list().find(({ recording }) => recording.id === takeId);
        if (entry) setReviewingTake(entry.recording);
      },
    }),
    [library, refreshLibrary],
  );

  useEffect(() => {
    onStatusChange(true, recordings.length > 0);
  }, [recordings.length, onStatusChange]);

  function retrySaving() {
    refreshLibrary(library.retrySaving());
    if (sharesUnsaved) setSharesUnsaved(!saveTakeShares(sharesRef.current).ok);
  }

  // The songs dialog edits the library through these; the panel stays the
  // single owner of takes and their shares.
  const mine: MyRecordings = {
    entries: recordings,
    shares,
    rename(id, name) {
      const result = library.renameRecording(id, name);
      refreshLibrary(result);
      return result.ok;
    },
    async remove(id) {
      const share = shares[id];
      const question = share ? { ...DELETE, description: "It will also stop being shared. This can't be undone." } : DELETE;
      if (!(await ask(question))) return false;
      // Stop the share first: the take holds the only delete token, so
      // deleting it while the share is still up would leave the share for good.
      if (share) {
        try {
          await stopShare(share);
        } catch {
          setLibraryError("Sharing could not be stopped, so the recording was kept. Try again.");
          return false;
        }
        keepShare(id, null);
      }
      refreshLibrary(library.deleteRecording(id));
      return true;
    },
    keepShare,
    async stopSharing(id) {
      const share = shares[id];
      if (!share) return false;
      const stop = await ask({
        title: "Stop sharing?",
        description: "The link will stop working. Your recording stays here.",
        confirmLabel: "Stop sharing",
      });
      if (!stop) return false;
      try {
        await stopShare(share);
      } catch {
        setLibraryError("Sharing could not be stopped. Try again.");
        return false;
      }
      keepShare(id, null);
      return true;
    },
    error: libraryError,
  };

  const unsaved = recordings.filter(({ saved }) => !saved).length;

  return (
    <section aria-labelledby="recordings-heading" className="w-full text-ink">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="recordings-heading" className="ms-label">
          Songs
        </h2>
        {unsaved > 0 && <span className="ms-chip ms-chip-danger px-2 py-0.5 text-[11px] tabular-nums">{unsaved} not saved</span>}
      </div>
      {/* Storage problems stay out here, where they can't be missed. */}
      {(libraryError || sharesUnsaved) && (
        <div role="alert" className="mb-3 rounded-[10px] bg-danger/5 p-3 text-[13px] leading-relaxed text-danger">
          {libraryError && <p>{libraryError}</p>}
          {sharesUnsaved && <p>A shared song&apos;s sharing details couldn&apos;t be saved. Retry, or stop sharing it before you leave, or it can&apos;t be stopped later.</p>}
          <button type="button" className="ms-key ms-key-ghost ms-key-danger mt-2 -ml-2 px-2 py-1 text-[13px]" onClick={retrySaving}>
            Retry saving
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" data-tour="recordings" className="ms-key flex-1 px-3 py-2 text-[14px] whitespace-nowrap" onClick={() => setSongsTab("mine")}>
          {recordings.length > 0 ? `My recordings (${recordings.length})` : "My recordings"}
        </button>
        <button type="button" className="ms-key flex-1 px-3 py-2 text-[14px] whitespace-nowrap" onClick={() => setSongsTab("shared")}>
          Shared songs
        </button>
      </div>
      {reviewingTake && (
        <SaveTakeDialog
          take={reviewingTake}
          onSave={(name) => refreshLibrary(library.renameRecording(reviewingTake.id, name))}
          keepShare={(share) => keepShare(reviewingTake.id, share)}
          onDelete={async () => {
            if (!(await ask(DELETE))) return false;
            refreshLibrary(library.deleteRecording(reviewingTake.id));
            return true;
          }}
          onClose={() => setReviewingTake(null)}
        />
      )}
      {songsTab && (
        <SongsDialog
          initialTab={songsTab}
          initialSongId={linkedSongId}
          mine={mine}
          onPlayAlong={onPlayAlong}
          onClose={() => {
            setSongsTab(null);
            // Used once; the buttons open the lists from now on, and a
            // reload shouldn't reopen the song.
            if (linkedSongId !== null) {
              setLinkedSongId(null);
              const url = new URL(window.location.href);
              url.searchParams.delete("song");
              window.history.replaceState(window.history.state, "", url);
            }
          }}
        />
      )}
      {asking && (
        <ConfirmDialog
          title={asking.title}
          description={asking.description}
          confirmLabel={asking.confirmLabel}
          onConfirm={() => asking.answer(true)}
          onCancel={() => asking.answer(false)}
        />
      )}
    </section>
  );
}
