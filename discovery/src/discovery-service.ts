// Discovery service orchestrator

import { ManifestDiscoverer } from "./manifest-discoverer.js";
import { NetworkResolver } from "./network-resolver.js";
import type {
  DiscoveryConfig,
  DiscoveryOptions,
  DiscoveryResult,
} from "./types.js";

export class DiscoveryService {
  private readonly manifestDiscoverer: ManifestDiscoverer;
  private readonly networkResolver: NetworkResolver;

  constructor(config?: DiscoveryConfig) {
    this.manifestDiscoverer = new ManifestDiscoverer(config);
    this.networkResolver = new NetworkResolver();
  }

  /**
   * Perform full discovery of an agentic website.
   */
  async discover(url: string, options?: DiscoveryOptions): Promise<DiscoveryResult> {
    // Step 1: Discover manifest
    const result = await this.manifestDiscoverer.discover(url, options);

    if (!result.manifest) {
      return result;
    }

    // Step 2: Resolve and validate network
    if (result.networkHttp && result.networkUrl) {
      const resolved = this.networkResolver.resolve(result.networkUrl, result.networkHttp);
      if (resolved.resolved && resolved.network) {
        result.network = resolved.network;
        if (result.errors) {
          result.errors = result.errors.filter(e => !e.includes("Parse error"));
        }
      } else {
        result.warnings.push(...resolved.validationErrors);
        result.warnings.push(...resolved.validationWarnings);
      }
    }

    // Step 3: Validate manifest structure (if we have a manifest)
    if (result.manifest) {
      const manifestErrors = this.validateManifest(result.manifest);
      result.warnings.push(...manifestErrors);
    }

    return result;
  }

  /**
   * Validate manifest structure.
   */
  validateManifest(manifest: any): string[] {
    const warnings: string[] = [];

    if (!manifest?.networks || !Array.isArray(manifest.networks)) {
      warnings.push("Invalid manifest: missing 'networks' array");
      return warnings;
    }

    for (const network of manifest.networks) {
      if (!network.name) {
        warnings.push(`Network missing 'name' field`);
      }
      if (!network.front_man) {
        warnings.push(`Network '${network.name}' missing 'front_man' field`);
      }
      if (!network.hocon) {
        warnings.push(`Network '${network.name}' missing 'hocon' field`);
      }
      if (network.tags?.includes("demo") && !network.tags?.includes("agentified-website")) {
        warnings.push(`Network '${network.name}' may be a demo, not a production website`);
      }
    }

    return warnings;
  }

  /**
   * Check if an agentic website is compatible with the Open Agentic Web spec.
   */
  async checkCompatibility(url: string, options?: DiscoveryOptions): Promise<{
    compatible: boolean;
    issues: string[];
    recommendations: string[];
  }> {
    const result = await this.discover(url, options);

    const issues: string[] = [];
    const recommendations: string[] = [];

    if (!result.manifest) {
      issues.push("Manifest not found");
      recommendations.push("Ensure agent-manifest.json is accessible at the expected location");
    }

    if (!result.isHttps) {
      issues.push("Site not using HTTPS");
      recommendations.push("Use HTTPS in production for security");
    }

    if (!result.corsEnabled) {
      issues.push("CORS not enabled for public agent files");
      recommendations.push("Add 'Access-Control-Allow-Origin: *' header to agent-manifest.json and .network.json responses");
    }

    if (result.errors.length > 0) {
      issues.push(...result.errors);
      recommendations.push("Fix validation errors in agent network definition");
    }

    if (result.warnings.length > 0) {
      issues.push(...result.warnings);
      recommendations.push("Review and address warnings in agent network definition");
    }

    return {
      compatible: issues.length === 0,
      issues,
      recommendations,
    };
  }
}