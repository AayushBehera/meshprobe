import type { ScanRecord } from "../../../core/src/index.js";

export interface ScanStorage {
  kind: "memory" | "postgres";
  init(): Promise<void>;
  close(): Promise<void>;
  create(record: ScanRecord): Promise<void>;
  update(record: ScanRecord): Promise<void>;
  get(id: string): Promise<ScanRecord | undefined>;
  list(limit: number): Promise<ScanRecord[]>;
  stats(): Promise<Record<string, number>>;
}
