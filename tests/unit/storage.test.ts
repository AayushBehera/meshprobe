import { describe, it, expect } from "vitest";
import { MemoryScanStorage } from "../../backend/src/storage/memory.js";
import { createScanStorage } from "../../backend/src/storage/index.js";

const record: any = {
  id: "scan_test", targetUrl: "https://example.com", origin: "https://example.com",
  profile: "passive", status: "completed", progress: 100, stage: "complete",
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
  authorized: false, checks: [{ status: "PASS", severity: "low" }], security: [],
  summary: { total:1, pass:1, fail:0, warning:0, skipped:0, inconclusive:0, executedPassRate:100 }, redactions: 0,
};

describe("scan storage adapters", () => {
  it("memory adapter stores and lists records", async () => {
    const s = new MemoryScanStorage();
    await s.init();
    await s.create(record);
    expect((await s.get("scan_test"))?.id).toBe("scan_test");
    expect((await s.list(10)).length).toBe(1);
    expect((await s.stats()).scans).toBe(1);
  });

  it("factory falls back to memory when DATABASE_URL missing", async () => {
    const s = await createScanStorage(undefined);
    expect(s.kind).toBe("memory");
  });

  it("factory falls back to memory when pg unavailable/bad url", async () => {
    const s = await createScanStorage("postgresql://bad:bad@127.0.0.1:1/bad?sslmode=disable");
    expect(s.kind).toBe("memory"); // pg optional dep not installed in this env; fallback expected
  });
});
