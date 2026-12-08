import { validRecordedPedals, copyPedals, type RecordedPedals } from "../app/midi/recordedPedals";
import { isMeter, restoreMeter, type Meter } from "./meter";
// Shared recordings API contract (#117). Server routes and client code both
// import these types and `validateUpload`, so an upload the client accepts is
// exactly one the server accepts. Limits mirror the `recordings` table checks
// in supabase/migrations; note and duration caps are API-only.
import type { RecordedNote } from "../app/midi/midiUtils";
import { pitchToMidi } from "../cv/noteMap";
import { hasBlockedWord } from "./nameFilter";

export const RECORDING_LIMITS = {
  titleLength: { min: 1, max: 100 },
  authorNameLength: { min: 1, max: 50 },
  deviceIdLength: { min: 1, max: 128 },
  bpm: { min: 20, max: 400 },
  // Recorder velocities are 1-100 (see pianoConsumers.ts).
  velocity: { min: 1, max: 100 },
  maxNotes: 10_000,
  maxPedalEvents: 10_000,
  maxDurationMs: 30 * 60 * 1000,
} as const;

/** Recordings per `GET /api/recordings` page. */
export const RECORDING_LIST_PAGE_SIZE = 6;

/** One row in `GET /api/recordings`; omits the note list. */
export type RecordingSummary = {
  id: string;
  title: string;
  authorName: string;
  bpm: number;
  meter?: Meter;
  durationMs: number;
  noteCount: number;
  /** Octaves of keyboard the song spans, at least 1: see `recordingOctaves`. */
  octaves: number;
  createdAt: string;
  replayCount: number;
};

/** `GET /api/recordings/:id`. */
export type SharedRecording = RecordingSummary & { notes: RecordedNote[]; pedals?: RecordedPedals };

export const RECORDING_SORTS = ["most-replays", "newest", "oldest", "longest"] as const;
export type RecordingSort = (typeof RECORDING_SORTS)[number];

/** Wall-clock playing time required for a replay; zero-duration songs never qualify. */
export function replayThresholdMs(durationMs: number): number {
  const storedDurationMs = Math.round(durationMs);
  return storedDurationMs >= 30000 ? 30000 : Math.ceil(storedDurationMs / 2);
}
/** Matches `delete_inactive_recordings` in the #289 migration. */
export const SHARED_RETENTION_DAYS = 30;
/** Sheets come in one, two and three octaves. */
export const OCTAVE_CHOICES = [1, 2, 3] as const;
export const MAX_QUERY_IDS = 100;
/** Shared recording ids; mock and local ids are not UUIDs. */
export const RECORDING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_SEARCH_LENGTH = 100;

/** Query of `GET /api/recordings`; every field is optional. */
export type RecordingListQuery = {
  /** Case-insensitive title match. */
  q?: string;
  /** Defaults to newest. */
  sort?: RecordingSort;
  /** Only songs that fit a sheet of this many octaves or fewer. */
  maxOctaves?: number;
  /** Only these recordings (favorites), at most MAX_QUERY_IDS. */
  ids?: string[];
};

/** Octaves of the smallest sheet holding the notes: sheets run C to C, so B4 and D5 need two. */
export function recordingOctaves(notes: readonly RecordedNote[]): number {
  let low = Infinity;
  let high = -Infinity;
  for (const { pitch } of notes) {
    const midi = pitchToMidi(pitch);
    if (midi === null) continue;
    low = Math.min(low, midi);
    high = Math.max(high, midi);
  }
  return high < low ? 1 : Math.max(1, Math.ceil((high - Math.floor(low / 12) * 12) / 12));
}

/** `GET /api/recordings`, newest first unless `sort` says otherwise. Pass `nextCursor` back to get the next page; null on the last page. */
export type RecordingListResponse = {
  recordings: RecordingSummary[];
  nextCursor: string | null;
};

/** `POST /api/recordings` body. The server derives duration and note count from `notes`. */
export type UploadRecordingRequest = {
  title: string;
  authorName: string;
  deviceId: string;
  bpm: number;
  meter?: Meter;
  notes: RecordedNote[];
  pedals?: RecordedPedals;
};

/** Returned once on upload; only a hash of `deleteToken` is stored. */
export type UploadRecordingResponse = { id: string; deleteToken: string };

/** `DELETE /api/recordings/:id` body. */
export type DeleteRecordingRequest = { deleteToken: string };
export type DeleteRecordingResponse = { deleted: true };

export type ValidationIssue = { field: string; message: string };

/** Error body for any non-2xx response; `issues` is set for 400 validation failures. */
export type RecordingApiError = { error: string; issues?: ValidationIssue[] };

export type UploadValidation =
  | { ok: true; value: UploadRecordingRequest }
  | { ok: false; issues: ValidationIssue[] };

/** End of the last note, in recording milliseconds. */
export function recordingDurationMs(notes: readonly RecordedNote[], pedals?: RecordedPedals): number {
  return notes.reduce(
    (end, note) => Math.max(end, note.startMs + note.durationMs),
    pedals?.events.reduce((end, e) => Math.max(end, e.timeMs), 0) ?? 0,
  );
}

export type NameIssues = { title?: string; authorName?: string };

export function blockedNameMessage(field: "title" | "authorName", value: string): string | null {
  if (!hasBlockedWord(value)) return null;
  return field === "title"
    ? "That song name has a word we don't allow. Try another name."
    : "That name has a word we don't allow. Try another name.";
}

export function blockedNameIssues(title: string, authorName: string): NameIssues {
  const issues: NameIssues = {};
  const titleMessage = blockedNameMessage("title", title);
  const authorMessage = blockedNameMessage("authorName", authorName);
  if (titleMessage) issues.title = titleMessage;
  if (authorMessage) issues.authorName = authorMessage;
  return issues;
}

// Counts code points, as Postgres char_length does, not UTF-16 units.
// Stops just past `max` so oversized input is not copied into an array.
function charLength(value: string, max: number): number {
  let length = 0;
  for (let i = 0; i < value.length && length <= max; length++)
    i += value.codePointAt(i)! > 0xffff ? 2 : 1;
  return length;
}

function text(
  issues: ValidationIssue[],
  body: Record<string, unknown>,
  field: "title" | "authorName" | "deviceId",
  limits: { min: number; max: number },
): string {
  const value = body[field];
  if (typeof value !== "string") {
    issues.push({ field, message: `${field} must be a string` });
    return "";
  }
  const trimmed = value.trim();
  const length = charLength(trimmed, limits.max);
  if (length < limits.min || length > limits.max)
    issues.push({
      field,
      message: `${field} must be ${limits.min}-${limits.max} characters`,
    });
  else if (field !== "deviceId") {
    const message = blockedNameMessage(field, trimmed);
    if (message) issues.push({ field, message });
  }
  return trimmed;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function noteIssue(note: unknown): string | null {
  if (!isRecord(note)) return "must be an object";
  const { pitch, velocity, startMs, durationMs } = note;
  if (typeof pitch !== "string" || pitchToMidi(pitch) === null)
    return "pitch must be a note name such as C4 within MIDI 0-127";
  const { min, max } = RECORDING_LIMITS.velocity;
  if (!Number.isInteger(velocity) || !inRange(velocity, min, max))
    return `velocity must be an integer ${min}-${max}`;
  const maxMs = RECORDING_LIMITS.maxDurationMs;
  if (!inRange(startMs, 0, maxMs))
    return `startMs must be 0-${maxMs}`;
  if (!inRange(durationMs, 0, maxMs - startMs))
    return `durationMs must be non-negative and end by ${maxMs} ms`;
  return null;
}

/**
 * Validates an untrusted upload body. Returns a normalized copy (trimmed text,
 * known note fields only) or every top-level issue plus the first bad note.
 */
export function validateUpload(body: unknown): UploadValidation {
  if (!isRecord(body))
    return { ok: false, issues: [{ field: "body", message: "body must be an object" }] };

  const issues: ValidationIssue[] = [];
  const title = text(issues, body, "title", RECORDING_LIMITS.titleLength);
  const authorName = text(issues, body, "authorName", RECORDING_LIMITS.authorNameLength);
  const deviceId = text(issues, body, "deviceId", RECORDING_LIMITS.deviceIdLength);

  if (body.meter !== undefined && !isMeter(body.meter)) issues.push({ field: "meter", message: "Invalid time signature" });
  const { bpm } = body;
  const bpmLimits = RECORDING_LIMITS.bpm;
  if (!Number.isInteger(bpm) || !inRange(bpm, bpmLimits.min, bpmLimits.max))
    issues.push({
      field: "bpm",
      message: `bpm must be an integer ${bpmLimits.min}-${bpmLimits.max}`,
    });

  const { notes } = body;
  if (!Array.isArray(notes)) {
    issues.push({ field: "notes", message: "notes must be an array" });
  } else if (notes.length === 0 || notes.length > RECORDING_LIMITS.maxNotes) {
    issues.push({
      field: "notes",
      message: `notes must contain 1-${RECORDING_LIMITS.maxNotes} notes`,
    });
  } else {
    // Report only the first bad note so a large invalid upload gives a bounded error.
    for (const [index, note] of notes.entries()) {
      const message = noteIssue(note);
      if (message) {
        issues.push({ field: `notes[${index}]`, message });
        break;
      }
    }
  }

  if (Array.isArray(notes) && !validRecordedPedals(body.pedals, notes)) issues.push({ field: "pedals", message: "Invalid or unsupported pedal controls" });

  if (body.pedals && validRecordedPedals(body.pedals, Array.isArray(notes) ? notes : [])) {
    const pedals = body.pedals as RecordedPedals;
    if (pedals.events.length > RECORDING_LIMITS.maxPedalEvents || pedals.events.some(e => e.timeMs > RECORDING_LIMITS.maxDurationMs)) issues.push({ field: "pedals", message: "Pedal controls exceed sharing limits" });
  }

  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    value: {
      ...(body.pedals ? { pedals: copyPedals(body.pedals as RecordedPedals) } : {}),
      title,
      authorName,
      deviceId,
      bpm: bpm as number,
      meter: restoreMeter(body.meter),
      notes: (notes as RecordedNote[]).map(
        ({ pitch, velocity, startMs, durationMs }) => ({
          pitch,
          velocity,
          startMs,
          durationMs,
        }),
      ),
    },
  };
}
