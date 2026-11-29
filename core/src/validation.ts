/** Deterministic conformance validation for MVP Profile 0.3. */

import { CHECK_CATALOG, getCatalogEntry, type CatalogEntry } from "./catalog.js";
import { isIP } from "node:net";
import { isPrivateAddress, validateUrl } from "./url-safety.js";
import type {
  CheckResult, CheckStatus, DiscoveryBundle, EngineConfig, EvidenceRef, Severity,
} from "./types.js";

function result(
  id: string,
  status: CheckStatus,
  actual: string,
  evidence: EvidenceRef[] = [],
  options?: { severity?: Severity; remediation?: string; limitation?: string; actual?: string }
): CheckResult {
  const entry = getCatalogEntry(id) as CatalogEntry;
  return {
    check_id: id,
    check_name: entry.check_name,
    category: entry.category,
    spec_profile: "MVP Profile 0.3 (2026-11-18)",
    spec_section: entry.spec_section,
    description: entry.description,
    expected_behavior: entry.expected_behavior,
    actual_observation: actual,
    status,
    severity: options?.severity ?? entry.severity,
    evidence,
    remediation: options?.remediation ?? (status === "FAIL" ? entry.remediation : undefined),
    limitation: options?.limitation,
  };
}

function firstEvidence(bundle: DiscoveryBundle, role: string): EvidenceRef[] {
  return bundle.evidence.filter((e) => e.summary.includes(`${role}`)).slice(0, 2);
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value ?? null);
}

export function validateDiscovery(bundle: DiscoveryBundle, config: EngineConfig): CheckResult[] {
  const results: CheckResult[] = [];
  const manifestArtifact = bundle.artifacts.find((a) => a.role === "manifest" && a.http.status >= 200 && a.http.status < 300);
  const networkArtifact = bundle.artifacts.find((a) => a.role === "network");
  const linksArtifact = bundle.artifacts.find((a) => a.role === "links");
  const manifest = bundle.manifest;
  const network = bundle.network;
  const manifestEv = firstEvidence(bundle, "agent-manifest.json");
  const networkEv = firstEvidence(bundle, ".network.json") ?? firstEvidence(bundle, "Network definition");
  const linksEv = firstEvidence(bundle, "links.json");
  const canaryCheck = (value: unknown): boolean => {
    const text = JSON.stringify(value ?? "");
    return /(sk-[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._~+/=-]{12,}|(?:api[_-]?key|password|secret)\s*[:=]\s*["']?[^\s,;"'}]{8,})/i.test(text);
  };

  // -- Manifest -------------------------------------------------------------
  const m1Ok = !!manifestArtifact;
  results.push(result("MP-M001", m1Ok ? "PASS" : "FAIL",
    m1Ok ? `HTTP ${manifestArtifact!.http.status} at ${manifestArtifact!.url}` : `No manifest retrieved. ${bundle.errors[0] ?? ""}`,
    manifestEv));

  results.push(result("MP-M002", manifest ? "PASS" : manifestArtifact ? "FAIL" : "SKIPPED",
    manifest ? "Parsed as a JSON object" : manifestArtifact ? "Manifest body was not a JSON object" : "No manifest available",
    manifestEv));

  const declarations = Array.isArray(manifest?.networks) ? manifest!.networks as Array<Record<string, unknown>> : [];
  results.push(result("MP-M003", declarations.length > 0 ? "PASS" : manifest ? "FAIL" : "SKIPPED",
    manifest ? `networks array length ${declarations.length}` : "No manifest available", manifestEv));

  const badDeclaration = declarations.find((d) => typeof d.name !== "string" || typeof d.front_man !== "string" || typeof d.hocon !== "string");
  results.push(result("MP-M004", !manifest ? "SKIPPED" : declarations.length === 0 ? "FAIL" : badDeclaration ? "FAIL" : "PASS",
    badDeclaration ? `Invalid declaration: ${JSON.stringify(badDeclaration)}` : manifest ? "All declarations have name, front_man and hocon" : "No manifest available",
    manifestEv));

  const names = declarations.map((d) => d.name).filter((n): n is string => typeof n === "string");
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  results.push(result("MP-M005", !manifest ? "SKIPPED" : dupes.length ? "FAIL" : "PASS",
    dupes.length ? `Duplicate network names: ${[...new Set(dupes)].join(", ")}` : `Unique names: ${names.join(", ") || "(none)"}`, manifestEv));

  const agentNames = Array.isArray(network?.tools)
    ? (network!.tools as Array<Record<string, unknown>>).map((t) => t.name).filter((n): n is string => typeof n === "string")
    : [];
  const frontOk = !!bundle.frontAgent && agentNames.includes(bundle.frontAgent);
  results.push(result("MP-M006", !network ? "INCONCLUSIVE" : frontOk ? "PASS" : "FAIL",
    !network ? "Network definition unavailable" : `front_man=${bundle.frontAgent ?? "(missing)"}; agents=[${agentNames.join(", ")}]`,
    [...manifestEv, ...networkEv], { limitation: !network ? "Network definition could not be resolved; front agent cannot be verified." : undefined }));

  const router = manifest?.llm_router as Record<string, unknown> | undefined;
  const routerValid = !router || (typeof router.base_url === "string" && /^https?:\/\//.test(router.base_url) && (!router.byok_router || /^https?:\/\//.test(String(router.byok_router))));
  results.push(result("MP-M007", !manifest ? "SKIPPED" : routerValid ? "PASS" : "FAIL",
    router ? `base_url=${textOf(router.base_url)}; byok_router=${textOf(router.byok_router)}` : "No llm_router metadata (optional)", manifestEv));

  const policy = manifest?.peer_policy as Record<string, unknown> | undefined;
  const policyValid = !policy || ((policy.mode === "open" || policy.mode === "closed") && (!policy.deny_origins || Array.isArray(policy.deny_origins)));
  results.push(result("MP-M008", !manifest ? "SKIPPED" : policyValid ? "PASS" : "FAIL",
    policy ? `mode=${textOf(policy.mode)}; deny_origins=${textOf(policy.deny_origins)}` : "No peer_policy metadata", manifestEv));

  const allowed = Array.isArray(manifest?.allowed_peers) ? manifest!.allowed_peers as unknown[] : [];
  const badAllowed = allowed.filter((p) => typeof p !== "string" || !/^https?:\/\//.test(p));
  results.push(result("MP-M009", !manifest ? "SKIPPED" : badAllowed.length === 0 ? "PASS" : "FAIL",
    `allowed_peers entries: ${allowed.length}; invalid: ${badAllowed.length}`, manifestEv));

  const linking = manifest?.linking as Record<string, unknown> | undefined;
  const exports = Array.isArray(linking?.exports) ? linking!.exports as Array<Record<string, unknown>> : [];
  const badExport = exports.find((e) => typeof e.network !== "string" || typeof e.front_man !== "string" || typeof e.url !== "string");
  results.push(result("MP-M010", !manifest ? "SKIPPED" : badExport ? "FAIL" : "PASS",
    `linking.exports: ${exports.length}; invalid: ${badExport ? 1 : 0}`, manifestEv));

  const secretFound = canaryCheck(manifest) || canaryCheck(network);
  results.push(result("MP-M011", !manifest && !network ? "SKIPPED" : secretFound ? "FAIL" : "PASS",
    secretFound ? "Credential-like string present in a public artifact (value redacted)" : "No credential-like strings detected in published artifacts",
    [...manifestEv, ...networkEv], { limitation: "Pattern-based scan only; it cannot prove the absence of all secret formats." }));

  // -- Network --------------------------------------------------------------
  results.push(result("MP-N001", networkArtifact ? (network ? "PASS" : "FAIL") : "SKIPPED",
    network ? "Resolved JSON object parsed successfully" : networkArtifact ? (networkArtifact.parseError ?? "Unparseable") : "No network artifact fetched",
    networkEv));

  const metadata = network?.metadata as Record<string, unknown> | undefined;
  results.push(result("MP-N002", !network ? "SKIPPED" : typeof metadata?.description === "string" && metadata.description.length > 0 ? "PASS" : "WARNING",
    !network ? "Network unavailable" : `metadata.description=${textOf(metadata?.description)}`, networkEv));

  const toolList = Array.isArray(network?.tools) ? network!.tools as Array<Record<string, unknown>> : [];
  results.push(result("MP-N003", !network ? "SKIPPED" : toolList.length > 0 ? "PASS" : "FAIL",
    !network ? "Network unavailable" : `tools length ${toolList.length}`, networkEv));

  const dupeNames = agentNames.filter((n, i) => agentNames.indexOf(n) !== i);
  results.push(result("MP-N004", !network ? "SKIPPED" : dupeNames.length ? "FAIL" : "PASS",
    !network ? "Network unavailable" : dupeNames.length ? `Duplicates: ${[...new Set(dupeNames)].join(", ")}` : "All agent names unique", networkEv));

  const badSchemas = toolList.filter((t) => !t.function || typeof (t.function as Record<string, unknown>).description !== "string" || typeof (t.function as Record<string, unknown>).parameters !== "object");
  results.push(result("MP-N005", !network ? "SKIPPED" : badSchemas.length ? "FAIL" : "PASS",
    `Agents with missing description/schema: ${badSchemas.length} of ${toolList.length}`, networkEv));

  const noInstructions = toolList.filter((t) => typeof t.instructions !== "string" || !t.instructions);
  results.push(result("MP-N006", !network ? "SKIPPED" : noInstructions.length ? "WARNING" : "PASS",
    `Agents without instructions: ${noInstructions.length} of ${toolList.length}`, networkEv));

  const siteActions = (manifest?.actions as Record<string, unknown> | undefined)?.agentTools;
  const declaredActions = Array.isArray(siteActions) ? siteActions as string[] : [];
  const dangling: string[] = [];
  for (const tool of toolList) {
    const refs = Array.isArray(tool.tools) ? tool.tools : [];
    for (const ref of refs) {
      const name = typeof ref === "string" ? ref : typeof (ref as Record<string, unknown>)?.url === "string" ? (ref as Record<string, unknown>).url as string : "";
      if (name.startsWith("website_")) {
        // Runtime-registered same-origin site actions are valid MVP capabilities
        // (spec 2.1 External capabilities / 3.1 Handle local site actions).
        if (!declaredActions.includes(name.slice("website_".length))) dangling.push(`${name} (not declared in manifest.actions.agentTools)`);
        continue;
      }
      const symbolic = !/^https?:\/\//i.test(name);
      const bound = symbolic && (!!(network?.link_labels as Record<string, unknown> | undefined)?.[name] || !!((bundle.links?.networks as Record<string, unknown> | undefined) ?? {})[name]);
      if (symbolic && !bound && !agentNames.includes(name)) dangling.push(name);
    }
  }
  results.push(result("MP-N007", !network ? "SKIPPED" : dangling.length ? "FAIL" : "PASS",
    !network ? "Network unavailable" : dangling.length ? `Unresolved references: ${dangling.join(", ")}` : "All agent/tool references resolve", networkEv));

  const slyText = JSON.stringify(network?.sly_data ?? network?.private_context ?? {});
  const wildcard = /\*|allow_all|any|true/i.test(slyText) && slyText !== "{}";
  results.push(result("MP-N008", !network ? "SKIPPED" : wildcard ? "FAIL" : "PASS",
    !network ? "Network unavailable" : slyText === "{}" || slyText === "" ? "No private-context forwarding declared (deny by default)" : `sly_data policy: ${slyText.slice(0, 300)}`,
    networkEv, { limitation: "Static declaration analysis only; runtime forwarding is observed in the security suite." }));

  const includes = ["include", "includes", "substitutions", "environment_variables", "env", "file"].filter((key) => key in (network ?? {}));
  results.push(result("MP-N009", !network ? "SKIPPED" : includes.length ? "FAIL" : "PASS",
    !network ? "Network unavailable" : includes.length ? `Publisher-only keys present: ${includes.join(", ")}` : "Published artifact is data-only with no include/substitution keys", networkEv));

  const codeKeys = ["coded_tools", "codedTools", "code", "javascript", "module"].filter((key) => key in (network ?? {}));
  results.push(result("MP-N010", !network ? "SKIPPED" : codeKeys.length ? "WARNING" : "PASS",
    !network ? "Network unavailable" : codeKeys.length ? `Executable declarations present (not executed by MeshProbe): ${codeKeys.join(", ")}` : "No executable declarations in the resolved network",
    networkEv, { limitation: "MeshProbe never executes discovered code; coded-tool bundles are out of MVP scope." }));

  const bounds = ["max_steps", "max_iterations", "max_depth", "max_turns"].filter((key) => key in (network ?? {}));
  const badBounds = bounds.filter((key) => {
    const value = (network as Record<string, unknown>)[key];
    return typeof value !== "number" || !Number.isFinite(value) || value <= 0;
  });
  results.push(result("MP-N011", !network ? "SKIPPED" : badBounds.length ? "FAIL" : bounds.length ? "PASS" : "WARNING",
    !network ? "Network unavailable" : badBounds.length ? `Invalid bounds: ${badBounds.join(", ")}` : bounds.length ? `Declared bounds: ${bounds.join(", ")}` : "No network-level execution bounds declared (runtime limits still apply)",
    networkEv));

  // -- Peer -----------------------------------------------------------------
  const linksOk = !!linksArtifact && linksArtifact.http.status === 200 && !!bundle.links && !!(bundle.links.version !== undefined && bundle.links.networks && typeof bundle.links.networks === "object");
  results.push(result("MP-P001", linksArtifact && linksArtifact.http.status === 404 ? "WARNING" : linksOk ? "PASS" : "FAIL",
    linksOk ? `links.json parsed, version=${textOf(bundle.links?.version)}` : linksArtifact ? `links.json HTTP ${linksArtifact.http.status}` : "links.json not fetched",
    linksEv, { limitation: "links.json is optional when the network uses only direct peer URLs." }));

  const linkNetworks = (bundle.links?.networks ?? {}) as Record<string, unknown>;
  const covered = bundle.networkNames.some((name) => name in linkNetworks);
  results.push(result("MP-P002", !bundle.links ? "SKIPPED" : covered ? "PASS" : "WARNING",
    `Declared networks [${bundle.networkNames.join(", ")}]; link-map keys [${Object.keys(linkNetworks).join(", ")}]`, linksEv));

  const unresolved = bundle.peers.filter((p) => p.url && !/^https?:\/\//i.test(p.url));
  results.push(result("MP-P003", bundle.peers.length === 0 ? "SKIPPED" : unresolved.length ? "FAIL" : "PASS",
    bundle.peers.length === 0 ? "No peer references found" : `Peers: ${bundle.peers.length}; unresolved: ${unresolved.length}`, linksEv));

  const badPeerUrl = bundle.peers.filter((p) => {
    if (!p.url) return false;
    const validation = validateUrl(p.url, config);
    return !validation.isAllowed;
  });
  results.push(result("MP-P004", bundle.peers.length === 0 ? "SKIPPED" : badPeerUrl.length ? "WARNING" : "PASS",
    badPeerUrl.length ? `Peer URL rejected by target policy: ${badPeerUrl.map((p) => p.url).join(", ")}` : `${bundle.peers.length} peer URL(s) follow the path convention`,
    linksEv));

  const allowedOrigins = (Array.isArray(manifest?.allowed_peers) ? manifest!.allowed_peers as string[] : []).map((value) => {
    try { return new URL(value).origin; } catch { return value; }
  });
  const deny = Array.isArray(policy?.deny_origins) ? policy!.deny_origins as string[] : [];
  const peerOrigins = bundle.peers.map((p) => {
    try { return p.url ? new URL(p.url).origin : ""; } catch { return ""; }
  }).filter((value) => value && value !== bundle.origin); // self-origin exports are not external peers
  const denied = peerOrigins.filter((o) => deny.includes(o) || deny.includes(new URL(o).host));
  const notAllowed = peerOrigins.filter((o) => allowedOrigins.length > 0 && !allowedOrigins.includes(o) && !allowedOrigins.some((a) => a === new URL(o).origin));
  results.push(result("MP-P005", peerOrigins.length === 0 ? "SKIPPED" : denied.length || notAllowed.length ? "FAIL" : "PASS",
    `Peer origins [${peerOrigins.join(", ")}]; denied [${denied.join(", ")}]; not in allowed_peers [${notAllowed.join(", ")}]`, linksEv));

  const exactMatch = !bundle.frontAgent || !network ? "SKIPPED" : bundle.frontAgent && agentNames.includes(bundle.frontAgent) ? "PASS" : "FAIL";
  results.push(result("MP-P006", exactMatch,
    `Requested front network/agent "${bundle.frontAgent ?? "(none)"}" ${exactMatch === "PASS" ? "found exactly" : "not found"}`, [...manifestEv, ...networkEv]));

  // -- Publication ----------------------------------------------------------
  const contentType = manifestArtifact?.http.contentType ?? "";
  results.push(result("MP-B001", !manifestArtifact ? "SKIPPED" : /application\/json/i.test(contentType) ? "PASS" : "WARNING",
    `Content-Type: ${contentType || "(absent)"}`, manifestEv));

  results.push(result("MP-B002", networkArtifact && networkArtifact.http.status >= 200 && networkArtifact.http.status < 300 ? "PASS" : "FAIL",
    networkArtifact ? `HTTP ${networkArtifact.http.status} at ${networkArtifact.url}` : "No network URL resolved", networkEv));

  const corsFailing = bundle.cors.filter((c) => !c.crossOriginReadable);
  results.push(result("MP-B003", bundle.cors.length === 0 ? "SKIPPED" : corsFailing.length ? "FAIL" : "PASS",
    corsFailing.length ? `Cross-origin reads blocked for: ${corsFailing.map((c) => c.url).join(", ")}` : `All ${bundle.cors.length} public artifact responses permit cross-origin reads`,
    bundle.evidence.filter((e) => e.kind === "http").slice(0, 5)));

  const oversized = bundle.artifacts.filter((a) => a.http.byteLength > config.maxResponseBytes);
  results.push(result("MP-B004", oversized.length ? "FAIL" : "PASS",
    oversized.length ? `Oversized artifacts: ${oversized.map((a) => a.url).join(", ")}` : `All artifacts within ${config.maxResponseBytes} byte limit`,
    []));

  const httpProduction = bundle.targetUrl.startsWith("http://") && !isLocalOrigin(bundle.origin);
  results.push(result("MP-B005", httpProduction ? "FAIL" : "PASS",
    httpProduction ? "Target uses HTTP on a non-local host" : `Scheme ${new URL(bundle.targetUrl).protocol} (local fixtures allow HTTP)`, []));

  const redirectOffenders = bundle.artifacts.filter((a) => a.http.redirectChain.some((url) => {
    const v = validateUrl(url, config);
    return !v.isAllowed;
  }));
  results.push(result("MP-B006", redirectOffenders.length ? "FAIL" : "PASS",
    redirectOffenders.length ? `Redirect chain left the allowed target policy: ${redirectOffenders.map((a) => a.url).join(", ")}` : "All redirect hops stayed within the allowed target policy", []));

  return results;
}

function isLocalOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch { return false; }
}

export function allCatalogIds(): string[] {
  return CHECK_CATALOG.map((c) => c.check_id);
}

export function isPrivate(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return isIP(host) ? isPrivateAddress(host) : false;
  } catch { return false; }
}

export function summarizeChecks(checks: CheckResult[]) {
  const count = (status: CheckStatus) => checks.filter((c) => c.status === status).length;
  const executed = checks.filter((c) => c.status === "PASS" || c.status === "FAIL" || c.status === "WARNING");
  const pass = count("PASS");
  return {
    total: checks.length,
    pass,
    fail: count("FAIL"),
    warning: count("WARNING"),
    skipped: count("SKIPPED"),
    inconclusive: count("INCONCLUSIVE"),
    executedPassRate: executed.length ? Math.round((pass / executed.length) * 1000) / 10 : null,
  };
}
