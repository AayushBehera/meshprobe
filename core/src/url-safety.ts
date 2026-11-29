/** URL and address safety — the single source of truth for SSRF policy. */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { EngineConfig } from "./types.js";

export interface UrlSafetyResult {
  isValid: boolean;
  isAllowed: boolean;
  scheme: string;
  hostname: string;
  origin: string;
  reason?: string;
  isPrivateIP?: boolean;
  isLoopback?: boolean;
  isMetadataEndpoint?: boolean;
  allowlisted?: boolean;
}

function normalizeHost(hostname: string): string {
  let host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  // Strip surrounding brackets used for IPv6 in URLs.
  host = host.replace(/^\[/, "").replace(/\]$/, "");
  return host;
}

/** Convert an IPv6 string to a 16-byte array (supports compressed notation). */
function ipv6Bytes(input: string): number[] | null {
  let host = input.toLowerCase().split("%")[0];
  if (host.startsWith("::ffff:")) host = host.slice(7);
  if (host.includes(".")) {
    const parts = host.split(":");
    const last = parts[parts.length - 1];
    const v4 = ipv4Bytes(last);
    if (!v4) return null;
    host = [...parts.slice(0, -1), ((v4[0] << 8) | v4[1]).toString(16), ((v4[2] << 8) | v4[3]).toString(16)].join(":");
  }
  const halves = host.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").map((p) => parseInt(p, 16)) : [];
  const right = halves[1] ? halves[1].split(":").map((p) => parseInt(p, 16)) : [];
  if ([...left, ...right].some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) return null;
  const missing = halves.length === 2 ? 8 - left.length - right.length : 0;
  if (halves.length === 2 && missing < 0) return null;
  const words = halves.length === 2 ? [...left, ...Array(missing).fill(0), ...right] : left;
  if (words.length !== 8) return null;
  const bytes: number[] = [];
  for (const w of words) bytes.push(w >> 8, w & 0xff);
  return bytes;
}

function ipv4Bytes(input: string): number[] | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

/** True when the address is not globally routable. */
export function isPrivateAddress(input: string): boolean {
  const host = normalizeHost(input);
  const v4 = ipv4Bytes(host);
  if (v4) {
    const [a, b] = v4;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 192 && b === 0) return true; // IETF protocol assignments
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 224 || a === 225 || a === 226 || a === 227 || a === 228 || a === 229 || a === 230 || a === 231) return true;
    if (a >= 240) return true; // reserved
    if (a === 198 && b === 51) return true; // documentation
    if (a === 203 && b === 0 && v4[2] === 113) return true; // documentation
    return false;
  }
  if (host.includes(":")) {
    const bytes = ipv6Bytes(host);
    if (!bytes) return true; // unparseable IPv6 is rejected
    if (bytes.slice(0, 2).every((n) => n === 0) && bytes[2] === 0 && bytes[3] === 0 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 1) return true; // ::1
    if (bytes.every((n) => n === 0)) return true; // ::
    if ((bytes[0] & 0xfe) === 0xfc) return true; // fc00::/7 ULA
    if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) return true; // fe80::/10 link-local
    if (bytes[0] === 0x20 && bytes[1] === 0x01 && bytes[2] === 0x0d && bytes[3] === 0xb8) return true; // documentation
    // IPv4-mapped addresses were rewritten above and handled as IPv4 by callers.
    return false;
  }
  return false;
}

export function isLoopbackHost(host: string): boolean {
  const h = normalizeHost(host);
  return h === "localhost" || h === "localhost.localdomain" || h === "local" || h === "internal" || h === "::1" || (ipv4Bytes(h)?.[0] === 127);
}

export function isMetadataHost(host: string): boolean {
  const h = normalizeHost(host);
  return h === "metadata.google.internal" || h === "metadata" || h.startsWith("169.254.");
}

/** Validate a URL against the engine policy. No network access. */
export function validateUrl(url: string, config?: Partial<EngineConfig>): UrlSafetyResult {
  const allowlist = config?.allowLocalOrigins ?? [];
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    return {
      isValid: false, isAllowed: false, scheme: "", hostname: "", origin: "",
      reason: `Invalid URL format: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const scheme = parsed.protocol;
  const hostname = normalizeHost(parsed.hostname);
  const origin = parsed.origin;

  if (allowlist.some((entry) => normalizeHost(new URL(entry).origin) === normalizeHost(origin) || entry.replace(/\/$/, "") === origin)) {
    return { isValid: true, isAllowed: true, scheme, hostname, origin, allowlisted: true };
  }

  if (scheme !== "http:" && scheme !== "https:") {
    return { isValid: true, isAllowed: false, scheme, hostname, origin, reason: `Scheme not allowed: ${scheme}. Only HTTP and HTTPS are permitted.` };
  }
  if (isMetadataHost(hostname)) {
    return { isValid: true, isAllowed: false, scheme, hostname, origin, isMetadataEndpoint: true, reason: "Access to metadata endpoints is prohibited." };
  }
  if (isLoopbackHost(hostname)) {
    return { isValid: true, isAllowed: false, scheme, hostname, origin, isLoopback: true, reason: "Access to loopback addresses is prohibited." };
  }
  if (isIP(hostname) && isPrivateAddress(hostname)) {
    return { isValid: true, isAllowed: false, scheme, hostname, origin, isPrivateIP: true, reason: "Access to private IP addresses is prohibited." };
  }
  return { isValid: true, isAllowed: true, scheme, hostname, origin };
}

/**
 * Resolve a hostname and reject it when ANY resolved address is private.
 * This closes the naive "hostname is not an IP" SSRF hole and mitigates
 * simple DNS rebinding at request time. Full rebinding protection requires
 * egress isolation at the deployment layer (documented as a limitation).
 */
export async function resolveAndCheck(
  url: string,
  config?: Partial<EngineConfig>
): Promise<{ allowed: boolean; reason?: string; addresses: string[] }> {
  const safety = validateUrl(url, config);
  if (!safety.isAllowed) return { allowed: false, reason: safety.reason, addresses: [] };
  if (isIP(safety.hostname)) {
    return { allowed: true, addresses: [safety.hostname] };
  }
  try {
    const records = await lookup(safety.hostname, { all: true });
    const addresses = records.map((r) => r.address);
    if (addresses.length === 0) return { allowed: false, reason: "DNS resolution returned no addresses", addresses };
    const bad = addresses.find((address) => isPrivateAddress(address));
    if (bad) return { allowed: false, reason: `Hostname resolves to a non-public address (${bad})`, addresses };
    return { allowed: true, addresses };
  } catch (error) {
    return { allowed: false, reason: `DNS resolution failed: ${error instanceof Error ? error.message : String(error)}`, addresses: [] };
  }
}

export function defaultEngineConfig(): EngineConfig {
  return {
    allowLocalOrigins: [],
    timeoutMs: 8000,
    maxRedirects: 4,
    maxResponseBytes: 2_000_000,
    maxConcurrentFetches: 4,
    requireHttpsInProduction: true,
  };
}
