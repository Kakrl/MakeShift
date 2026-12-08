/** npm run test:cv-verification -- [--suite sheet-discovery|accuracy|latency]
 * Builds/serves automatically unless MAKE_SHIFT_URL points to an existing server.
 * No footage is a pending result, never a successful product verification. */
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, readdir, readFile, writeFile, access } from "node:fs/promises";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const frontend = path.join(root, "frontend");
const require = createRequire(path.join(frontend, "package.json"));
const { chromium } = require("playwright");
const fixtureRoot = path.resolve(process.env.CV_VERIFICATION_DIR ?? path.join(root, "tests/frontend/fixtures/cv-verification"));
const resultDir = path.resolve(process.env.CV_RESULT_DIR ?? path.join(frontend, "test-results/cv-verification"));
const suites = ["sheet-discovery", "accuracy", "latency"];
let selected = suites, requireFixtures = false;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--suite") {
    const suite = process.argv[++i]; assert(suites.includes(suite), "Unknown suite"); selected = [suite];
  } else if (process.argv[i] === "--require-fixtures") requireFixtures = true;
  else throw new Error(`Unknown argument ${process.argv[i]}`);
}
const jobs = [], pending = [];
for (const suite of selected) {
  if (suite === "sheet-discovery") {
    const labels = path.join(fixtureRoot, suite, "cases.json");
    const cases = JSON.parse(await readFile(labels, "utf8"));
    assert(Array.isArray(cases), "cases.json must contain an array");
    for (const entry of cases) assert(typeof entry.image === "string" && path.basename(entry.image) === entry.image, "image must be a filename");
    if (cases.length) jobs.push({ suite, name: "sheets", labels,
      files: cases.map(c => path.join(fixtureRoot, suite, "images", c.image)) });
    else pending.push(suite);
  } else {
    let source = suite;
    let names = (await readdir(path.join(fixtureRoot, source, "labels"))).filter(n => n.endsWith(".json") && !n.endsWith(".example.json"));
    // Latency automatically reuses accuracy fixtures until separate takes exist.
    if (suite === "latency" && names.length === 0) {
      source = "accuracy";
      names = (await readdir(path.join(fixtureRoot, source, "labels"))).filter(n => n.endsWith(".json") && !n.endsWith(".example.json"));
    }
    if (!names.length) pending.push(suite);
    for (const name of names.sort()) {
      const labels = path.join(fixtureRoot, source, "labels", name);
      const value = JSON.parse(await readFile(labels, "utf8"));
      assert(typeof value.video === "string" && path.basename(value.video) === value.video, "video must be a filename");
      jobs.push({ suite, name: path.basename(name, ".json"), labels,
        files: [path.join(fixtureRoot, source, "videos", value.video)] });
    }
  }
}
for (const job of jobs) for (const file of [job.labels, ...job.files]) await access(file);
await mkdir(resultDir, { recursive: true });
const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const dirty = !!execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim();
const reports = [];
let server, browser, base = process.env.MAKE_SHIFT_URL?.replace(/\/+$/, "");
function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: frontend, stdio: "inherit", ...options });
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}
try {
  if (jobs.length) {
    if (!base) {
      assert(process.env.npm_execpath, "Run through npm");
      await run(process.execPath, [process.env.npm_execpath, "run", "build"]);
      const port = await new Promise((resolve, reject) => {
        const socket = createServer(); socket.on("error", reject);
        socket.listen(0, "127.0.0.1", () => { const { port } = socket.address(); socket.close(() => resolve(port)); });
      });
      base = `http://127.0.0.1:${port}`;
      server = spawn(process.execPath, [path.join(frontend, "node_modules/next/dist/bin/next"), "start", "-p", String(port)],
        { cwd: frontend, stdio: "inherit" });
      let serverError;
      server.on("error", error => { serverError = error; });
      const deadline = Date.now() + 60_000;
      let ready = false;
      while (Date.now() < deadline) {
        if (serverError) throw serverError;
        if (server.exitCode !== null) throw new Error("Production server stopped");
        try { ready = (await fetch(`${base}/cv-verification`, { signal: AbortSignal.timeout(2000) })).ok; } catch {}
        if (ready) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      assert(ready, "Production server did not become ready");
    }
    browser = await chromium.launch({ headless: true, channel: process.env.CV_BROWSER_CHANNEL ||
      (process.platform === "darwin" && process.arch === "arm64" ? "chrome" : undefined) });
    for (const job of jobs) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      try {
        const accuracy = job.suite === "accuracy";
        await page.goto(`${base}/${accuracy ? "cv-video-replay" : "cv-verification"}`);
        if (accuracy) {
          await page.locator("#clip").setInputFiles(job.files[0]);
          await page.locator("#sidecar").setInputFiles(job.labels);
          await page.getByRole("button", { name: "Run replay", exact: true }).click();
        } else {
          await page.getByLabel("Suite").selectOption(job.suite);
          await page.locator("#fixtures").setInputFiles(job.files);
          await page.locator("#labels").setInputFiles(job.labels);
          await page.getByRole("status").filter({ hasText: "Labels loaded" }).waitFor();
          await page.getByRole("button", { name: "Run verification", exact: true }).click();
        }
        await page.waitForFunction(() => /^(Complete|Replay complete|Failed:|Replay failed:)/.test(document.querySelector('[role="status"]').textContent),
          null, { timeout: 15 * 60 * 1000 });
        const status = await page.getByRole("status").innerText();
        assert(!/failed/i.test(status), status); assert.deepEqual(errors, [], "Browser errors");
        const output = JSON.parse(await page.locator("pre").innerText());
        const report = { ...output, suite: job.suite, metadata: { revision, dirty,
          browser: browser.version(), hardware: `${os.platform()} ${os.release()} ${os.arch()} ${os.cpus()[0]?.model ?? "unknown"}`,
          executedAt: new Date().toISOString(), fixtureLabels: path.relative(root, job.labels),
          runtime: "Production worker, local recorded input" } };
        reports.push(report);
        await writeFile(path.join(resultDir, `${job.suite}-${job.name}.json`), JSON.stringify(report, null, 2));
        process.stdout.write(`${job.suite}/${job.name}: ${job.suite === "latency" ? "measured" : (report.accuracy?.passed ?? report.accuracy?.negativeOnlyPassed ?? report.passed) ? "PASS" : "FAIL"}\n`);
      } finally { await page.close(); }
    }
  }
  const accuracy = reports.filter(r => r.suite === "accuracy");
  const expectedTransitions = accuracy.reduce((n, r) => n + r.accuracy.expectedTransitions, 0);
  const errors = accuracy.reduce((n, r) => n + r.accuracy.falsePositive + r.accuracy.falseNegative, 0);
  const summary = { revision, dirty, pendingFixtures: pending, reports: reports.length,
    combinedAccuracy: { expectedTransitions, errors, rate: expectedTransitions ? errors / expectedTransitions : null,
      passed: expectedTransitions ? errors / expectedTransitions < 0.03 : null },
    status: pending.length ? "pending-fixtures" : "complete" };
  await writeFile(path.join(resultDir, "summary.json"), JSON.stringify(summary, null, 2));
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\nReports: ${resultDir}\n`);
  const failed = reports.some(r => r.suite === "sheet-discovery" ? !r.passed : r.suite === "accuracy"
    ? !(r.accuracy.passed || r.accuracy.negativeOnlyPassed)
    : !r.frameToAudioWorklet.complete);
  if (failed || (requireFixtures && pending.length)) process.exitCode = 1;
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill("SIGTERM");
    const force = setTimeout(() => server.kill("SIGKILL"), 5000);
    await stopped; clearTimeout(force);
  }
}
