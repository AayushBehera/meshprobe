import type { ScanRecord } from "../../../core/src/index.js";
import type { ScanStorage } from "./types.js";

export class MemoryScanStorage implements ScanStorage {
  kind: "memory" = "memory";
  private readonly records = new Map<string, ScanRecord>();
  async init() {}
  async close() {}
  async create(record: ScanRecord) { this.records.set(record.id, structuredClone(record)); }
  async update(record: ScanRecord) { this.records.set(record.id, structuredClone(record)); }
  async get(id: string) { const r = this.records.get(id); return r ? structuredClone(r) : undefined; }
  async list(limit: number) { return [...this.records.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,limit).map(r=>structuredClone(r)); }
  async stats() {
    const all = [...this.records.values()];
    const completed = all.filter(r=>r.status==="completed");
    const checks = completed.flatMap(r=>r.checks);
    return { scans: all.length, completed: completed.length, running: all.filter(r=>r.status==="running"||r.status==="queued").length, failed: all.filter(r=>r.status==="failed").length, checksExecuted: checks.length, failedChecks: checks.filter(c=>c.status==="FAIL").length, criticalFindings: checks.filter(c=>c.status==="FAIL" && (c.severity==="critical"||c.severity==="high")).length };
  }
}
