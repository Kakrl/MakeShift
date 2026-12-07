import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

assert.ok(process.env.MAKE_SHIFT_URL, "Specify the deployment to test");
const base = new URL(process.env.MAKE_SHIFT_URL);
assert.equal(base.protocol, "https:");

async function request(path, method = "GET", body, expectedStatus = 200) {
  const response = await fetch(new URL(path, base.origin), {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, expectedStatus, `${method} ${path}`);
  return response.json();
}

const fixture = {
  title: `Verification ${randomUUID()}`,
  authorName: "Fixture",
  deviceId: `verification-${randomUUID()}`,
  bpm: 120,
  meter: { numerator: 7, denominator: 8 },
  notes: [
    { pitch: "C4", velocity: 80, startMs: 0, durationMs: 10000 },
    { pitch: "C#5", velocity: 70, startMs: 0, durationMs: 5000 },
  ],
};

let created;
try {
  const health = await request("/api/health");
  assert.equal(health.database.status, "ok");

  created = await request("/api/recordings", "POST", fixture, 201);
  assert.ok(typeof created.id === "string");
  assert.ok(typeof created.deleteToken === "string");
  const path = `/api/recordings/${encodeURIComponent(created.id)}`;

  const saved = await request(path);
  assert.equal(saved.title, fixture.title);
  assert.equal(saved.authorName, fixture.authorName);
  assert.equal(saved.bpm, fixture.bpm);
  assert.equal(saved.durationMs, 10000);
  assert.equal(saved.noteCount, 2);
  assert.equal(saved.octaves, 2);
  assert.deepEqual(saved.meter, fixture.meter);
  assert.deepEqual(saved.notes, fixture.notes);
  assert.equal(saved.replayCount, 0);

  // Restrict every query to this test's recording, except an empty ID list.
  const list = filters => {
    const query = new URLSearchParams({ ids: created.id, ...filters });
    return request(`/api/recordings?${query}`);
  };
  const ids = page => page.recordings.map(recording => recording.id);
  const matching = await list({ q: fixture.title.toUpperCase() });
  assert.deepEqual(ids(matching), [created.id]);
  assert.deepEqual(ids(await list({ maxOctaves: "1" })), []);
  assert.deepEqual(ids(await list({ maxOctaves: "2" })), [created.id]);
  assert.deepEqual(ids(await list({ q: "%" })), []);
  assert.deepEqual(ids(await list({ q: "_" })), []);
  assert.deepEqual(ids(await list({ ids: "" })), []);

  const insufficient = await request(`${path}/replays`, "POST", { listenedMs: 4999 });
  assert.equal(insufficient.counted, false);
  assert.equal((await request(path)).replayCount, 0);

  const qualifying = await request(`${path}/replays`, "POST", { listenedMs: 5000 });
  assert.equal(qualifying.counted, true);
  const replayed = await request(path);
  assert.equal(replayed.replayCount, 1);
  assert.deepEqual(replayed.notes, fixture.notes);
} finally {
  // Only delete the fixture created by this run; never delete other takes.
  if (created?.id && created?.deleteToken) {
    await request(`/api/recordings/${encodeURIComponent(created.id)}`, "DELETE", {
      deleteToken: created.deleteToken,
    });
  }
}

await request(`/api/recordings/${encodeURIComponent(created.id)}`, "GET", undefined, 404);
console.log(`PASS: hosted recording round trip on ${base.origin}`);
