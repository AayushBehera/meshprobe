/** HTTP client for the MeshProbe API. No hardcoded results. */

import type {
  AssistantExplanation, CheckResult, InteropBundle, ScanListItem, ScanRecord,
} from "../types/scan.js";

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await response.text();
  let body: unknown;
  try { body = JSON.parse(text); } catch { body = { error: text.slice(0, 300) }; }
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body ? String((body as { error: unknown }).error) : `HTTP ${response.status}`;
    throw new Error(message);
  }
  return body as T;
}

export const api = {
  health: () => json<{ ok: boolean; service: string; specProfile: string; stats: Record<string, number> }>("/api/health"),
  scans: () => json<{ scans: ScanListItem[] }>("/api/scans"),
  scan: (id: string) => json<ScanRecord>(`/api/scans/${encodeURIComponent(id)}`),
  results: (id: string) => json<{ checks: CheckResult[]; security: ScanRecord["security"]; interop?: InteropBundle }>(`/api/scans/${encodeURIComponent(id)}/results`),
  createScan: (input: { url: string; profile: string; authorized: boolean }) =>
    json<{ id: string; status: string; stage: string; progress: number }>("/api/scans", {
      method: "POST", body: JSON.stringify(input),
    }),
  explain: (scanId: string, checkId: string) =>
    json<AssistantExplanation>("/api/assistant/explain", {
      method: "POST", body: JSON.stringify({ scanId, checkId }),
    }),
  reportUrl: (id: string, format: "json" | "html") => `${BASE}/api/scans/${encodeURIComponent(id)}/report?format=${format}`,
  catalog: () => json<{ version: string; specProfile: string; checks: CheckResult[] }>("/api/catalog"),
};
