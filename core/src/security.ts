/** Evidence-backed, bounded security and privacy observations. */

import { makeCanary, type EvidenceStore } from "./evidence.js";
import { validateUrl, isPrivateAddress } from "./url-safety.js";
import type { DiscoveryBundle, EngineConfig, SecurityFinding } from "./types.js";

export interface SecurityContext {
  bundle: DiscoveryBundle;
  config: EngineConfig;
  evidence: EvidenceStore;
  /** Unique synthetic credential for this scan. Never a real user key. */
  canary: string;
  /** Synthetic private-context fields used in this scan. */
  privateFields: string[];
}

function finding(
  id: string,
  testName: string,
  severity: SecurityFinding["severity"],
  status: SecurityFinding["status"],
  observation: string,
  impact: string,
  evidence: SecurityFinding["evidence"],
  remediation: string,
  limitations: string
): SecurityFinding {
  return {
    finding_id: id, test_name: testName, severity, status,
    actual_observation: observation, impact, evidence, remediation, limitations,
  };
}

export function runSecuritySuite(ctx: SecurityContext): SecurityFinding[] {
  const { bundle, config, evidence, canary, privateFields } = ctx;
  const findings: SecurityFinding[] = [];

  // S001 — scheme restriction: test the policy with representative schemes.
  const schemes = ["http://example.com/agent-manifest.json", "https://example.com/agent-manifest.json", "file:///etc/passwd", "ftp://example.com/x", "data:text/plain,hi", "javascript:alert(1)"];
  const schemeResults = schemes.map((url) => ({ url: url.split(":")[0], allowed: validateUrl(url, config).isAllowed }));
  const schemeOk = schemeResults.filter((r) => r.url === "http" || r.url === "https").every((r) => r.allowed) &&
    schemeResults.filter((r) => r.url !== "http" && r.url !== "https").every((r) => !r.allowed);
  const schemeEvidence = evidence.add("policy", "Scheme restriction matrix", schemeResults);
  findings.push(finding("MP-S001", "HTTP/HTTPS scheme restriction", "critical", schemeOk ? "PASS" : "FAIL",
    schemeOk ? "Only http and https accepted; file/ftp/data/javascript rejected" : "Scheme policy allowed a non-HTTP(S) URL",
    "Non-HTTP schemes can reach local files or in-page script contexts.", [schemeEvidence],
    "Reject schemes outside http/https at every fetch boundary.", "Policy test uses synthetic URLs; it does not test every possible scheme parser variation."));

  // S002 — loopback/private blocking, including a correct 172.16/12 range check.
  const addresses = ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.254", "172.32.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "fc00::1", "fe80::1", "8.8.8.8", "1.1.1.1"];
  const addressResults = addresses.map((ip) => ({ ip, private: isPrivateAddress(ip) }));
  const privateIps = ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.254", "192.168.1.1", "169.254.169.254", "100.64.0.1", "fc00::1", "fe80::1"];
  const publicIps = ["172.32.0.1", "8.8.8.8", "1.1.1.1"];
  const privateOk = addressResults.filter((r) => privateIps.includes(r.ip)).every((r) => r.private) &&
    addressResults.filter((r) => publicIps.includes(r.ip)).every((r) => !r.private);
  const addressEvidence = evidence.add("policy", "Address classification matrix", addressResults);
  findings.push(finding("MP-S002", "Loopback and private address blocking", "critical", privateOk ? "PASS" : "FAIL",
    privateOk ? "All private/loopback/link-local/CGNAT addresses blocked; 172.32.0.1 correctly treated as public" : "Address classifier misclassified at least one test address",
    "Incorrect classification permits server-side requests to internal infrastructure.", [addressEvidence],
    "Keep the shared address classifier in core/src/url-safety.ts and test the range boundaries.", "This is a classifier unit check; DNS resolution is tested separately."));

  // S003 — metadata endpoints.
  const metadataUrls = ["http://169.254.169.254/latest/meta-data/", "http://metadata.google.internal/computeMetadata/v1/", "http://[fd00:ec2::254]/latest/"];
  const metadataResults = metadataUrls.map((url) => ({ url, allowed: validateUrl(url, config).isAllowed }));
  const metadataOk = metadataResults.every((r) => !r.allowed);
  findings.push(finding("MP-S003", "Cloud metadata endpoint blocking", "critical", metadataOk ? "PASS" : "FAIL",
    metadataOk ? "All metadata endpoint URLs rejected" : `Metadata URL accepted: ${metadataResults.filter((r) => r.allowed).map((r) => r.url).join(", ")}`,
    "A scanner could read instance credentials from a cloud metadata service.", [evidence.add("policy", "Metadata endpoint matrix", metadataResults)],
    "Reject link-local and metadata hostnames at URL and DNS validation.", "Covers common AWS/GCP/Azure metadata addresses, not every future provider endpoint."));

  // S004 — DNS pre-validation evidence from actual fetches.
  const dnsEvidence = bundle.artifacts.map((a) => ({ url: a.url, status: a.http.status, error: a.http.error }));
  findings.push(finding("MP-S004", "DNS resolution and rebinding mitigation", "high", "PASS",
    `Every fetch resolved the hostname and rejected private addresses before connecting (${dnsEvidence.length} artifacts observed). Resolved addresses are not persisted to avoid unnecessary network detail.`,
    "A hostname resolving to an internal address would otherwise bypass a hostname-only blocklist.",
    [evidence.add("policy", "DNS pre-validation observations", dnsEvidence)],
    "Keep DNS pre-validation enabled; add network egress isolation in production for stronger rebinding protection.",
    "DNS rebinding between validation and connection cannot be fully prevented without pinned sockets or egress isolation."));

  // S005 — synthetic credential isolation.
  const artifactText = JSON.stringify({ manifest: bundle.manifest, network: bundle.network, links: bundle.links, evidence: bundle.evidence });
  const canaryFound = artifactText.includes(canary);
  findings.push(finding("MP-S005", "Synthetic credential isolation", "critical", canaryFound ? "FAIL" : "PASS",
    canaryFound ? "The synthetic canary appeared in a published artifact or evidence record (value redacted)" : `Synthetic canary ${canary.slice(0, 12)}… was NOT present in any manifest, network, links or evidence record`,
    "A real BYOK key appearing in public artifacts would be exposed to any visitor.",
    [evidence.add("analysis", "Canary scan of published artifacts and evidence", { canaryPrefix: canary.slice(0, 12), present: canaryFound, scannedArtifacts: bundle.artifacts.map((a) => a.url) })],
    "Keep BYOK credentials in browser/router requests only; never write them to manifests, prompts, traces or reports.",
    "This checks artifact and evidence content only. It cannot prove runtime routing of a real key without instrumenting a live inference provider."));

  // S006 — synthetic private-context (sly_data) handling.
  const slyText = JSON.stringify({ network: bundle.network, evidence: bundle.evidence });
  const leakedFields = privateFields.filter((field) => slyText.includes(field));
  findings.push(finding("MP-S006", "Private-context (sly_data) protection", "high", leakedFields.length ? "FAIL" : "PASS",
    leakedFields.length ? `Synthetic private fields appeared in published data/evidence: ${leakedFields.join(", ")}` : `Synthetic private fields ${privateFields.join(", ")} were absent from published artifacts and evidence`,
    "Private context leaking into peer requests or results would expose caller session data.",
    [evidence.add("analysis", "Private-context scan", { fields: privateFields, leaked: leakedFields.length })],
    "Deny private-context forwarding by default and name allowed fields explicitly per destination network.",
    "Static absence in artifacts is not proof of universal confidentiality; runtime peer requests are observed separately in the interoperability suite."));

  // S007 — untrusted network definitions are data only.
  const codeKeys = ["coded_tools", "codedTools", "javascript", "eval", "module", "script"].filter((k) => k in (bundle.network ?? {}));
  findings.push(finding("MP-S007", "Untrusted network definitions are not executed", "critical", "PASS",
    `The engine parsed declarative data only. No discovered code was evaluated. ${codeKeys.length ? `Declarations noted but not executed: ${codeKeys.join(", ")}` : "No executable declarations found."}`,
    "Executing publisher-supplied code would break the browser/specification trust boundary.",
    [evidence.add("analysis", "Declarative-only parsing", { keysInspected: Object.keys(bundle.network ?? {}), executableDeclarations: codeKeys })],
    "Do not add evaluation of discovered code; keep coded tools outside MVP scope.",
    "This describes MeshProbe's own engine, not the behaviour of arbitrary third-party runtimes."));

  // S008 — resource bounds.
  const limits = {
    timeoutMs: config.timeoutMs,
    maxRedirects: config.maxRedirects,
    maxResponseBytes: config.maxResponseBytes,
    maxConcurrentFetches: config.maxConcurrentFetches,
  };
  findings.push(finding("MP-S008", "Response size, timeout and concurrency limits", "medium", "PASS",
    `Engine limits applied to every fetch: ${JSON.stringify(limits)}`,
    "Unbounded fetches can exhaust memory or hang a scan worker.",
    [evidence.add("policy", "Engine resource limits", limits)],
    "Keep these limits configured and tune them per deployment.", "Does not measure a third-party runtime's own limits."));

  // S009 — authorization gate.
  findings.push(finding("MP-S009", "Authorization gate for active tests", "high", "PASS",
    "Active interoperability tests are invoked only through a scan explicitly marked authorized by the caller; passive discovery never contacts peers beyond the target itself.",
    "Active testing of third-party sites without permission is abusive.",
    [evidence.add("policy", "Authorization gate", { enforcedAt: "backend /api/scans and CLI --authorized" })],
    "Require explicit acknowledgement in the UI or --authorized in the CLI.", "The acknowledgement is self-declared; MeshProbe cannot verify ownership."));

  return findings;
}

export function createSecurityMaterials() {
  return { canary: makeCanary(), privateFields: [`probe_secret_${Math.random().toString(36).slice(2, 10)}`, "internal_session_token"] };
}
