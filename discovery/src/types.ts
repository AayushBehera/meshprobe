// Discovery module types (Node.js)

import type { AgentManifest, AgentNetwork, Agent } from "../../frontend/src/types/discovery.js";

export interface DiscoveryConfig {
  timeoutMs: number;
  maxRedirects: number;
  allowedSchemes: string[];
  blockedHostnames: string[];
  blockedIPs: string[];
  requireCORS: boolean;
  /** Exact origins allowed for local development fixtures (never set in public mode). */
  allowLocalOrigins?: string[];
  /** Expected CORS allow-origin value when not wildcard. */
  callerOrigin?: string;
  maxResponseBytes?: number;
}

export interface DiscoveryOptions {
  timeoutMs?: number;
  maxRedirects?: number;
  checkCORS?: boolean;
  validateNetwork?: boolean;
  verbose?: boolean;
}

export interface DiscoveryResult {
  url: string;
  manifestUrl: string;
  manifest?: AgentManifest;
  manifestHttp?: HttpResponse;
  networkUrl?: string;
  network?: AgentNetwork;
  networkHttp?: HttpResponse;
  origin: string;
  isHttps: boolean;
  corsEnabled: boolean;
  corsHeaders?: {
    "access-control-allow-origin"?: string;
    "access-control-allow-methods"?: string;
    "access-control-allow-headers"?: string;
  };
  agents: AgentInfo[];
  peers: PeerInfo[];
  tools: ToolInfo[];
  errors: string[];
  warnings: string[];
  discoveredAt: string;
  discoveryTimeMs: number;
  validationErrors?: string[];
}

export interface HttpResponse {
  url: string;
  statusCode: number;
  statusText: string;
  headers: Record<string, string>;
  redirected: boolean;
  redirectChain?: string[];
  body?: string;
  error?: string;
}

export interface AgentInfo {
  name: string;
  description: string;
  canCall: string[];
}

export interface PeerInfo {
  url: string;
  label?: string;
  allowed: boolean;
  reason?: string;
}

export interface ToolInfo {
  name: string;
  type: "agent" | "website" | "mcp";
  description: string;
}

export interface ManifestDiscoveryResult {
  manifestUrl: string;
  manifest: AgentManifest;
  http: HttpResponse;
}

export interface NetworkDiscoveryResult {
  networkUrl: string;
  network: AgentNetwork;
  http: HttpResponse;
}

export interface ValidationResult {
  passed: boolean;
  errors: string[];
  warnings: string[];
}

// SSRF protection types
export interface IPRange {
  start: number;
  end: number;
}

export interface DomainCheckResult {
  isSafe: boolean;
  reason?: string;
  resolvedIPs?: string[];
}

export interface URLValidationResult {
  isValid: boolean;
  isAllowed: boolean;
  scheme: string;
  hostname: string;
  reason?: string;
  isPrivateIP?: boolean;
  isLoopback?: boolean;
  isMetadataEndpoint?: boolean;
}