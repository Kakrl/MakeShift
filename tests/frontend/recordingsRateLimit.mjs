import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

assert.ok(process.env.MAKE_SHIFT_URL, "Specify the deployment");
const base = new URL(process.env.MAKE_SHIFT_URL);
assert.equal(base.protocol, "https:");

async function request(path, method, body) {
  return fetch(new URL(path, base.origin), {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
}

function uploadFixture() {
  return request("/api/recordings", "POST", {
    title: `Rate verification ${randomUUID()}`,
    authorName: "Fixture",
    deviceId: `verification-${randomUUID()}`,
    bpm: 120,
    notes: [{ pitch: "C4", velocity: 80, startMs: 0, durationMs: 500 }],
  });
}

async function deleteFixture(recording) {
  const response = await request(
    `/api/recordings/${encodeURIComponent(recording.id)}`,
    "DELETE", { deleteToken: recording.deleteToken },
  );
  assert.equal(response.status, 200, `Fixture cleanup failed: ${recording.id}`);
}

const created = [];
const failures = [];
try {
  for (let i = 0; i < 5; i++) {
    const response = await uploadFixture();
    assert.equal(response.status, 201,
      "Expected an available upload slot; prior uploads may affect this run");
    const recording = await response.json();
    assert.ok(typeof recording.id === "string" && typeof recording.deleteToken === "string",
      "Upload did not return fixture cleanup credentials");
    created.push(recording);
  }

  const blocked = await uploadFixture();
  const result = await blocked.json();
  // Clean up an unexpected successful sixth upload too.
  if (blocked.status === 201 && typeof result.id === "string" &&
      typeof result.deleteToken === "string") created.push(result);
  assert.equal(blocked.status, 429);
  const retryAfter = blocked.headers.get("Retry-After");
  assert.match(retryAfter ?? "", /^[1-9]\d*$/);
  assert.ok(Number(retryAfter) <= 600);
} catch (error) {
  failures.push(error);
} finally {
  const cleanup = await Promise.allSettled(created.map(deleteFixture));
  for (const result of cleanup) {
    if (result.status === "rejected") failures.push(result.reason);
  }
}

if (failures.length) throw new AggregateError(failures, "Rate-limit verification or cleanup failed");
console.log(`PASS: five uploads accepted, sixth rate-limited, fixtures deleted on ${base.origin}`);
