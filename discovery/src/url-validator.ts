/**
 * Backwards-compatible URL validator facade.
 *
 * The SSRF policy itself lives in `core/src/url-safety.ts` so that the engine,
 * backend and CLI all use exactly the same rules. This class preserves the
 * Phase 1 API and its 11 unit tests.
 */

import { validateUrl as coreValidate, defaultEngineConfig } from "../../core/src/url-safety.js";
import type { EngineConfig } from "../../core/src/types.js";

export class URLValidator {
  private readonly allowedSchemes: string[];
  private readonly blockedHostnames: Set<string>;
  private readonly blockedIPs: string[];
  private readonly config: Partial<EngineConfig>;

  constructor(config?: {
    allowedSchemes?: string[];
    blockedHostnames?: string[];
    blockedIPs?: string[];
    allowLocalOrigins?: string[];
  }) {
    this.allowedSchemes = config?.allowedSchemes ?? ["http:", "https:"];
    this.blockedHostnames = new Set(config?.blockedHostnames ?? []);
    this.blockedIPs = config?.blockedIPs ?? [];
    this.config = {
      ...defaultEngineConfig(),
      allowLocalOrigins: config?.allowLocalOrigins ?? [],
    };
  }

  validate(url: string): {
    isValid: boolean;
    isAllowed: boolean;
    scheme: string;
    hostname: string;
    reason?: string;
    isPrivateIP?: boolean;
    isLoopback?: boolean;
    isMetadataEndpoint?: boolean;
  } {
    const result = coreValidate(url, this.config);
    const base = {
      isValid: result.isValid,
      isAllowed: result.isAllowed,
      scheme: result.scheme,
      hostname: result.hostname,
      reason: result.reason,
      isPrivateIP: result.isPrivateIP,
      isLoopback: result.isLoopback,
      isMetadataEndpoint: result.isMetadataEndpoint,
    };
    if (!result.isAllowed || !result.isValid) return base;

    if (!this.allowedSchemes.includes(result.scheme)) {
      return { ...base, isAllowed: false, reason: `Scheme not allowed: ${result.scheme}. Only HTTP and HTTPS are permitted.` };
    }
    if (this.blockedHostnames.has(result.hostname.toLowerCase())) {
      return { ...base, isAllowed: false, reason: `Access to ${result.hostname} is blocked.` };
    }
    if (this.blockedIPs.includes(result.hostname)) {
      return { ...base, isAllowed: false, reason: `Access to ${result.hostname} is blocked.` };
    }
    return base;
  }

  isSafe(url: string): boolean {
    const result = this.validate(url);
    return result.isValid && result.isAllowed;
  }
}
