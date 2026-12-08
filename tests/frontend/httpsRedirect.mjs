// Public hosted transport check only: no uploads, deletion or database writes.
import assert from "node:assert/strict";

const base = new URL(process.env.MAKE_SHIFT_URL || "https://make-shift-chi.vercel.app");
assert.equal(base.protocol, "https:", "Use the HTTPS deployment origin");
const results = [];
for (const resource of ["/", "/api/recordings?sort=newest"]) {
  const expected = new URL(resource, base.origin);
  const http = new URL(expected);
  http.protocol = "http:";
  const redirect = await fetch(http, {
    method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  assert.ok([301, 302, 307, 308].includes(redirect.status), `${http} must redirect`);
  const location = redirect.headers.get("location");
  assert.ok(location, "Redirect must have a Location header");
  assert.equal(new URL(location, http).href, expected.href, "Preserve host, path and query over HTTPS");
  // Fetch validates the destination's certificate. API availability is separate:
  // a 502 still uses HTTPS, so do not turn a database failure into a TLS failure.
  const https = await fetch(expected, {
    method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  results.push({ url: http.href, redirectStatus: redirect.status, location, httpsStatus: https.status });
}
console.log(JSON.stringify({ result: "PASS", check: "HTTP-to-HTTPS redirects", results }, null, 2));
