import assert from "node:assert/strict";

assert.ok(process.env.MAKE_SHIFT_URL, "Specify the deployment");
const base = new URL(process.env.MAKE_SHIFT_URL);
assert.equal(base.protocol, "https:");

const ids = (process.env.RECORDING_IDS || "")
  .split(",")
  .map(id => id.trim())
  .filter(Boolean);

assert.equal(new Set(ids).size, 7, "Provide seven distinct recording IDs");
assert.equal(ids.length, 7);

async function list(sort, cursor) {
  const query = new URLSearchParams({ ids: ids.join(","), sort });
  if (cursor) query.set("cursor", cursor);
  const response = await fetch(new URL(`/api/recordings?${query}`, base), {
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  assert.equal(response.status, 200);
  return response.json();
}

for (const sort of ["newest", "oldest", "longest", "most-replays"]) {
  const first = await list(sort);
  assert.equal(first.recordings.length, 6, `${sort}: first page`);
  assert.ok(first.nextCursor, `${sort}: missing next cursor`);

  const second = await list(sort, first.nextCursor);
  assert.equal(second.recordings.length, 1, `${sort}: second page`);
  assert.equal(second.nextCursor, null, `${sort}: unexpected third page`);

  const returned = [...first.recordings, ...second.recordings]
    .map(recording => recording.id);
  assert.equal(new Set(returned).size, 7, `${sort}: duplicate IDs`);
  assert.deepEqual(returned.toSorted(), ids.toSorted(),
    `${sort}: missing or unexpected recordings`);

  const recordings = [...first.recordings, ...second.recordings];
  if (sort !== "most-replays") {
    const value = recording => sort === "longest"
      ? recording.durationMs : Date.parse(recording.createdAt);
    for (let i = 1; i < recordings.length; i++) {
      const previous = value(recordings[i - 1]);
      const current = value(recordings[i]);
      assert.ok(Number.isFinite(previous) && Number.isFinite(current));
      assert.ok(sort === "oldest" ? previous <= current : previous >= current,
        `${sort}: recordings are out of order`);
    }
  }
  if (sort === "most-replays") {
    const eligible = recording => recording.durationMs >= 10000;
    const rank = recording => eligible(recording) ? recording.replayCount : 0;
    for (let i = 1; i < recordings.length; i++) {
      const previous = recordings[i - 1];
      const current = recordings[i];
      assert.ok(eligible(previous) || !eligible(current),
        "Short recording appeared before an eligible recording");
      if (eligible(previous) && eligible(current)) {
        assert.ok(rank(previous) >= rank(current),
          "Replay counts are not in descending order");
      }
    }
  }
  console.log(`PASS: ${sort} pagination`);
}
