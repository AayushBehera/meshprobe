import type { ScanRecord } from "../../../core/src/index.js";
import type { ScanStorage } from "./types.js";

type PgPool = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>; end: () => Promise<void> };

export class PostgresScanStorage implements ScanStorage {
  kind: "postgres" = "postgres";
  private pool!: PgPool;
  constructor(private readonly databaseUrl: string) {}

  async init() {
    const pg = await import(/* @vite-ignore */ "pg" as string) as any;
    const Pool = (pg.default?.Pool ?? pg.Pool) as any;
    this.pool = new Pool({ connectionString: this.databaseUrl, ssl: this.databaseUrl.includes("sslmode=require") ? { rejectUnauthorized: false } : undefined });
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS meshprobe_scans (
        id TEXT PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL,
        status TEXT NOT NULL,
        target_url TEXT NOT NULL,
        profile TEXT NOT NULL,
        record JSONB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS meshprobe_scans_created_at_idx ON meshprobe_scans(created_at DESC);
    `);
  }
  async close() { await this.pool?.end?.(); }
  async create(record: ScanRecord) { await this.upsert(record); }
  async update(record: ScanRecord) { await this.upsert(record); }
  private async upsert(record: ScanRecord) {
    await this.pool.query(
      `INSERT INTO meshprobe_scans (id, created_at, updated_at, status, target_url, profile, record)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET updated_at=EXCLUDED.updated_at, status=EXCLUDED.status, record=EXCLUDED.record`,
      [record.id, record.createdAt, record.updatedAt, record.status, record.targetUrl, record.profile, JSON.stringify(record)],
    );
  }
  async get(id: string) {
    const r = await this.pool.query(`SELECT record FROM meshprobe_scans WHERE id=$1`, [id]);
    return r.rows[0]?.record as ScanRecord | undefined;
  }
  async list(limit: number) {
    const r = await this.pool.query(`SELECT record FROM meshprobe_scans ORDER BY created_at DESC LIMIT $1`, [limit]);
    return r.rows.map((x: any) => x.record as ScanRecord);
  }
  async stats() {
    const all = await this.pool.query(`SELECT record FROM meshprobe_scans`);
    const records = all.rows.map((x:any)=>x.record as ScanRecord);
    const completed = records.filter(r=>r.status==="completed");
    const checks = completed.flatMap(r=>r.checks);
    return { scans: records.length, completed: completed.length, running: records.filter(r=>r.status==="running"||r.status==="queued").length, failed: records.filter(r=>r.status==="failed").length, checksExecuted: checks.length, failedChecks: checks.filter(c=>c.status==="FAIL").length, criticalFindings: checks.filter(c=>c.status==="FAIL" && (c.severity==="critical"||c.severity==="high")).length };
  }
}
