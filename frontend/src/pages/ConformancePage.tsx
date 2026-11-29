import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { Card, EmptyState, EvidenceList, SeverityTag, StatusPill, SummaryStrip } from "../components/ui.js";
import type { CheckStatus } from "../types/scan.js";

const STATUSES: Array<CheckStatus | "ALL"> = ["ALL", "FAIL", "WARNING", "PASS", "SKIPPED", "INCONCLUSIVE"];

export default function ConformancePage() {
  const { current } = useScans();
  const [status, setStatus] = useState<CheckStatus | "ALL">("ALL");
  const [category, setCategory] = useState("ALL");
  const [open, setOpen] = useState<string | null>(null);

  const categories = useMemo(() => ["ALL", ...Array.from(new Set((current?.checks ?? []).map((c) => c.category)))], [current]);
  const checks = useMemo(() => (current?.checks ?? []).filter((c) =>
    (status === "ALL" || c.status === status) && (category === "ALL" || c.category === category)
  ), [current, status, category]);

  if (!current) {
    return <div className="page-stack"><div className="page-title"><span className="eyebrow">Deterministic engine</span><h1>Conformance</h1></div>
      <Card><EmptyState title="No scan selected" message="Run a scan to see versioned checks with evidence.">
        <Link to="/scanner" className="button primary">Open scanner</Link></EmptyState></Card></div>;
  }

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">Deterministic engine</span>
        <h1>Conformance dashboard</h1>
        <p>MeshProbe Profile Compatibility Result — checks mapped to MVP Profile 0.3. No verdict is inferred by an assistant.</p>
      </div>
      <SummaryStrip summary={current.summary} />
      <Card title={`Checks (${checks.length})`} subtitle="Pass rate covers executed checks only; skipped and inconclusive are shown separately.">
        <div className="filter-row">
          <label>Status
            <select value={status} onChange={(e) => setStatus(e.target.value as CheckStatus | "ALL")}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <span className="muted small">{current.checks.length} total checks in this scan</span>
        </div>
        <div className="check-list">
          {checks.map((check) => (
            <article className={`check-row check-${check.status.toLowerCase()}`} key={check.check_id}>
              <button className="check-summary" onClick={() => setOpen(open === check.check_id ? null : check.check_id)} aria-expanded={open === check.check_id}>
                <span className="check-icon" aria-hidden="true">{check.status === "PASS" ? "✓" : check.status === "FAIL" ? "✕" : "•"}</span>
                <code className="check-id">{check.check_id}</code>
                <span className="check-name">{check.check_name}</span>
                <StatusPill status={check.status} />
                <SeverityTag severity={check.severity} />
                <span className="chevron">{open === check.check_id ? "▾" : "▸"}</span>
              </button>
              {open === check.check_id && (
                <div className="check-detail">
                  <dl className="detail-grid">
                    <div><dt>Specification</dt><dd>{check.spec_section} · {check.spec_profile}</dd></div>
                    <div><dt>Expected</dt><dd>{check.expected_behavior}</dd></div>
                    <div><dt>Observed</dt><dd>{check.actual_observation}</dd></div>
                    {check.remediation && <div><dt>Remediation</dt><dd>{check.remediation}</dd></div>}
                    {check.limitation && <div><dt>Limitation</dt><dd className="muted">{check.limitation}</dd></div>}
                  </dl>
                  <EvidenceList evidence={check.evidence} />
                </div>
              )}
            </article>
          ))}
          {checks.length === 0 && <EmptyState title="No checks match" message="Adjust the filters or run a new scan." />}
        </div>
      </Card>
    </div>
  );
}
