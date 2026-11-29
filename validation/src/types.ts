// Validation module types (Node.js)

import type { AgentManifest, AgentNetwork } from "../../frontend/src/types/discovery.js";
import type { TestResult } from "../../frontend/src/types/validation.js";

export interface ValidationOptions {
  timeoutMs?: number;
  verbose?: boolean;
  strict?: boolean;
}

export interface ValidatorConfig {
  checkManifest: boolean;
  checkNetwork: boolean;
  checkSecurity: boolean;
  checkInteroperability: boolean;
  checkRuntime: boolean;
}

export interface ValidationResult {
  passed: boolean;
  errors: string[];
  warnings: string[];
  tests: TestResult[];
}

export interface ManifestValidationResult extends ValidationResult {
  manifest: AgentManifest;
  manifestUrl: string;
  manifestHttp: any;
}

export interface NetworkValidationResult extends ValidationResult {
  network: AgentNetwork;
  networkUrl: string;
  networkHttp: any;
}

export interface SecurityValidationResult extends ValidationResult {
  corsHeadersValid: boolean;
  corsEnabled: boolean;
  httpsValid: boolean;
  slyDataPolicy: "DENY_BY_DEFAULT" | "ALLOWED_WITH_EXPLICIT_RULES" | "VIOLATION";
  apiKeysExposed: boolean;
  privateContextLeaked: boolean;
}

export interface InteroperabilityValidationResult extends ValidationResult {
  peersAllowed: boolean;
  peerPolicy: string;
  crossOriginAccess: boolean;
  consentFlowValid: boolean;
}

export interface TestMetadata {
  testId: string;
  name: string;
  category: "manifest" | "network" | "security" | "interoperability" | "runtime";
  severity: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
  description: string;
  expected: string;
}

export interface ValidationResultWithMetadata {
  testId: string;
  name: string;
  category: "manifest" | "network" | "security" | "interoperability" | "runtime";
  severity: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
  status: "PASS" | "FAIL" | "WARNING" | "INCONCLUSIVE";
  expected: string;
  actual: string;
  evidence: string;
  remediation?: string;
  timestamp: string;
}

export interface SuiteResult {
  suiteId: string;
  name: string;
  description: string;
  tests: ValidationResultWithMetadata[];
  passed: boolean;
}

export interface ValidationReport {
  reportId: string;
  targetUrl: string;
  targetOrigin: string;
  executedAt: string;
  durationMs: number;
  suites: SuiteResult[];
  summary: {
    total: number;
    pass: number;
    fail: number;
    warning: number;
    inconclusive: number;
  };
  complianceScore?: number;
  criticalFailures: string[];
}

export interface ValidatorResult {
  success: boolean;
  report: ValidationReport;
  errors: string[];
  warnings: string[];
}