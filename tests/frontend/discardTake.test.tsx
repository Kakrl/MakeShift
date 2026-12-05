// @vitest-environment jsdom
import { createRef, StrictMode, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import RecordingsLibrary, { type RecordingsLibraryHandle } from "../../frontend/src/app/midi/RecordingsLibraryPanel";
import type { Recording } from "../../frontend/src/app/midi/midiUtils";

vi.mock("../../frontend/src/app/share/SharedPlayer", () => ({ default: ({ actions }: { actions?: ReactNode }) => actions ?? null }));

const key = "makeshift:recordings:v1";
const take = (id: string): Recording => ({
  id,
  name: "Untitled recording",
  bpm: 120,
  meter: { numerator: 4, denominator: 4 },
  createdAt: "2026-10-26T12:00:00Z",
  notes: [{ pitch: "C4", velocity: 75, startMs: 0, durationMs: 100 }],
});
const storedIds = () => (JSON.parse(window.localStorage.getItem(key) ?? "[]") as Recording[]).map(({ id }) => id);

beforeEach(() => {
  const data = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), clear: () => data.clear() },
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const confirmDelete = () => screen.getByRole("alertdialog", { name: "Delete this recording?" });
const answer = async (label: "Delete recording" | "Cancel") => {
  await act(async () => { fireEvent.click(within(confirmDelete()).getByRole("button", { name: label })); });
};

it("Delete removes a just-finished take from the library and storage", async () => {
  const confirm = vi.spyOn(window, "confirm");
  const ref = createRef<RecordingsLibraryHandle>();
  render(<StrictMode><RecordingsLibrary ref={ref} onStatusChange={() => {}} /></StrictMode>);
  act(() => { ref.current!.completeTake(take("keep")); });
  act(() => { ref.current!.completeTake(take("discard")); ref.current!.reviewTake("discard"); });
  expect(storedIds()).toEqual(["discard", "keep"]);

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(confirmDelete().getAttribute("aria-modal")).toBe("true");
  expect(confirmDelete().getAttribute("aria-describedby")).toBeTruthy();
  expect(document.activeElement).toBe(within(confirmDelete()).getByRole("button", { name: "Cancel" }));
  await answer("Delete recording");

  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(storedIds()).toEqual(["keep"]);
  expect(screen.getByRole("button", { name: "My recordings (1)" })).toBeTruthy();
});

it("cancelling the deletion confirmation keeps the take", async () => {
  const ref = createRef<RecordingsLibraryHandle>();
  render(<RecordingsLibrary ref={ref} onStatusChange={() => {}} />);
  act(() => { ref.current!.completeTake(take("keep")); ref.current!.reviewTake("keep"); });

  const discard = screen.getByRole("button", { name: "Delete" });
  discard.focus();
  fireEvent.click(discard);
  await answer("Cancel");

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(document.activeElement).toBe(discard);
  expect(storedIds()).toEqual(["keep"]);
});

it("Escape closes only the confirmation, not the dialog under it", async () => {
  const ref = createRef<RecordingsLibraryHandle>();
  render(<RecordingsLibrary ref={ref} onStatusChange={() => {}} />);
  act(() => { ref.current!.completeTake(take("keep")); ref.current!.reviewTake("keep"); });

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  const cancel = within(confirmDelete()).getByRole("button", { name: "Cancel" });
  fireEvent.keyDown(cancel, { key: "Tab" });
  expect(document.activeElement).toBe(within(confirmDelete()).getByRole("button", { name: "Delete recording" }));
  fireEvent.keyDown(document.activeElement!, { key: "Tab" });
  expect(document.activeElement).toBe(cancel);
  await act(async () => { fireEvent.keyDown(cancel, { key: "Escape" }); });

  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByRole("dialog", { name: "Keep this recording?" })).toBeTruthy();
  expect(storedIds()).toEqual(["keep"]);
});

it("deleting from My recordings asks first and keeps the take on cancel", async () => {
  const ref = createRef<RecordingsLibraryHandle>();
  render(<RecordingsLibrary ref={ref} onStatusChange={() => {}} />);
  act(() => { ref.current!.completeTake(take("keep")); });
  fireEvent.click(screen.getByRole("button", { name: "My recordings (1)" }));
  const songs = screen.getByRole("dialog", { name: "Songs" });
  fireEvent.click(within(songs).getByRole("button", { name: /^Untitled recording/ }));

  fireEvent.click(within(songs).getByRole("button", { name: "Delete" }));
  await answer("Cancel");
  expect(storedIds()).toEqual(["keep"]);
  expect(screen.getByRole("dialog", { name: "Songs" })).toBeTruthy();

  fireEvent.click(within(songs).getByRole("button", { name: "Delete" }));
  await answer("Delete recording");
  expect(storedIds()).toEqual([]);
  expect(within(screen.getByRole("dialog", { name: "Songs" })).getByText("No recordings yet. Hit Record to make one!")).toBeTruthy();
});

it("a discarded take does not come back after a remount", async () => {
  const ref = createRef<RecordingsLibraryHandle>();
  const { unmount } = render(<RecordingsLibrary ref={ref} onStatusChange={() => {}} />);
  act(() => { ref.current!.completeTake(take("keep")); ref.current!.completeTake(take("discard")); ref.current!.reviewTake("discard"); });
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await answer("Delete recording");
  unmount();

  render(<RecordingsLibrary ref={createRef<RecordingsLibraryHandle>()} onStatusChange={() => {}} />);

  expect(screen.getByRole("button", { name: "My recordings (1)" })).toBeTruthy();
});
