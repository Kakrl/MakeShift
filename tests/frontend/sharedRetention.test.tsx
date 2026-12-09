// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SaveTakeDialog from "../../frontend/src/app/share/SaveTakeDialog";
import SongsDialog, { type MyRecordings } from "../../frontend/src/app/share/SongsDialog";
import type { KeepShare } from "../../frontend/src/app/share/shareStore";
import { SHARED_RETENTION_DAYS } from "../../frontend/src/lib/recordings";

const take = {
  id: "take-1",
  name: "Untitled recording",
  bpm: 120,
  createdAt: "2026-10-01T00:00:00.000Z",
  notes: [{ pitch: "C4", velocity: 80, startMs: 0, durationMs: 500 }],
};
const notice = /Shared songs are removed after 30 days without a play/;

describe("inactive shared recording retention (#289)", () => {
  const keepShare = vi.fn<KeepShare>(() => ({ ok: true }));
  beforeEach(() => {
    window.history.pushState({}, "", "/?mock=1");
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      disconnect() {}
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("matches the database cleanup default", () => {
    const migration = readFileSync(
      resolve(process.cwd(), "../supabase/migrations/20261208000000_recording_retention.sql"),
      "utf8",
    );
    expect(migration).toContain(`p_inactive_for interval default interval '${SHARED_RETENTION_DAYS} days'`);
    expect(SHARED_RETENTION_DAYS).toBe(30);
  });

  it("explains retention only once the take is shared with everyone", () => {
    render(createElement(SaveTakeDialog, { take, onSave: vi.fn(), keepShare, onDelete: () => true, onClose: vi.fn() }));
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    expect(screen.queryByText(notice)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Everyone/ }));
    expect(screen.getByText(notice)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Only me/ }));
    expect(screen.queryByText(notice)).toBeNull();
  });

  it("explains retention before sharing from My recordings", () => {
    const mine: MyRecordings = {
      entries: [{ recording: { ...take, name: "Practice" }, saved: true }],
      shares: {},
      rename: () => true,
      remove: async () => false,
      keepShare: (_id, share) => keepShare(share),
      stopSharing: async () => false,
      error: null,
    };
    render(createElement(SongsDialog, { initialTab: "mine", mine, onClose: () => {} }));
    fireEvent.click(screen.getByRole("button", { name: /^Practice/ }));
    expect(screen.queryByText(notice)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(screen.getByText(notice)).toBeTruthy();
  });
});
