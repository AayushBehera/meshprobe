import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { Card, EmptyState, EvidenceList, SeverityTag, StatusPill } from "../components/ui.js";

export default function SecurityPage() {
  const { current } = useScans();
  const findings = current?.security ?? [];

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">Security & privacy observations</span>
        <h1>Security center</h1>
        <p>Only synthetic canary credentials are used. Every finding states what was observed and what was not tested.</p>
      </div>

      <div className="notice scope-notice">
        <strong>Scope.</strong> MeshProbe is not an exhaustive security scanner or penetration-testing tool. These findings are bounded observations from the executed checks. A PASS does not prove absence of all vulnerabilities.
      </div>

      {!current ? (
        <Card><EmptyState title="No scan selected" message="Run a scan to see security observations."><Link to="/scanner" className="button primary">Open scanner</Link></EmptyState></Card>
      ) : (
        <>
          <div className="stat-grid compact">
            <div className="stat-card"><span>Findings</span><strong>{findings.length}</strong></div>
            <div className="stat-card"><span>Failed</span><strong>{findings.filter((f) => f.status === "FAIL").length}</strong></div>
            <div className="stat-card"><span>Critical / high</span><strong>{findings.filter((f) => f.severity === "critical" || f.severity === "high").length}</strong></div>
            <div className="stat-card"><span>Redactions applied</span><strong>{current.redactions}</strong></div>
          </div>

          <div className="finding-list">
            {findings.map((finding) => (
              <Card key={finding.finding_id} title={`${finding.finding_id} · ${finding.test_name}`} action={<div className="row-gap"><StatusPill status={finding.status} /><SeverityTag severity={finding.severity} /></div>}>
                <dl className="detail-grid">
                  <div><dt>Observed</dt><dd>{finding.actual_observation}</dd></div>
                  <div><dt>Impact</dt><dd>{finding.impact}</dd></div>
                  <div><dt>Remediation</dt><dd>{finding.remediation}</dd></div>
                  <div><dt>Limitations</dt><dd className="muted">{finding.limitations}</dd></div>
                </dl>
                <EvidenceList evidence={finding.evidence} />
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
