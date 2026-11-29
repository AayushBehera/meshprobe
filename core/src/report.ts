/** Durable JSON and HTML report generation. */

import type { CheckResult, ReportDocument, ScanRecord, SecurityFinding } from "./types.js";
import { SPEC_PROFILE } from "./types.js";

export function buildReport(scan: ScanRecord, extra: { evidence: ReportDocument["evidence"]; limitations: string[] }): ReportDocument {
  return {
    schema: "meshprobe-report/v1",
    generatedAt: new Date().toISOString(),
    tool: { name: "MeshProbe", version: "1.0.0", profile: SPEC_PROFILE },
    scan: {
      id: scan.id, targetUrl: scan.targetUrl, origin: scan.origin, profile: scan.profile,
      status: scan.status, createdAt: scan.createdAt, completedAt: scan.completedAt, authorized: scan.authorized,
    },
    summary: scan.summary,
    terminology: {
      resultLabel: "MeshProbe Profile Compatibility Result",
      certificationClaim: false,
      statuses: {
        PASS: "The executed check observed the expected behaviour.",
        FAIL: "The executed check observed a concrete deviation from the expected behaviour.",
        WARNING: "Observation is acceptable but warrants developer attention.",
        SKIPPED: "Prerequisite unavailable; no verdict was made.",
        INCONCLUSIVE: "Evidence was insufficient to decide; no verdict was made.",
      },
    },
    discovery: scan.discovery,
    checks: scan.checks,
    security: scan.security,
    interoperability: scan.interop,
    evidence: extra.evidence,
    limitations: extra.limitations,
  };
}

export function reportToJson(report: ReportDocument): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const STATUS_COLOR: Record<string, string> = {
  PASS: "#1f9d68", FAIL: "#d64550", WARNING: "#c98a13",
  SKIPPED: "#6b7280", INCONCLUSIVE: "#8b5cf6",
};

function statusPill(status: string): string {
  return `<span class="pill" style="--c:${STATUS_COLOR[status] ?? "#6b7280"}">${esc(status)}</span>`;
}

function checkTable(checks: CheckResult[]): string {
  const rows = checks.map((c) => `
    <tr>
      <td><code>${esc(c.check_id)}</code></td>
      <td>${esc(c.check_name)}<div class="muted">${esc(c.spec_section)}</div></td>
      <td>${statusPill(c.status)}</td>
      <td>${esc(c.severity)}</td>
      <td>${esc(c.expected_behavior)}</td>
      <td>${esc(c.actual_observation)}</td>
      <td>${c.remediation ? esc(c.remediation) : c.limitation ? `<em>${esc(c.limitation)}</em>` : "—"}</td>
    </tr>`).join("");
  return `<table><thead><tr><th>ID</th><th>Check</th><th>Status</th><th>Severity</th><th>Expected</th><th>Observed</th><th>Remediation / limitation</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function securityTable(findings: SecurityFinding[]): string {
  const rows = findings.map((f) => `
    <tr>
      <td><code>${esc(f.finding_id)}</code></td>
      <td>${esc(f.test_name)}<div class="muted">${esc(f.severity)}</div></td>
      <td>${statusPill(f.status)}</td>
      <td>${esc(f.actual_observation)}</td>
      <td>${esc(f.impact)}</td>
      <td>${esc(f.remediation)}</td>
      <td><em>${esc(f.limitations)}</em></td>
    </tr>`).join("");
  return `<table><thead><tr><th>ID</th><th>Test</th><th>Status</th><th>Observed</th><th>Impact</th><th>Remediation</th><th>Limitations</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function reportToHtml(report: ReportDocument): string {
  const { summary, scan } = report;
  const evidenceRows = report.evidence.slice(0, 120).map((e) => `
    <tr><td><code>${esc(e.evidence_id)}</code></td><td>${esc(e.kind)}</td><td>${esc(e.summary)}</td><td>${esc(e.captured_at)}</td><td><pre>${esc(JSON.stringify(e.data, null, 2).slice(0, 900))}</pre></td></tr>`).join("");
  const interopRows = (report.interoperability?.cases ?? []).map((c) => `
    <tr><td><code>${esc(c.case_id)}</code></td><td>${esc(c.name)}</td><td>${statusPill(c.status)}</td><td>${esc(c.expected_behavior)}</td><td>${esc(c.actual_observation)}</td></tr>`).join("");
  const discovery = report.discovery;
  const rate = summary.executedPassRate === null ? "n/a" : `${summary.executedPassRate}%`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MeshProbe report — ${esc(scan.id)}</title>
<style>
:root{color-scheme:dark;--bg:#0f1420;--panel:#161d2d;--line:#28334a;--text:#e6ecf7;--muted:#93a1bb;--accent:#79b8ff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.55 ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{padding:28px 32px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,#141b2b,#0f1420)}
h1{margin:0 0 6px;font-size:26px}h2{margin:30px 0 12px;font-size:19px}h3{margin:18px 0 8px;font-size:15px}
a{color:var(--accent)}.wrap{max-width:1280px;margin:0 auto;padding:0 32px 60px}
.meta{color:var(--muted)}.pill{display:inline-block;padding:2px 9px;border-radius:999px;border:1px solid var(--c);color:var(--c);font-size:12px;font-weight:700;background:color-mix(in srgb,var(--c) 12%,transparent)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:20px 0}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px}.card b{display:block;font-size:24px;margin-top:4px}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px;overflow:auto}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;position:sticky;top:0;background:var(--panel)}.muted{color:var(--muted);font-size:12px}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}pre{white-space:pre-wrap;word-break:break-word;margin:0;max-height:160px;overflow:auto;color:#b9c8e0}
.notice{border-left:3px solid var(--accent);padding:10px 14px;background:var(--panel);border-radius:0 8px 8px 0;margin:14px 0}
ul{margin:8px 0;padding-left:20px}li{margin:4px 0}
@media print{body{background:#fff;color:#111}.panel,.card{background:#fff;border-color:#ccc}header{background:#fff}}
</style></head><body>
<header><div class="wrap"><h1>MeshProbe Profile Compatibility Result</h1>
<div class="meta">Scan <code>${esc(scan.id)}</code> · ${esc(scan.targetUrl)} · ${esc(report.tool.profile)} · generated ${esc(report.generatedAt)}</div>
<div class="meta">Passive/active profile: ${esc(scan.profile)} · authorization acknowledged: ${esc(scan.authorized)} · status: ${esc(scan.status)}</div></div></header>
<div class="wrap">
<div class="notice"><strong>Scope statement.</strong> MeshProbe reports evidence-backed observations from the checks it actually executed. It is not an official Cognizant certification, not an exhaustive security scan, and not a statement that a site is "fully compliant" or "fully secure". SKIPPED and INCONCLUSIVE checks are reported separately and are excluded from the pass rate.</div>
<div class="cards">
<div class="card">Executed pass rate<b>${esc(rate)}</b></div>
<div class="card">PASS<b>${summary.pass}</b></div><div class="card">FAIL<b>${summary.fail}</b></div>
<div class="card">WARNING<b>${summary.warning}</b></div><div class="card">SKIPPED<b>${summary.skipped}</b></div>
<div class="card">INCONCLUSIVE<b>${summary.inconclusive}</b></div><div class="card">Evidence items<b>${report.evidence.length}</b></div>
</div>
<h2>Discovery summary</h2><div class="panel">
${discovery ? `<p>Origin <code>${esc(discovery.origin)}</code> · site base <code>${esc(discovery.siteBase)}</code></p>
<ul><li>Networks: ${esc(discovery.networkNames.join(", ") || "(none)")}</li>
<li>Front agent: <code>${esc(discovery.frontAgent ?? "(none)")}</code></li>
<li>Agents: ${esc(discovery.agents.map((a) => a.name).join(", ") || "(none)")}</li>
<li>Peers: ${esc(discovery.peers.map((p) => p.name).join(", ") || "(none)")}</li>
<li>Errors: ${esc(discovery.errors.join(" | ") || "(none)")}</li>
<li>Warnings: ${esc(discovery.warnings.join(" | ") || "(none)")}</li></ul>` : `<p class="muted">No discovery record available.</p>`}
</div>
<h2>Conformance checks</h2><div class="panel">${checkTable(report.checks)}</div>
<h2>Browser interoperability</h2><div class="panel">${interopRows ? `<table><thead><tr><th>ID</th><th>Case</th><th>Status</th><th>Expected</th><th>Observed</th></tr></thead><tbody>${interopRows}</tbody></table>` : `<p class="muted">Active interoperability tests were not run in this scan.</p>`}</div>
<h2>Security and privacy observations</h2><div class="panel">${securityTable(report.security)}</div>
<h2>Evidence</h2><div class="panel">${evidenceRows ? `<table><thead><tr><th>ID</th><th>Kind</th><th>Summary</th><th>Captured</th><th>Data (redacted)</th></tr></thead><tbody>${evidenceRows}</tbody></table>` : `<p class="muted">No evidence captured.</p>`}</div>
<h2>Status meanings</h2><div class="panel"><ul>${Object.entries(report.terminology.statuses).map(([k, v]) => `<li><strong>${esc(k)}</strong> — ${esc(v)}</li>`).join("")}</ul></div>
<h2>Limitations</h2><div class="panel"><ul>${report.limitations.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>
</div></body></html>`;
}
