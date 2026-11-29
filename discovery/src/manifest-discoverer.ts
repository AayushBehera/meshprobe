// Agent manifest discovery

import { URLValidator } from "./url-validator.js";
import type {
  DiscoveryConfig,
  DiscoveryOptions,
  DiscoveryResult,
  ManifestDiscoveryResult,
  HttpResponse,
} from "./types.js";

export class ManifestDiscoverer {
  private readonly validator: URLValidator;
  private readonly timeoutMs: number;
  private readonly maxRedirects: number;
  private readonly maxResponseBytes: number;
  private readonly callerOrigin?: string;

  constructor(config?: DiscoveryConfig) {
    this.validator = new URLValidator({
      allowedSchemes: config?.allowedSchemes,
      blockedHostnames: config?.blockedHostnames,
      blockedIPs: config?.blockedIPs,
      allowLocalOrigins: config?.allowLocalOrigins,
    });
    this.timeoutMs = config?.timeoutMs ?? 10000;
    this.maxRedirects = config?.maxRedirects ?? 5;
    this.maxResponseBytes = config?.maxResponseBytes ?? 2 * 1024 * 1024;
    this.callerOrigin = config?.callerOrigin;
  }

  /**
   * Discover agent manifest from a website URL.
   * Tries multiple discovery paths and returns the first successful result.
   */
  async discover(url: string, options?: DiscoveryOptions): Promise<DiscoveryResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate URL
    const urlValidation = this.validator.validate(url);
    if (!urlValidation.isAllowed) {
      return {
        url,
        manifestUrl: "",
        origin: "",
        isHttps: false,
        corsEnabled: false,
        agents: [],
        peers: [],
        tools: [],
        errors: [
          urlValidation.reason ?? "URL validation failed",
          ...errors,
        ],
        warnings,
        discoveredAt: new Date().toISOString(),
        discoveryTimeMs: Date.now() - startTime,
      };
    }

    const parsedUrl = new URL(url);
    const origin = parsedUrl.origin;
    const manifestUrls = [
      `${origin}/agent-manifest.json`,
      `${origin}/.well-known/nsdeploy.json`,
      `${origin}/.well-known/agent-manifest.json`,
    ];

    // Try each discovery path
    for (const manifestUrl of manifestUrls) {
      const result = await this.tryDiscoverManifest(manifestUrl, options);
      if (result.manifest) {
        // Validate manifest structure
        const validationErrors = this.validateManifest(result.manifest);
        if (validationErrors.length > 0) {
          warnings.push(...validationErrors);
        }

        // Extract agents, peers, tools
        const agents = this.extractAgents(result.manifest, result.network);
        const peers = this.extractPeers(result.manifest);
        const tools = this.extractTools(result.network);

        return {
          url,
          manifestUrl: result.manifestUrl,
          manifest: result.manifest,
          manifestHttp: result.http,
          networkUrl: result.network ? result.networkUrl : undefined,
          network: result.network,
          networkHttp: result.network ? result.networkHttp : undefined,
          origin,
          isHttps: parsedUrl.protocol === "https:",
          corsEnabled: this.checkCORS(result.http),
          corsHeaders: result.http?.headers,
          agents,
          peers,
          tools,
          errors: [...errors],
          warnings: [...warnings],
          discoveredAt: new Date().toISOString(),
          discoveryTimeMs: Date.now() - startTime,
        };
      } else if (result.http?.statusCode === 404) {
        errors.push(`Manifest not found at ${result.manifestUrl}`);
      } else if (result.http?.statusCode) {
        errors.push(`Failed to fetch manifest from ${result.manifestUrl}: HTTP ${result.http.statusCode}`);
      } else {
        errors.push(`Failed to fetch manifest from ${result.manifestUrl}: ${result.http?.error ?? "Unknown error"}`);
      }
    }

    // All discovery attempts failed
    return {
      url,
      manifestUrl: "",
      origin,
      isHttps: parsedUrl.protocol === "https:",
      corsEnabled: false,
      agents: [],
      peers: [],
      tools: [],
      errors: [...errors],
      warnings: [...warnings],
      discoveredAt: new Date().toISOString(),
      discoveryTimeMs: Date.now() - startTime,
    };
  }

  private async tryDiscoverManifest(
    manifestUrl: string,
    options?: DiscoveryOptions
  ): Promise<{ manifestUrl: string; manifest?: any; network?: any; http?: HttpResponse }> {
    const result: {
      manifestUrl: string;
      manifest?: any;
      network?: any;
      http?: HttpResponse;
    } = { manifestUrl };

    try {
      const httpResult = await this.fetchWithRedirects(manifestUrl, options?.maxRedirects ?? this.maxRedirects);
      result.http = httpResult;

      if (httpResult.statusCode >= 200 && httpResult.statusCode < 300 && httpResult.body) {
        result.manifest = JSON.parse(httpResult.body);

        if (result.manifest?.networks?.[0]) {
          // Try to fetch the network definition
          const hoconPath = result.manifest.networks[0].hocon;
          if (hoconPath) {
            const networkUrl = this.resolveNetworkUrl(manifestUrl, hoconPath);
            const networkResult = await this.fetchWithRedirects(networkUrl, options?.maxRedirects ?? this.maxRedirects);
            result.networkUrl = networkUrl;
            result.networkHttp = networkResult;

            if (networkResult.statusCode >= 200 && networkResult.statusCode < 300 && networkResult.body) {
              // Try to parse as JSON first, then HOCON
              try {
                result.network = JSON.parse(networkResult.body);
              } catch {
                // HOCON parsing would go here in a full implementation
                // For MVP, we note that it's HOCON format
                result.network = {
                  rawHocon: networkResult.body,
                  _parseError: "HOCON parsing not implemented in MVP",
                };
              }
            }
          }
        }
      }

      return result;
    } catch (error) {
      result.http = {
        url: manifestUrl,
        statusCode: 0,
        statusText: "Network error",
        headers: {},
        redirected: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
      return result;
    }
  }

  private resolveNetworkUrl(manifestUrl: string, hoconPath: string): string {
    const manifestUrlObj = new URL(manifestUrl);
    const basePath = manifestUrlObj.origin + manifestUrlObj.pathname.replace(/\/[^/]*$/, "/");

    if (hoconPath.startsWith("/")) {
      return manifestUrlObj.origin + hoconPath;
    } else if (hoconPath.startsWith("http://") || hoconPath.startsWith("https://")) {
      return hoconPath;
    } else {
      return basePath + hoconPath;
    }
  }

  private validateManifest(manifest: any): string[] {
    const errors: string[] = [];

    if (!manifest) {
      errors.push("Manifest is null or undefined");
      return errors;
    }

    if (!manifest.networks || !Array.isArray(manifest.networks)) {
      errors.push("Manifest must contain 'networks' array");
    } else if (manifest.networks.length === 0) {
      errors.push("Manifest 'networks' array is empty");
    } else {
      for (const network of manifest.networks) {
        if (!network.name) {
          errors.push("Network missing 'name' field");
        }
        if (!network.front_man) {
          errors.push(`Network '${network.name}' missing 'front_man' field`);
        }
        if (!network.hocon) {
          errors.push(`Network '${network.name}' missing 'hocon' field`);
        }
      }
    }

    return errors;
  }

  private extractAgents(manifest: any, network?: any): Array<{ name: string; description: string; canCall: string[] }> {
    const agents: Array<{ name: string; description: string; canCall: string[] }> = [];

    if (network?.tools && Array.isArray(network.tools)) {
      for (const tool of network.tools) {
        if (tool.name) {
          agents.push({
            name: tool.name,
            description: tool.function?.description ?? "No description",
            canCall: (tool.tools ?? []).map((t: any) => typeof t === "string" ? t : t.url ?? "unknown"),
          });
        }
      }
    }

    return agents;
  }

  private extractPeers(manifest: any): Array<{ url: string; label?: string; allowed: boolean }> {
    const peers: Array<{ url: string; label?: string; allowed: boolean }> = [];

    const linkLabels = manifest?.linking?.exports ?? [];
    for (const link of linkLabels) {
      if (link.url) {
        peers.push({
          url: link.url,
          label: link.aliases?.[0],
          allowed: true,
        });
      }
    }

    return peers;
  }

  private extractTools(network?: any): Array<{ name: string; type: "agent" | "website" | "mcp"; description: string }> {
    const tools: Array<{ name: string; type: "agent" | "website" | "mcp"; description: string }> = [];

    if (network?.tools && Array.isArray(network.tools)) {
      for (const tool of network.tools) {
        if (tool.name) {
          const type: "agent" | "website" | "mcp" =
            tool.name.startsWith("website_") ? "website" :
            tool.name.startsWith("mcp_") ? "mcp" : "agent";
          tools.push({
            name: tool.name,
            type,
            description: tool.function?.description ?? "No description",
          });
        }
      }
    }

    return tools;
  }

  private async fetchWithRedirects(
    url: string,
    maxRedirects: number = 5
  ): Promise<HttpResponse> {
    let currentUrl = url;
    let redirected = false;
    const redirectChain: string[] = [];

    for (let i = 0; i <= maxRedirects; i++) {
      // Validate every hop, not just the user-supplied URL (redirect-based SSRF).
      // DNS-aware, bounded fetching is provided by core/src/safe-fetch.ts for the
      // production engine. Here we re-apply the synchronous policy to each hop.
      const validation = this.validator.validate(currentUrl);
      if (!validation.isAllowed) {
        return {
          url: currentUrl, statusCode: 0, statusText: "Blocked", headers: {}, redirected,
          redirectChain: redirected ? redirectChain : undefined,
          error: validation.reason ?? "URL blocked by SSRF policy",
        };
      }
      try {
        const response = await fetch(currentUrl, {
          method: "GET",
          headers: { "Accept": "application/json, text/plain, */*" },
          redirect: "manual", // handle redirects ourselves so each target is revalidated
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        const headers: Record<string, string> = {};
        for (const [key, value] of response.headers.entries()) {
          headers[key.toLowerCase()] = value;
        }

        const body = await response.text();
        if (body.length > this.maxResponseBytes) {
          return {
            url: currentUrl, statusCode: 0, statusText: "Response too large", headers, redirected,
            error: `Response exceeded ${this.maxResponseBytes} bytes`,
          };
        }

        if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
          const nextUrl = new URL(response.headers.get("location")!, currentUrl).href;
          if (nextUrl !== currentUrl) {
            if (i === maxRedirects) {
              return {
                url: nextUrl, statusCode: 0, statusText: "Too many redirects", headers, redirected: true,
                redirectChain: [...redirectChain, currentUrl],
                error: `Too many redirects (max: ${maxRedirects})`,
              };
            }
            redirected = true;
            redirectChain.push(currentUrl);
            currentUrl = nextUrl;
            continue;
          }
        }

        return {
          url: currentUrl,
          statusCode: response.status,
          statusText: response.statusText,
          headers,
          redirected,
          redirectChain: redirected ? redirectChain : undefined,
          body,
        };
      } catch (error) {
        return {
          url: currentUrl,
          statusCode: 0,
          statusText: "Network error",
          headers: {},
          redirected,
          redirectChain: redirected ? redirectChain : undefined,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }

    return {
      url: currentUrl, statusCode: 0, statusText: "Too many redirects", headers: {}, redirected: true,
      redirectChain, error: `Too many redirects (max: ${maxRedirects})`,
    };
  }

  private checkCORS(httpResponse?: HttpResponse): boolean {
    if (!httpResponse) return false;
    const allowOrigin = httpResponse.headers["access-control-allow-origin"];
    if (!allowOrigin) return false;
    return allowOrigin === '*' || Boolean(this.callerOrigin && allowOrigin === this.callerOrigin);
  }
}