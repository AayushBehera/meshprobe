/** Public API of the MeshProbe deterministic engine. */

export * from "./types.js";
export * from "./config.js";
export * from "./catalog.js";
export * from "./url-safety.js";
export * from "./safe-fetch.js";
export * from "./evidence.js";
export * from "./discovery.js";
export * from "./validation.js";
export * from "./security.js";
export * from "./report.js";

import { validateDiscovery, summarizeChecks } from "./validation.js";
import { runSecuritySuite, createSecurityMaterials } from "./security.js";
import { EvidenceStore } from "./evidence.js";
import type {
  CheckResult, CheckStatus, DiscoveryBundle, EngineConfig, SecurityFinding,
} from "./types.js";
import { SPEC_PROFILE } from "./types.js";
import { getCatalogEntry } from "./catalog.js";

export interface DeterministicOutcome {
  checks: CheckResult[];
  security: SecurityFinding[];
  redactions: number;
}

/** Run all deterministic checks over an already-completed discovery bundle. */
export function runDeterministic(
  bundle: DiscoveryBundle,
  config: EngineConfig,
  evidence: EvidenceStore,
  materials?: ReturnType<typeof createSecurityMaterials>
): DeterministicOutcome {
  const checks = validateDiscovery(bundle, config);
  const securityMaterials = materials ?? createSecurityMaterials();
  const security = runSecuritySuite({
    bundle, config, evidence,
    canary: securityMaterials.canary,
    privateFields: securityMaterials.privateFields,
  });

  for (const finding of security) {
    const entry = getCatalogEntry(finding.finding_id);
    checks.push({
      check_id: finding.finding_id,
      check_name: finding.test_name,
      category: "security",
      spec_profile: SPEC_PROFILE,
      spec_section: entry?.spec_section ?? "5 Cross Cutting Security and Privacy Requirements",
      description: finding.test_name,
      expected_behavior: "Evidence-backed observation with stated limitations",
      actual_observation: finding.actual_observation,
      status: finding.status as CheckStatus,
      severity: finding.severity,
      evidence: finding.evidence,
      remediation: finding.remediation,
      limitation: finding.limitations,
    });
  }

  return { checks, security, redactions: evidence.redactions };
}

export { summarizeChecks };
