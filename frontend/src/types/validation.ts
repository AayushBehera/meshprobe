// Validation module types

export type ValidationStatus = "PASS" | "FAIL" | "WARNING" | "INCONCLUSIVE";

export interface TestResult {
  testId: string;
  name: string;
  description: string;
  category: "manifest" | "network" | "security" | "interoperability" | "runtime";
  status: ValidationStatus;
  expected: string;
  actual: string;
  evidence: string;
  remediation?: string;
  severity?: "info" | "warning" | "error" | "critical";
  timestamp: string;
}

export interface TestSuite {
  suiteId: string;
  name: string;
  description: string;
  tests: TestResult[];
}

export interface ValidationReport {
  reportId: string;
  targetUrl: string;
  targetOrigin: string;
  executedAt: string;
  durationMs: number;
  suites: TestSuite[];
  summary: {
    total: number;
    pass: number;
    fail: number;
    warning: number;
    inconclusive: number;
  };
  complianceScore?: number;
}

export interface ValidationError {
  message: string;
  location?: string;
  suggestion?: string;
}

export interface ValidationResultWithMetadata extends TestResult {
  metadata: {
    manifestFound: boolean;
    networkFound: boolean;
    corsHeadersValid: boolean;
    httpsValid: boolean;
    manifestErrors: string[];
    networkErrors: string[];
  };
}

export interface ValidationOptions {
  checkManifest: boolean;
  checkNetwork: boolean;
  checkSecurity: boolean;
  checkInteroperability: boolean;
  checkRuntime: boolean;
  verbose: boolean;
}