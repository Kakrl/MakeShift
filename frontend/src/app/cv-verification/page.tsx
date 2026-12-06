"use client";

import { useEffect, useRef, useState } from "react";
import { runLatency, runSheetDiscovery } from "../../../../tests/frontend/cvVerificationHarness";

/** Local fixture entry point for the verification runner. */
export default function CvVerificationPage() {
  const [suite, setSuite] = useState("sheet-discovery");
  const [status, setStatus] = useState("Choose fixtures and labels.");
  const [report, setReport] = useState("");
  const [busy, setBusy] = useState(false);
  const [labels, setLabels] = useState<unknown>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  async function run() {
    if (busy) return;
    const files = [...((document.querySelector("#fixtures") as HTMLInputElement).files ?? [])];
    if (!labels) { setStatus("Failed: Choose valid labels"); return; }
    if (suite === "latency" && files.length !== 1) { setStatus("Failed: Choose one video"); return; }
    const controller = new AbortController(); abortRef.current = controller;
    setBusy(true); setReport(""); setStatus("Running…");
    try {
      const output = suite === "sheet-discovery"
        ? await runSheetDiscovery(files, labels, controller.signal)
        : await runLatency(document.querySelector("video")!, files[0], labels, controller.signal, setStatus);
      if (!controller.signal.aborted) { setReport(JSON.stringify(output, null, 2)); setStatus("Complete"); }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally { if (abortRef.current === controller) { abortRef.current = null; setBusy(false); } }
  }
  return <main style={{ padding: 24 }}>
    <h1>CV verification</h1>
    <p>Local sheet discovery and normal-speed video latency measurements.</p>
    <label>Suite <select value={suite} disabled={busy} onChange={e => setSuite(e.target.value)}>
      <option value="sheet-discovery">Sheet discovery</option><option value="latency">Latency</option>
    </select></label>
    <label>Fixtures <input id="fixtures" type="file" multiple disabled={busy} /></label>
    <label>Labels <input id="labels" type="file" accept=".json" disabled={busy} onChange={async e => {
      const file = e.target.files?.[0]; setLabels(null);
      try { if (file) { setLabels(JSON.parse(await file.text())); setStatus("Labels loaded"); } }
      catch { setStatus("Failed: Invalid JSON labels"); }
    }} /></label>
    <button disabled={busy} onClick={() => void run()}>Run verification</button>
    <button disabled={!busy} onClick={() => { abortRef.current?.abort(); setStatus("Cancelled"); }}>Cancel</button>
    <p role="status">{status}</p><video muted playsInline style={{ maxWidth: 640 }} /><pre>{report}</pre>
  </main>;
}
