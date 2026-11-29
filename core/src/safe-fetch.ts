/**
 * Hardened HTTP client for public agent artifacts and fixture testing.
 *
 * Controls: scheme restriction, DNS pre-validation, redirect revalidation,
 * response-size ceiling, timeout, and a global concurrency semaphore.
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { EngineConfig, HttpObservation } from "./types.js";
import { defaultEngineConfig, isPrivateAddress, validateUrl } from "./url-safety.js";

export class Semaphore {
  private active = 0;
  private readonly queue: Array<() => void> = [];

  constructor(private readonly max: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      this.queue.shift()?.();
    }
  }
}

export interface SafeFetchResult {
  observation: HttpObservation;
  body: string;
  finalUrl: string;
}

export interface FetchPolicy {
  config: EngineConfig;
  /** Injectable fetch for unit tests; production uses global fetch. */
  fetchImpl?: typeof fetch;
}

export class SafeHttpClient {
  private readonly semaphore: Semaphore;
  private readonly config: EngineConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(policy?: Partial<FetchPolicy>) {
    this.config = { ...defaultEngineConfig(), ...policy?.config };
    this.semaphore = new Semaphore(this.config.maxConcurrentFetches);
    this.fetchImpl = policy?.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  async fetch(url: string): Promise<SafeFetchResult> {
    return this.semaphore.run(() => this.fetchInternal(url));
  }

  private async fetchInternal(url: string): Promise<SafeFetchResult> {
    const start = Date.now();
    const redirectChain: string[] = [];
    let currentUrl = url;

    for (let hop = 0; hop <= this.config.maxRedirects; hop += 1) {
      const safety = validateUrl(currentUrl, this.config);
      if (!safety.isAllowed) {
        return this.error(url, currentUrl, start, redirectChain, safety.reason ?? "URL rejected", redirectChain.length > 0);
      }
      const dns = await this.checkDns(safety.hostname, safety.allowlisted === true);
      if (!dns.allowed) {
        return this.error(url, currentUrl, start, redirectChain, dns.reason ?? "DNS policy rejected", redirectChain.length > 0);
      }

      let response: Response;
      try {
        response = await this.fetchImpl(currentUrl, {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(this.config.timeoutMs),
          headers: { Accept: "application/json, text/plain, */*" },
        });
      } catch (error) {
        return this.error(url, currentUrl, start, redirectChain, error instanceof Error ? error.message : String(error), redirectChain.length > 0);
      }

      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          return this.error(url, currentUrl, start, redirectChain, "Redirect without Location header", true);
        }
        if (redirectChain.length >= this.config.maxRedirects) {
          return this.error(url, currentUrl, start, redirectChain, `Too many redirects (max ${this.config.maxRedirects})`, true);
        }
        const next = new URL(location, currentUrl).href;
        // A redirect to a different origin is explicitly treated as a new destination.
        redirectChain.push(currentUrl);
        currentUrl = next;
        continue;
      }

      const { body, truncated } = await this.readBody(response);
      if (truncated) {
        return this.error(url, currentUrl, start, redirectChain, `Response exceeded ${this.config.maxResponseBytes} bytes`, redirectChain.length > 0);
      }
      const observation: HttpObservation = {
        url: currentUrl,
        status: response.status,
        statusText: response.statusText,
        headers,
        redirected: redirectChain.length > 0,
        redirectChain,
        contentType: headers["content-type"],
        byteLength: Buffer.byteLength(body, "utf8"),
        durationMs: Date.now() - start,
      };
      return { observation, body, finalUrl: currentUrl };
    }

    return this.error(url, currentUrl, start, redirectChain, "Redirect loop", true);
  }

  private async checkDns(hostname: string, allowlisted: boolean): Promise<{ allowed: boolean; reason?: string }> {
    if (allowlisted) {
      // Explicitly allowlisted development origins (fixtures on loopback) are
      // permitted after URL validation. All other fetches still resolve DNS.
      try { await lookup(hostname, { all: true }); } catch { /* record-only */ }
      return { allowed: true };
    }
    if (isIP(hostname)) {
      return isPrivateAddress(hostname)
        ? { allowed: false, reason: `Direct private address ${hostname} rejected` }
        : { allowed: true };
    }
    try {
      const records = await lookup(hostname, { all: true });
      if (records.length === 0) return { allowed: false, reason: "DNS returned no addresses" };
      const bad = records.find((r) => isPrivateAddress(r.address));
      return bad ? { allowed: false, reason: `Hostname resolves to private address ${bad.address}` } : { allowed: true };
    } catch (error) {
      return { allowed: false, reason: `DNS lookup failed: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  private async readBody(response: Response): Promise<{ body: string; truncated: boolean }> {
    if (!response.body) return { body: "", truncated: false };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let body = "";
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > this.config.maxResponseBytes) {
        await reader.cancel();
        return { body, truncated: true };
      }
      body += decoder.decode(value, { stream: true });
    }
    return { body, truncated: false };
  }

  private error(
    requestedUrl: string,
    finalUrl: string,
    start: number,
    redirectChain: string[],
    error: string,
    redirected: boolean
  ): SafeFetchResult {
    return {
      body: "",
      finalUrl,
      observation: {
        url: finalUrl,
        status: 0,
        statusText: "Request failed",
        headers: {},
        redirected,
        redirectChain,
        byteLength: 0,
        durationMs: Date.now() - start,
        error,
      },
    };
  }
}
