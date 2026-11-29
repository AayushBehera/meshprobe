import { MemoryScanStorage } from "./memory.js";
import { PostgresScanStorage } from "./postgres.js";
import type { ScanStorage } from "./types.js";

export type { ScanStorage } from "./types.js";

export async function createScanStorage(databaseUrl?: string): Promise<ScanStorage> {
  if (!databaseUrl) {
    const mem = new MemoryScanStorage();
    await mem.init();
    console.log("[meshprobe] scan storage: memory (non-durable)");
    return mem;
  }
  try {
    const pg = new PostgresScanStorage(databaseUrl);
    await pg.init();
    console.log("[meshprobe] scan storage: postgres");
    return pg;
  } catch (err) {
    console.warn("[meshprobe] DATABASE_URL configured but Postgres unavailable; falling back to memory.", err instanceof Error ? err.message : String(err));
    const mem = new MemoryScanStorage();
    await mem.init();
    return mem;
  }
}
