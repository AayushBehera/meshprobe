/** Environment-driven engine configuration shared by API and CLI. */

import { defaultEngineConfig } from "./url-safety.js";
import type { EngineConfig } from "./types.js";

function parseLocalOrigins(raw: string | undefined, isProd: boolean): string[] {
  if (raw !== undefined) {
    const v = raw.trim().toLowerCase();
    if (v === "" || v === "false" || v === "0" || v === "no") return [];
    if (v === "true") return isProd ? [] : parseLocalOrigins(undefined, false); // never enable implicit allowlist in prod
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
  }
  if (isProd) return [];
  return [
    "http://127.0.0.1:4011", "http://127.0.0.1:4012", "http://127.0.0.1:4013", "http://127.0.0.1:4014",
    "http://127.0.0.1:4101", "http://127.0.0.1:4102", "http://127.0.0.1:4103", "http://127.0.0.1:4104",
    "http://localhost:4101", "http://localhost:4102", "http://localhost:4103", "http://localhost:4104",
  ];
}

export function engineConfig(): EngineConfig {
  const isProd = process.env.NODE_ENV === "production";
  const base = defaultEngineConfig();
  return {
    ...base,
    allowLocalOrigins: parseLocalOrigins(process.env.MESHPROBE_ALLOW_LOCAL_ORIGINS, isProd),
    timeoutMs: Number(process.env.MESHPROBE_TIMEOUT_MS ?? base.timeoutMs),
    maxRedirects: Number(process.env.MESHPROBE_MAX_REDIRECTS ?? base.maxRedirects),
    maxResponseBytes: Number(process.env.MESHPROBE_MAX_BYTES ?? base.maxResponseBytes),
    requireHttpsInProduction: isProd,
  };
}
