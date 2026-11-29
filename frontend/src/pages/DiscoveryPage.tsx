import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { Card, EmptyState, KeyValue, StatusPill } from "../components/ui.js";

export default function DiscoveryPage() {
  const { current } = useScans();
  const discovery = current?.discovery;

  if (!current || !discovery) {
    return (
      <div className="page-stack">
        <div className="page-title"><span className="eyebrow">Artifact explorer</span><h1>Discovery</h1></div>
        <Card><EmptyState title="No discovery record" message="Run a scan or select a completed scan in the header to inspect its published artifacts.">
          <Link to="/scanner" className="button primary">Open scanner</Link>
        </EmptyState></Card>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">Artifact explorer</span>
        <h1>Discovery</h1>
        <p>What the site actually published, resolved and served — captured during this scan.</p>
      </div>

      <div className="meta-grid">
        <KeyValue label="Target" value={discovery.targetUrl} mono />
        <KeyValue label="Origin" value={discovery.origin} mono />
        <KeyValue label="Site base" value={discovery.siteBase} mono />
        <KeyValue label="Networks" value={discovery.networkNames.join(", ") || "—"} mono />
        <KeyValue label="Front agent" value={discovery.frontAgent} mono />
        <KeyValue label="Discovered in" value={`${discovery.durationMs} ms`} />
      </div>

      {(discovery.errors.length > 0 || discovery.warnings.length > 0) && (
        <Card title="Discovery notes">
          {discovery.errors.map((message, i) => <p className="notice error" key={`e${i}`}>{message}</p>)}
          {discovery.warnings.map((message, i) => <p className="notice warning" key={`w${i}`}>{message}</p>)}
        </Card>
      )}

      <div className="two-column">
        <Card title="Published artifacts" subtitle="HTTP status, size and cross-origin access observed by the engine.">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Role</th><th>URL</th><th>Status</th><th>Bytes</th><th>CORS</th></tr></thead>
              <tbody>
                {discovery.artifacts.map((artifact, i) => {
                  const cors = discovery.cors.find((c) => c.url === artifact.url);
                  return (
                    <tr key={`${artifact.url}-${i}`}>
                      <td><span className="tag">{artifact.role}</span></td>
                      <td className="mono break">{artifact.url}</td>
                      <td>{artifact.http.status || <StatusPill status="FAIL" />}</td>
                      <td>{artifact.http.byteLength}</td>
                      <td>{cors?.crossOriginReadable ? <StatusPill status="PASS" /> : <StatusPill status="FAIL" />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {discovery.artifacts.some((a) => a.parseError) && (
            <p className="notice warning">Parse issues: {discovery.artifacts.filter((a) => a.parseError).map((a) => `${a.role}: ${a.parseError}`).join(" | ")}</p>
          )}
        </Card>

        <Card title="Agents & capabilities" subtitle="Extracted from the resolved network definition.">
          <h3>Agents</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Description</th><th>Calls</th></tr></thead>
              <tbody>
                {discovery.agents.map((agent) => (
                  <tr key={agent.name}>
                    <td><code>{agent.name}</code>{agent.isFront && <span className="tag accent">front</span>}</td>
                    <td>{agent.description || "—"}</td>
                    <td className="mono small">{agent.canCall.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Tools</h3>
          <ul className="compact-list">
            {discovery.tools.map((tool) => (
              <li key={tool.name}><span className="tag">{tool.type}</span> <code>{tool.name}</code> — {tool.description || "no description"} {tool.declaredSchema ? <span className="tag">schema</span> : null}</li>
            ))}
            {discovery.tools.length === 0 && <li className="muted">No tools published.</li>}
          </ul>
        </Card>
      </div>

      <div className="two-column">
        <Card title="Peer references & link map" subtitle="Named references resolved through links.json or link_labels.">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Resolved URL</th><th>Source</th><th>Status</th></tr></thead>
              <tbody>
                {discovery.peers.map((peer, i) => (
                  <tr key={`${peer.name}-${i}`}>
                    <td>{peer.name}</td>
                    <td className="mono break">{peer.url || "—"}</td>
                    <td>{peer.source}</td>
                    <td><StatusPill status={peer.resolved ? "PASS" : "WARNING"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details><summary>links.json</summary><pre className="json-block">{JSON.stringify(discovery.links ?? null, null, 2)}</pre></details>
        </Card>

        <Card title="Router & peer policy" subtitle="Site-level inference and origin policy metadata.">
          <dl><KeyValue label="LLM router" value={<pre className="json-inline">{JSON.stringify(discovery.router ?? null, null, 2)}</pre>} />
          <KeyValue label="Peer policy" value={<pre className="json-inline">{JSON.stringify(discovery.peerPolicy ?? null, null, 2)}</pre>} /></dl>
          <details><summary>Raw agent manifest</summary><pre className="json-block">{JSON.stringify(discovery.manifest ?? null, null, 2)}</pre></details>
          <details><summary>Resolved network</summary><pre className="json-block">{JSON.stringify(discovery.network ?? null, null, 2)}</pre></details>
        </Card>
      </div>
    </div>
  );
}
