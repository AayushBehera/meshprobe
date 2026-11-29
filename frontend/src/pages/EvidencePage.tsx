import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { api } from "../services/api.js";
import { Card, EmptyState, EvidenceList } from "../components/ui.js";

export default function EvidencePage() {
  const { current } = useScans();
  if (!current) {
    return <div className="page-stack"><div className="page-title"><span className="eyebrow">Traceability</span><h1>Evidence explorer</h1></div>
      <Card><EmptyState title="No scan selected" message="Evidence appears after a scan has executed."><Link to="/scanner" className="button primary">Open scanner</Link></EmptyState></Card></div>;
  }

  const evidence = [
    ...(current.discovery?.evidence ?? []),
    ...(current.interop?.cases ?? []).flatMap((c) => c.evidence),
  ].sort((a, b) => a.captured_at.localeCompare(b.captured_at));

  const timeline = [
    { at: current.createdAt, label: "Scan created" },
    ...(current.discovery ? [{ at: current.discovery.discoveredAt, label: `Discovery completed in ${current.discovery.durationMs} ms` }] : []),
    ...(current.interop ? [{ at: current.interop.executedAt, label: `Browser suite completed (${current.interop.browser})` }] : []),
    ...(current.completedAt ? [{ at: current.completedAt, label: "Scan completed" }] : []),
  ];

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">Traceability</span>
        <h1>Evidence explorer</h1>
        <p>Every result links back to captured HTTP, browser and analysis records. Credentials are redacted before storage.</p>
      </div>

      <Card title="Scan timeline" subtitle={current.id}>
        <ol className="timeline">
          {timeline.map((entry, i) => <li key={i}><span className="timeline-dot" /><div><strong>{entry.label}</strong><p className="muted small">{new Date(entry.at).toLocaleString()}</p></div></li>)}
        </ol>
      </Card>

      <div className="two-column">
        <Card title={`Captured evidence (${evidence.length})`} subtitle={`${current.redactions} redactions applied.`}>
          <EvidenceList evidence={evidence} />
        </Card>
        <Card title="Reports & exports" subtitle="Machine-readable and human-readable outputs from this scan.">
          <div className="stack">
            <a className="button primary" href={api.reportUrl(current.id, "json")} download={`${current.id}.json`}>Download JSON report</a>
            <a className="button ghost" href={api.reportUrl(current.id, "html")} target="_blank" rel="noreferrer">Open HTML report</a>
            <p className="muted small">Reports include the terminology, status meanings, limitations and evidence references. They never claim certification.</p>
            <h3>Declarative runtime artifacts</h3>
            <ul className="compact-list">
              <li><a href="/agent-manifest.json" target="_blank" rel="noreferrer">MeshProbe agent-manifest.json</a></li>
              <li><a href="/meshprobe.network.json" target="_blank" rel="noreferrer">MeshProbe resolved network</a></li>
              <li><a href="/links.json" target="_blank" rel="noreferrer">MeshProbe links.json</a></li>
            </ul>
          </div>
        </Card>
      </div>
    </div>
  );
}
