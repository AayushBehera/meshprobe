/** In-memory scan store and deterministic scan job runner. */

import { randomUUID } from "node:crypto";
import {
  createSecurityMaterials, discoverAgentSite, engineConfig, EvidenceStore,
  runDeterministic, Semaphore, summarizeChecks,
  type CheckResult, type ScanRecord, type TestProfile,
} from "../../core/src/index.js";
import { defaultChromiumLibs, runInteropSuite } from "../../interoperability/src/browser-tests.js";

export interface ScanRequest {
  url: string;
  profile: TestProfile;
  authorized: boolean;
}

export { engineConfig };

const MAX_RECORDS = 40;
const MAX_AGE_MS = 1000 * 60 * 60 * 2;

export class ScanStore {
  private readonly records = new Map<string, ScanRecord>();
  private readonly runner = new Semaphore(2);

  create(request: ScanRequest): ScanRecord {
    this.cleanup();
    const now = new Date().toISOString();
    const origin = this.safeOrigin(request.url);
    const record: ScanRecord = {
      id: `scan_${randomUUID().slice(0, 12)}`,
      targetUrl: request.url,
      origin,
      profile: request.profile,
      status: "queued",
      progress: 0,
      stage: "queued",
      createdAt: now,
      updatedAt: now,
      authorized: request.authorized,
      checks: [],
      security: [],
      summary: { total: 0, pass: 0, fail: 0, warning: 0, skipped: 0, inconclusive: 0, executedPassRate: null },
      redactions: 0,
    };
    this.records.set(record.id, record);
    void this.run(record);
    return record;
  }

  get(id: string): ScanRecord | undefined { return this.records.get(id); }

  list(limit = 10): ScanRecord[] {
    return [...this.records.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  stats() {
    const all = [...this.records.values()];
    const completed = all.filter((r) => r.status === "completed");
    const checks = completed.flatMap((r) => r.checks);
    return {
      scans: all.length,
      completed: completed.length,
      running: all.filter((r) => r.status === "running" || r.status === "queued").length,
      failed: all.filter((r) => r.status === "failed").length,
      checksExecuted: checks.length,
      failedChecks: checks.filter((c) => c.status === "FAIL").length,
      criticalFindings: checks.filter((c) => c.status === "FAIL" && (c.severity === "critical" || c.severity === "high")).length,
    };
  }

  private safeOrigin(url: string): string {
    try { return new URL(url).origin; } catch { return ""; }
  }

  private cleanup() {
    const cutoff = Date.now() - MAX_AGE_MS;
    for (const [id, record] of this.records) {
      if (Date.parse(record.createdAt) < cutoff) this.records.delete(id);
    }
    while (this.records.size > MAX_RECORDS) {
      const oldest = [...this.records.entries()].sort((a, b) => a[1].createdAt.localeCompare(b[1].createdAt))[0];
      if (!oldest) break;
      this.records.delete(oldest[0]);
    }
  }

  private async run(record: ScanRecord): Promise<void> {
    await this.runner.run(async () => {
      const config = engineConfig();
      const evidence = new EvidenceStore();
      try {
        this.touch(record, "running", "discovery", 10);
        const discovery = await discoverAgentSite({
          targetUrl: record.targetUrl,
          config,
          evidence,
          callerOrigin: "https://meshprobe.local",
        });
        record.discovery = discovery;
        record.redactions = evidence.redactions;
        this.touch(record, "running", "validation", 45);

        const materials = createSecurityMaterials();
        const deterministic = runDeterministic(discovery, config, evidence, materials);
        record.checks = deterministic.checks;
        record.security = deterministic.security;
        record.redactions = evidence.redactions;
        this.touch(record, "running", "security", 70);

        if ((record.profile === "active" || record.profile === "full") && record.authorized) {
          this.touch(record, "running", "interoperability", 80);
          const callerUrl = process.env.MESHPROBE_FIXTURE_CALLER_URL ?? "http://127.0.0.1:4011/index.html";
          const chromeLibs = defaultChromiumLibs();
          try {
            const interop = await runInteropSuite({
              callerUrl,
              screenshotDir: process.env.MESHPROBE_SCREENSHOT_DIR,
              chromiumLibs: chromeLibs,
            });
            record.interop = interop;
            for (const c of interop.cases) {
              const check: CheckResult = {
                check_id: c.case_id,
                check_name: c.name,
                category: "browser",
                spec_profile: "MVP Profile 0.3 (2026-11-18)",
                spec_section: "3.1 Browser Execution; 3.2 Peer Loading; 5 Security and Privacy",
                description: c.name,
                expected_behavior: c.expected_behavior,
                actual_observation: c.actual_observation,
                status: c.status,
                severity: c.status === "FAIL" ? "high" : "medium",
                evidence: c.evidence,
                remediation: c.remediation,
                limitation: c.limitation,
              };
              record.checks.push(check);
            }
          } catch (error) {
            record.checks.push({
              check_id: "MP-I000", check_name: "Browser interoperability suite", category: "browser",
              spec_profile: "MVP Profile 0.3 (2026-11-18)", spec_section: "3.1 Browser Execution",
              description: "Run real-browser cross-origin cases", expected_behavior: "Suite completes and reports observable outcomes",
              actual_observation: `Suite could not start: ${error instanceof Error ? error.message : String(error)}`,
              status: "INCONCLUSIVE", severity: "high", evidence: [],
              remediation: "Start the fixture server (npm run fixtures:dev) and verify Chromium is installed.",
              limitation: "No browser verdicts were inferred.",
            });
          }
        } else {
          record.checks.push({
            check_id: "MP-I000", check_name: "Browser interoperability suite", category: "browser",
            spec_profile: "MVP Profile 0.3 (2026-11-18)", spec_section: "3.1 Browser Execution",
            description: "Run real-browser cross-origin cases",
            expected_behavior: "Suite completes and reports observable outcomes",
            actual_observation: `Not run: profile=${record.profile}, authorized=${record.authorized}`,
            status: "SKIPPED", severity: "info", evidence: [],
            remediation: "Run an authorized active or full scan to execute browser interoperability cases.",
          });
        }

        record.summary = summarizeChecks(record.checks);
        record.status = "completed";
        record.stage = "complete";
        record.progress = 100;
        record.completedAt = new Date().toISOString();
      } catch (error) {
        record.status = "failed";
        record.error = error instanceof Error ? error.message : String(error);
        record.stage = "failed";
      } finally {
        record.updatedAt = new Date().toISOString();
      }
    });
  }

  private touch(record: ScanRecord, status: ScanRecord["status"], stage: string, progress: number) {
    record.status = status;
    record.stage = stage;
    record.progress = progress;
    record.updatedAt = new Date().toISOString();
  }
}
