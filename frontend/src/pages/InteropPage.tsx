import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { Card, EmptyState, EvidenceList, StatusPill } from "../components/ui.js";

export default function InteropPage() {
  const { current } = useScans();
  const interop = current?.interop;

  if (!interop) {
    return <div className="page-stack"><div className="page-title"><span className="eyebrow">Real browser tests</span><h1>Interoperability workbench</h1></div>
      <Card><EmptyState title="No browser test record" message="Run an authorized active or full scan to execute real Chromium cross-origin cases.">
        <Link to="/scanner" className="button primary">Open scanner</Link></EmptyState></Card></div>;
  }

  const granted = interop.consentEvents.filter((e) => e.event === "granted").length;
  const denied = interop.consentEvents.filter((e) => e.event === "denied").length;

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">Real browser tests</span>
        <h1>Interoperability workbench</h1>
        <p>{interop.browser} · independent origins · browser-enforced CORS · consent recorded before contact.</p>
      </div>

      <div className="meta-grid">
        <div className="meta-card"><span>Caller origin</span><strong className="mono">{interop.callerOrigin}</strong></div>
        <div className="meta-card"><span>Peer origins observed</span><strong className="mono">{interop.peerOrigins.length}</strong></div>
        <div className="meta-card"><span>Consent grants / denials</span><strong>{granted} / {denied}</strong></div>
        <div className="meta-card"><span>Cases</span><strong>{interop.cases.length}</strong></div>
      </div>

      <Card title="Origin relationships" subtitle="Each hop is evaluated by the browser, not by a local stub.">
        <div className="origin-map">
          <div className="origin-node caller"><span>Caller</span><code>{interop.callerOrigin}</code></div>
          <div className="origin-arrow" aria-hidden="true">→ consent → CORS →</div>
          <div className="origin-nodes">
            {interop.peerOrigins.map((origin) => <div className="origin-node peer" key={origin}><span>Peer</span><code className="break">{origin}</code></div>)}
          </div>
        </div>
      </Card>

      <Card title="Consent events" subtitle="Recorded in the order they occurred in the browser.">
        <ol className="timeline">
          {interop.consentEvents.map((event, i) => (
            <li key={i} className={`timeline-${event.event}`}>
              <span className="timeline-dot" />
              <div><strong>{event.event}</strong> · <code>{event.origin || "(no origin)"}</code><p className="muted small">{event.purpose}</p></div>
            </li>
          ))}
          {interop.consentEvents.length === 0 && <li className="muted">No consent events recorded.</li>}
        </ol>
      </Card>

      <Card title="Browser case matrix" subtitle={`Executed ${new Date(interop.executedAt).toLocaleString()}.`}>
        <div className="case-grid">
          {interop.cases.map((testCase) => (
            <details className="case-card" key={testCase.case_id}>
              <summary>
                <code>{testCase.case_id}</code>
                <span>{testCase.name}</span>
                <StatusPill status={testCase.status} />
              </summary>
              <div className="case-body">
                <p><strong>Expected:</strong> {testCase.expected_behavior}</p>
                <p><strong>Observed:</strong> {testCase.actual_observation}</p>
                {testCase.originPair && <p className="small muted">Caller {testCase.originPair.caller} · Peer {testCase.originPair.peer}</p>}
                <h4>Request outcomes</h4>
                <ul className="compact-list">
                  {testCase.requestOutcomes.map((request, i) => (
                    <li key={i}><code className="break">{request.url}</code> — {request.failed ? <span className="fail-text">failed: {request.error}</span> : `HTTP ${request.status ?? "pending"}`}</li>
                  ))}
                  {testCase.requestOutcomes.length === 0 && <li className="muted">No cross-origin request (expected for a denied consent or a skipped case).</li>}
                </ul>
                {testCase.consoleEvents.length > 0 && (
                  <details><summary>Console events</summary><pre className="json-block">{testCase.consoleEvents.map((c) => `[${c.type}] ${c.text}`).join("\n")}</pre></details>
                )}
                {testCase.limitation && <p className="notice warning">{testCase.limitation}</p>}
                <EvidenceList evidence={testCase.evidence} />
              </div>
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}
