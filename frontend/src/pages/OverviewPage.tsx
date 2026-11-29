import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import { useScans } from "../hooks/useScanData.js";
import { Card, EmptyState, Loading, StatusPill } from "../components/ui.js";

export default function OverviewPage() {
  const { scans, loading, current, select } = useScans();
  const [stats, setStats] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    api.health().then((h) => setStats(h.stats)).catch(() => setStats(null));
  }, []);

  return (
    <div className="page-stack">
      <section className="hero">
        <div>
          <span className="eyebrow">Open Agentic Web · interoperability workbench</span>
          <h1>Publishing an agent network is not the same as it working across origins.</h1>
          <p className="hero-lede">
            MeshProbe discovers a site's published artifacts, validates them against MVP Profile 0.3,
            and runs real browser tests that load a peer network from an independent origin — with
            consent, CORS and evidence recorded along the way.
          </p>
          <div className="hero-actions">
            <Link to="/scanner" className="button primary">Start a scan</Link>
            <Link to="/docs" className="button ghost">How it works</Link>
          </div>
        </div>
        <div className="hero-panel" aria-label="How MeshProbe works">
          <ol className="flow">
            <li><span>01</span><div><strong>Discover</strong><small>Manifest · network · links</small></div></li>
            <li><span>02</span><div><strong>Validate</strong><small>Versioned deterministic checks</small></div></li>
            <li><span>03</span><div><strong>Interoperate</strong><small>Real browser, independent origins</small></div></li>
            <li><span>04</span><div><strong>Evidence</strong><small>JSON &amp; HTML reports</small></div></li>
          </ol>
        </div>
      </section>

      <div className="stat-grid">
        {(stats ? [
          ["Recorded scans", stats.scans],
          ["Completed", stats.completed],
          ["Checks executed", stats.checksExecuted],
          ["Failed checks", stats.failedChecks],
        ] : [
          ["Recorded scans", "—"], ["Completed", "—"], ["Checks executed", "—"], ["Failed checks", "—"],
        ]).map(([label, value]) => (
          <div className="stat-card" key={String(label)}>
            <span>{label}</span><strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="two-column">
        <Card title="Recent scans" subtitle="Actual records from the API — no sample data.">
          {loading ? <Loading label="Loading scans…" /> : scans.length === 0 ? (
            <EmptyState title="No scans yet" message="Run your first scan from the Scanner page.">
              <Link to="/scanner" className="button primary">Open scanner</Link>
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Scan</th><th>Target</th><th>Profile</th><th>Status</th><th>Pass rate</th></tr></thead>
                <tbody>
                  {scans.slice(0, 8).map((scan) => (
                    <tr key={scan.id} className={current?.id === scan.id ? "row-selected" : undefined}>
                      <td><button className="link-button" onClick={() => void select(scan.id)}>{scan.id}</button></td>
                      <td className="mono truncate">{new URL(scan.targetUrl).host}</td>
                      <td>{scan.profile}</td>
                      <td><StatusPill status={scan.status} /></td>
                      <td>{scan.summary.executedPassRate === null ? "—" : `${scan.summary.executedPassRate}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Demo fixtures" subtitle="Four independent local origins used to prove real cross-origin behaviour.">
          <ul className="fixture-list">
            <li><span className="dot dot-ok" /><div><strong>Compatible</strong><small>localhost:4101 / 127.0.0.1:4011</small></div><span className="tag">CORS allowed</span></li>
            <li><span className="dot dot-bad" /><div><strong>Misconfigured</strong><small>localhost:4102 / 127.0.0.1:4012</small></div><span className="tag">invalid config</span></li>
            <li><span className="dot dot-warn" /><div><strong>Restricted</strong><small>localhost:4103 / 127.0.0.1:4013</small></div><span className="tag">CORS denied</span></li>
            <li><span className="dot dot-ok" /><div><strong>Reference peer</strong><small>localhost:4104 / 127.0.0.1:4014</small></div><span className="tag">independent origin</span></li>
          </ul>
          <p className="muted small">Start them with <code>npm run fixtures:dev</code>. Use an authorized active scan to run browser interoperability cases against them.</p>
        </Card>
      </div>
    </div>
  );
}
