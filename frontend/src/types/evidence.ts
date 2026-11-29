// Evidence module types

export interface EvidenceRecord {
  executionId: string;
  testId: string;
  timestamp: string;
  level: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
  type: string;
  message: string;
  details?: Record<string, any>;
}

export interface HTTPTransaction {
  url: string;
  method: string;
  statusCode: number;
  statusText: string;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  requestBody?: string;
  responseBody?: string;
  timestamp: string;
  durationMs: number;
  redirected: boolean;
  redirectChain?: string[];
}

export interface BrowserConsoleLog {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR" | "DEBUG";
  message: string;
  source?: string;
  line?: number;
  column?: number;
}

export interface BrowserNetworkLog {
  request: HTTPTransaction;
  response: HTTPTransaction;
  timestamp: string;
}

export interface TestEvidence {
  testId: string;
  expectedBehavior: string;
  observedBehavior: string;
  httpTransactions: HTTPTransaction[];
  browserLogs: BrowserConsoleLog[];
  browserNetwork: BrowserNetworkLog[];
  consoleOutput: string[];
  screenshotUrl?: string;
  traceId: string;
  evidenceFiles: string[];
}

export interface ExecutionTrace {
  traceId: string;
  startTime: string;
  endTime?: string;
  targetUrl: string;
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  steps: TraceStep[];
  evidence: TestEvidence[];
}

export interface TraceStep {
  stepId: string;
  name: string;
  description: string;
  timestamp: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  result?: any;
  error?: string;
  evidence?: string[];
}

export interface ReportFormat {
  format: "json" | "html" | "markdown";
  options?: Record<string, any>;
}

export interface ReportDownload {
  format: "json" | "html";
  content: string;
  contentType: string;
  fileName: string;
}