import { Card, StatusPill } from "../components/ui.js";

export default function DocsPage() {
  return (
    <div className="page-stack docs-page">
      <div className="page-title">
        <span className="eyebrow">Documentation & methodology</span>
        <h1>What MeshProbe tests</h1>
        <p>Normative target: MVP Profile 0.3 (18 November 2026), Cognizant AI Lab. Results are evidence-backed observations, not certification.</p>
      </div>

      <Card title="How a scan works">
        <ol className="numbered">
          <li><strong>URL &amp; target policy.</strong> Only HTTP(S) is accepted. Loopback and private addresses are blocked unless explicitly allowlisted for local fixtures. DNS is resolved before every fetch and every redirect is revalidated.</li>
          <li><strong>Discovery.</strong> The peer URL's final path component is the network name; the preceding path is the site base. MeshProbe fetches <code>agent-manifest.json</code>, the resolved network definition declared by <code>hocon</code>, and <code>links.json</code>.</li>
          <li><strong>Conformance.</strong> A versioned catalogue maps each deterministic check to a specification section. A check passes only when its expected behaviour was actually observed.</li>
          <li><strong>Browser interoperability.</strong> With authorization, Chromium loads the fixture caller, requests consent, then reads a peer network from an independent origin. CORS is enforced by the browser, never bypassed.</li>
          <li><strong>Evidence &amp; reports.</strong> HTTP observations, browser request outcomes, console events and analysis records are redacted and attached to findings. JSON and HTML reports include limitations.</li>
        </ol>
      </Card>

      <div className="two-column">
        <Card title="Status meanings">
          <ul className="status-legend">
            <li><StatusPill status="PASS" /> expected behaviour observed</li>
            <li><StatusPill status="FAIL" /> concrete deviation observed</li>
            <li><StatusPill status="WARNING" /> acceptable but warrants attention</li>
            <li><StatusPill status="SKIPPED" /> prerequisite missing; no verdict</li>
            <li><StatusPill status="INCONCLUSIVE" /> insufficient evidence; no verdict</li>
          </ul>
          <p className="muted small">The compatibility pass rate divides PASS by PASS+FAIL+WARNING. Skipped and inconclusive checks are never hidden inside the percentage.</p>
        </Card>
        <Card title="Out of scope">
          <ul className="compact-list">
            <li>Official certification or endorsement.</li>
            <li>Exhaustive penetration testing or arbitrary remote code execution.</li>
            <li>Coded-tool bundle integrity and isolation (MVP does not execute them).</li>
            <li>Verifying a third-party runtime's internal privacy behaviour.</li>
            <li>Durable/background agent execution (browser runtime is tab-scoped).</li>
            <li>Full DNS-rebinding protection without deployment egress isolation.</li>
          </ul>
        </Card>
      </div>

      <Card title="Configure an agentic website for scanning">
        <ol className="numbered">
          <li>Publish <code>agent-manifest.json</code> at the base used by your peer-network URLs with <code>networks[].name</code>, <code>front_man</code> and <code>hocon</code>.</li>
          <li>Publish a fully resolved, data-only JSON network definition at the <code>hocon</code> URL. Expand includes and substitutions at build time.</li>
          <li>Publish <code>links.json</code> mapping symbolic peer names to concrete peer-network URLs.</li>
          <li>Serve public artifacts with <code>Access-Control-Allow-Origin</code> permitting cross-origin callers.</li>
          <li>Use HTTPS outside local development. Define <code>peer_policy</code> and <code>allowed_peers</code> deliberately.</li>
          <li>Never put API keys in manifests, network definitions, traces or reports. BYOK is visitor-controlled.</li>
        </ol>
      </Card>

      <Card title="CLI and GitHub Action">
        <pre className="json-block">{`meshprobe discover https://example.com/
meshprobe scan --profile passive https://example.com/
meshprobe report scan_xxx --format json

# GitHub Actions
- uses: cognizant-ai-labs/meshprobe@v1
  with:
    target-url: \${{ vars.AGENTIC_SITE_URL }}
    profile: passive`}</pre>
        <p className="muted small">Repository and deployment URLs are documented in <code>docs/DEVPOST_SUBMISSION.md</code> once verified.</p>
      </Card>
    </div>
  );
}
