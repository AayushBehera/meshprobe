/** Frontend-facing view of the deterministic engine's data model. */

export type CheckStatus = "PASS" | "FAIL" | "WARNING" | "SKIPPED" | "INCONCLUSIVE";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type TestProfile = "passive" | "active" | "full";

export interface EvidenceRef {
  evidence_id: string;
  kind: string;
  summary: string;
  data: unknown;
  captured_at: string;
  redacted?: boolean;
}

export interface CheckResult {
  check_id: string;
  check_name: string;
  category: string;
  spec_profile: string;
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
  status: CheckStatus;
  actual_observation: string;
  impact: string;
  evidence: EvidenceRef[];
  remediation: string;
  limitations: string;
}

export interface ScanSummary {
  total: number;
  pass: number;
  fail: number;
  warning: number;
  skipped: number;
  inconclusive: number;
  executedPassRate: number | null;
}

export interface ScanListItem {
  id: string;
  targetUrl: string;
  profile: TestProfile;
  status: string;
  progress: number;
  stage: string;
  createdAt: string;
  summary: ScanSummary;
}

export interface ScanRecord extends ScanListItem {
  origin: string;
  updatedAt: string;
  completedAt?: string;
  authorized: boolean;
  error?: string;
  discovery?: DiscoveryBundle;
  checks: CheckResult[];
  security: SecurityFinding[];
  interop?: InteropBundle;
  redactions: number;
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
  role: string;
  url: string;
  http: HttpObservation;
  parsed?: unknown;
  parseError?: string;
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
  agents: Array<{ name: string; description: string; canCall: string[]; isFront: boolean }>;
  tools: Array<{ name: string; type: string; description: string; declaredSchema: boolean }>;
  peers: Array<{ name: string; url: string; resolved: boolean; source: string; note?: string }>;
  cors: Array<{ url: string; allowOrigin?: string; crossOriginReadable: boolean }>;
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

export interface AssistantExplanation {
  scanId: string;
  targetUrl: string;
  grounded: boolean;
  explanation: string;
  remedy: string;
  evidence: EvidenceRef[];
  relatedFailures: Array<{ check_id: string; check_name: string; actual_observation: string }>;
  disclosure: string;
}
