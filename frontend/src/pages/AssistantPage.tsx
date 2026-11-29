import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { api } from "../services/api.js";
import { Card, EmptyState, EvidenceList, StatusPill } from "../components/ui.js";
import type { AssistantExplanation } from "../types/scan.js";

interface RuntimeBoot {
  boot: (selector: string, opts: Record<string, unknown>) => Promise<{ engine: unknown; trace: unknown }>;
}

export default function AssistantPage() {
  const { scans, current, select } = useScans();
  const [scanId, setScanId] = useState("");
  const [checkId, setCheckId] = useState("");
  const [explanation, setExplanation] = useState<AssistantExplanation | null>(null);
  const [error, setError] = useState("");
  const [bootStatus, setBootStatus] = useState("Loading MeshProbe's official browser runtime…");

  useEffect(() => { if (current && !scanId) setScanId(current.id); }, [current, scanId]);

  useEffect(() => {
    let mounted = true;
    const start = async () => {
      try {
        const runtimePath = "/runtime/index.js";
        const runtime = await import(/* @vite-ignore */ runtimePath) as RuntimeBoot;
        const booted = await runtime.boot("#agent-app", {
          originUrl: window.location.origin,
          sandboxWorkerUrl: "/runtime/sandbox-worker.js",
        });
        if (mounted) setBootStatus(booted.engine ? "Runtime ready. Configure BYOK in the settings panel for generative answers; the deterministic explainer works without a key." : "Runtime loaded but did not return an engine.");
      } catch (e) {
        if (mounted) setBootStatus(`Runtime unavailable: ${e instanceof Error ? e.message : String(e)}. The key-free explainer below still works.`);
      }
    };
    void start();
    return () => { mounted = false; };
  }, []);

  const explain = async () => {
    setError(""); setExplanation(null);
    if (!scanId || !checkId) { setError("Choose a scan and a check."); return; }
    try { setExplanation(await api.explain(scanId, checkId)); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const selectedScan = scans.find((s) => s.id === scanId);
  const checks = current?.id === scanId ? current.checks : [];

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">MeshProbe's own agent network</span>
        <h1>Agentic assistant</h1>
        <p>The deterministic engine owns every verdict. The assistant explains recorded findings; it cannot invent evidence or bypass consent.</p>
      </div>

      <div className="two-column">
        <Card title="Grounded explainer (no API key)" subtitle="Deterministic, from actual scan records.">
          <div className="form-stack">
            <label htmlFor="assistant-scan">Scan</label>
            <select id="assistant-scan" value={scanId} onChange={async (e) => { setScanId(e.target.value); await select(e.target.value); setCheckId(""); }}>
              <option value="">Select a scan…</option>
              {scans.map((scan) => <option key={scan.id} value={scan.id}>{scan.id} · {new URL(scan.targetUrl).host}</option>)}
            </select>
            <label htmlFor="assistant-check">Check</label>
            <select id="assistant-check" value={checkId} onChange={(e) => setCheckId(e.target.value)}>
              <option value="">Select a check…</option>
              {checks.map((check) => <option key={check.check_id} value={check.check_id}>{check.check_id} · {check.check_name} ({check.status})</option>)}
            </select>
            <button className="button primary" onClick={() => void explain()}>Explain finding</button>
            {error && <p className="notice error">{error}</p>}
            {selectedScan && !checks.length && <p className="muted small">Loading checks for this scan… choose again in a moment.</p>}
            {explanation && (
              <div className="explanation">
                <div className="row-gap"><StatusPill status="PASS" /><span className="muted small">grounded: {String(explanation.grounded)}</span></div>
                <p>{explanation.explanation}</p>
                <p><strong>Fix:</strong> {explanation.remedy}</p>
                <p className="muted small">{explanation.disclosure}</p>
                {explanation.relatedFailures.length > 0 && (
                  <ul className="compact-list">{explanation.relatedFailures.map((r) => <li key={r.check_id}><code>{r.check_id}</code> — {r.check_name}</li>)}</ul>
                )}
                <EvidenceList evidence={explanation.evidence} />
              </div>
            )}
          </div>
        </Card>

        <Card title="MeshProbe Coordinator network" subtitle="Official Cognizant browser runtime · BYOK stays in your browser.">
          <p className="muted small">{bootStatus}</p>
          <div id="agent-app" className="agent-app">
            <div data-ns-slot="header" />
            <div className="assistant-panels">
              <div data-ns-slot="chat" />
              <div data-ns-slot="agents" />
            </div>
            <div data-ns-slot="settings" />
          </div>
          <p className="muted small">MeshProbe's published <a href="/agent-manifest.json" target="_blank" rel="noreferrer">manifest</a>, <a href="/meshprobe.network.json" target="_blank" rel="noreferrer">network</a> and <a href="/links.json" target="_blank" rel="noreferrer">links</a> are public. Site actions call this origin's real API.</p>
        </Card>
      </div>

      {scans.length === 0 && <Card><EmptyState title="No scans recorded yet" message="The assistant can only explain real findings. Run a scan first."><Link to="/scanner" className="button primary">Open scanner</Link></EmptyState></Card>}
    </div>
  );
}
