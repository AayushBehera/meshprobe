/**
 * MeshProbe shared domain types.
 *
 * This file is the single source of truth for the data exchanged between the
 * deterministic engine, the backend API, the CLI, and the frontend.
 *
 * Conformance target: MVP Profile 0.3 (18 November 2026) of the Cognizant
 * "Minimum Viable Specification for a Worldwide Agentic Web".
 */

export const SPEC_PROFILE = "MVP Profile 0.3 (2026-11-18)" as const;

export type CheckStatus = "PASS" | "FAIL" | "WARNING" | "SKIPPED" | "INCONCLUSIVE";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type CheckCategory = "manifest" | "network" | "peer" | "publication" | "browser" | "security";
export type TestProfile = "passive" | "active" | "full";

export interface EvidenceRef {
  evidence_id: string;
  kind: "http" | "artifact" | "browser" | "console" | "network-event" | "screenshot" | "analysis" | "policy";
  summary: string;
  data: unknown;
  captured_at: string;
  redacted?: boolean;
}

export interface CheckResult {
  check_id: string;
  check_name: string;
  category: CheckCategory;
  spec_profile: typeof SPEC_PROFILE;
  spec_section: string;
  description: string;
  expected_behavior: string;
  actual_observation: string;
  status: CheckStatus;
  severity: Severity;
  evidence: EvidenceRef[];
  remediation?: string;
  limitation?: string;
}

export interface SecurityFinding {
  finding_id: string;
  test_name: string;
  severity: Severity;
  actual_observation: string;
  impact: string;
  evidence: EvidenceRef[];
  remediation: string;
  limitations: string;
  status: CheckStatus;
}

export interface HttpObservation {
  url: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  redirected: boolean;
  redirectChain: string[];
  contentType?: string;
  byteLength: number;
  durationMs: number;
  error?: string;
}

export interface ArtifactRecord {
  role: "manifest" | "network" | "links" | "runtime" | "peer-manifest" | "peer-network";
  url: string;
  http: HttpObservation;
  parsed?: unknown;
  parseError?: string;
}

export interface AgentInventoryItem {
  name: string;
  description: string;
  instructions?: string;
  canCall: string[];
  isFront: boolean;
}

export interface ToolInventoryItem {
  name: string;
  type: "agent" | "website" | "mcp" | "site-action" | "unknown";
  description: string;
  declaredSchema: boolean;
}

export interface PeerReference {
  name: string;
  url: string;
  resolved: boolean;
  source: "links.json" | "network" | "manifest" | "runtime-binding";
  note?: string;
}

export interface CorsObservation {
  url: string;
  allowOrigin?: string;
  allowMethods?: string;
  allowHeaders?: string;
  crossOriginReadable: boolean;
}

export interface DiscoveryBundle {
  targetUrl: string;
  origin: string;
  siteBase: string;
  discoveredAt: string;
  durationMs: number;
  artifacts: ArtifactRecord[];
  manifest?: Record<string, unknown>;
  network?: Record<string, unknown>;
  links?: Record<string, unknown>;
  networkNames: string[];
  frontAgent?: string;
  agents: AgentInventoryItem[];
  tools: ToolInventoryItem[];
  peers: PeerReference[];
  cors: CorsObservation[];
  router?: Record<string, unknown>;
  peerPolicy?: Record<string, unknown>;
  errors: string[];
  warnings: string[];
  evidence: EvidenceRef[];
}

export interface InteropCaseResult {
  case_id: string;
  name: string;
  status: CheckStatus;
  expected_behavior: string;
  actual_observation: string;
  originPair?: { caller: string; peer: string };
  requestOutcomes: Array<{ url: string; status?: number; failed?: boolean; error?: string }>;
  consoleEvents: Array<{ type: string; text: string }>;
  screenshot?: string;
  evidence: EvidenceRef[];
  remediation?: string;
  limitation?: string;
}

export interface InteropBundle {
  executedAt: string;
  browser: string;
  callerOrigin: string;
  peerOrigins: string[];
  consentEvents: Array<{ event: "required" | "granted" | "denied"; origin: string; purpose: string }>;
  cases: InteropCaseResult[];
}

export interface ScanSummary {
  total: number;
  pass: number;
  fail: number;
  warning: number;
  skipped: number;
  inconclusive: number;
  /** Pass rate over executed checks only (PASS+FAIL+WARNING). SKIPPED and INCONCLUSIVE are shown separately. */
  executedPassRate: number | null;
}

export type ScanStatus = "queued" | "running" | "completed" | "failed";

export interface ScanRecord {
  id: string;
  targetUrl: string;
  origin: string;
  profile: TestProfile;
  status: ScanStatus;
  progress: number;
  stage: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  authorized: boolean;
  error?: string;
  discovery?: DiscoveryBundle;
  checks: CheckResult[];
  security: SecurityFinding[];
  interop?: InteropBundle;
  summary: ScanSummary;
  redactions: number;
}

export interface ReportDocument {
  schema: "meshprobe-report/v1";
  generatedAt: string;
  tool: { name: string; version: string; profile: typeof SPEC_PROFILE };
  scan: {
    id: string;
    targetUrl: string;
    origin: string;
    profile: TestProfile;
    status: ScanStatus;
    createdAt: string;
    completedAt?: string;
    authorized: boolean;
  };
  summary: ScanSummary;
  terminology: {
    resultLabel: "MeshProbe Profile Compatibility Result";
    certificationClaim: false;
    statuses: Record<CheckStatus, string>;
  };
  discovery?: DiscoveryBundle;
  checks: CheckResult[];
  security: SecurityFinding[];
  interoperability?: InteropBundle;
  evidence: EvidenceRef[];
  limitations: string[];
}

export interface EngineConfig {
  /** Local/private origins explicitly allowed for development fixtures. */
  allowLocalOrigins: string[];
  timeoutMs: number;
  maxRedirects: number;
  maxResponseBytes: number;
  maxConcurrentFetches: number;
  requireHttpsInProduction: boolean;
}
