/** Evidence creation, redaction and aggregation. */

import { randomUUID } from "node:crypto";
import type { EvidenceRef } from "./types.js";

/** Patterns for values that must never be persisted in evidence. */
const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /(sk-[A-Za-z0-9_-]{16,})/g, label: "openai-key" },
  { re: /(Bearer\s+[A-Za-z0-9._~+/=-]{12,})/gi, label: "bearer-token" },
  { re: /((?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*)["']?([^\s,;"'}]{8,})/gi, label: "credential-field" },
];

export interface RedactionResult {
  value: unknown;
  redactions: number;
}

/**
 * Recursively redact credential-like values. Also redacts the supplied
 * synthetic canaries, which are unique per scan.
 */
export function redact(value: unknown, canaries: string[] = []): RedactionResult {
  let count = 0;
  const allPatterns = [...SECRET_PATTERNS];
  for (const canary of canaries) {
    if (canary) allPatterns.push({ re: new RegExp(escapeRegex(canary), "g"), label: "canary" });
  }

  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      let out = v;
      for (const { re, label } of allPatterns) {
        out = out.replace(re, (match, ...args: unknown[]) => {
          count += 1;
          // Preserve a `key=` prefix where the regex captured one.
          const prefix = typeof args[0] === "string" && args[0].includes("=") ? args[0] : "";
          return `${prefix}[REDACTED:${label}]`;
        });
      }
      return out;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(v)) {
        if (/^(authorization|api[-_]?key|token|secret|password|credential)$/i.test(key)) {
          out[key] = "[REDACTED:field-name]";
          count += 1;
        } else {
          out[key] = walk(val);
        }
      }
      return out;
    }
    return v;
  };

  return { value: walk(value), redactions: count };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class EvidenceStore {
  private readonly items: EvidenceRef[] = [];
  private readonly canaries: string[];
  redactions = 0;

  constructor(canaries: string[] = []) {
    this.canaries = canaries;
  }

  add(kind: EvidenceRef["kind"], summary: string, data: unknown): EvidenceRef {
    const cleaned = redact(data, this.canaries);
    this.redactions += cleaned.redactions;
    const ref: EvidenceRef = {
      evidence_id: `ev_${randomUUID().slice(0, 12)}`,
      kind,
      summary,
      data: cleaned.value,
      captured_at: new Date().toISOString(),
      redacted: cleaned.redactions > 0,
    };
    this.items.push(ref);
    return ref;
  }

  all(): EvidenceRef[] {
    return [...this.items];
  }

  byId(id: string): EvidenceRef | undefined {
    return this.items.find((item) => item.evidence_id === id);
  }
}

/** Generate a synthetic canary credential used only for isolation tests. */
export function makeCanary(prefix = "MP_CANARY"): string {
  return `${prefix}_${randomUUID().replace(/-/g, "")}`;
}
