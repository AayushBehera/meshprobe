/**
 * Production discovery of an Open Agentic Website.
 *
 * Follows MVP Profile 0.3 section 3.2 (peer URL -> site base -> manifest ->
 * exact network name -> resolved definition) and section 3.3 (links.json).
 */

import { createHash } from "node:crypto";
import { SafeHttpClient } from "./safe-fetch.js";
import { EvidenceStore } from "./evidence.js";
import { validateUrl } from "./url-safety.js";
import type {
  AgentInventoryItem, ArtifactRecord, CorsObservation, DiscoveryBundle,
  EngineConfig, EvidenceRef, PeerReference, ToolInventoryItem,
} from "./types.js";

export interface DiscoveryInput {
  targetUrl: string;
  config: EngineConfig;
  evidence: EvidenceStore;
  fetchImpl?: typeof fetch;
  /** Origin of the caller, used to judge CORS observability. */
  callerOrigin?: string;
}

function candidateBases(targetUrl: string): string[] {
  const url = new URL(targetUrl);
  const path = url.pathname.replace(/\/+$/, "");
  const bases = new Set<string>();
  const segments = path.split("/").filter(Boolean);
  if (segments.length > 0) {
    bases.add(`${url.origin}/${segments.slice(0, -1).join("/")}`.replace(/\/$/, ""));
  }
  bases.add(url.origin);
  if (segments.length > 0) bases.add(`${url.origin}/${segments.join("/")}`);
  return [...bases];
}

function digest(body: string): string {
  return createHash("sha256").update(body).digest("hex").slice(0, 16);
}

export async function discoverAgentSite(input: DiscoveryInput): Promise<DiscoveryBundle> {
  const start = Date.now();
  const client = new SafeHttpClient({ config: input.config, fetchImpl: input.fetchImpl });
  const store = input.evidence;
  const artifacts: ArtifactRecord[] = [];
  const cors: CorsObservation[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const callerOrigin = input.callerOrigin ?? "https://meshprobe.local";

  const targetSafety = validateUrl(input.targetUrl, input.config);
  if (!targetSafety.isAllowed) {
    const bundle: DiscoveryBundle = {
      targetUrl: input.targetUrl, origin: "", siteBase: "", discoveredAt: new Date().toISOString(),
      durationMs: Date.now() - start, artifacts, networkNames: [], agents: [], tools: [], peers: [],
      cors, errors: [targetSafety.reason ?? "Target URL rejected"], warnings, evidence: store.all(),
    };
    return bundle;
  }

  const origin = new URL(input.targetUrl).origin;
  let siteBase = origin;
  let manifestArtifact: ArtifactRecord | undefined;
  let manifest: Record<string, unknown> | undefined;

  for (const base of candidateBases(input.targetUrl)) {
    const url = `${base}/agent-manifest.json`;
    const result = await client.fetch(url);
    artifacts.push({
      role: "manifest", url, http: result.observation,
      parsed: undefined, parseError: result.observation.error,
    });
    cors.push(observeCors(url, result.observation.headers, callerOrigin));
    store.add("http", `GET ${url}`, {
      url, status: result.observation.status, headers: result.observation.headers,
      redirectChain: result.observation.redirectChain, sha256_prefix: digest(result.body),
      bodyPreview: result.body.slice(0, 1200),
    });
    if (result.observation.status >= 200 && result.observation.status < 300) {
      try {
        const parsed = JSON.parse(result.body);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Array.isArray(parsed.networks)) {
          manifest = parsed;
          siteBase = base;
          manifestArtifact = artifacts[artifacts.length - 1];
          manifestArtifact.parsed = parsed;
          break;
        }
        errors.push(`${url}: JSON object has no networks array`);
      } catch (error) {
        errors.push(`${url}: invalid manifest JSON (${error instanceof Error ? error.message : String(error)})`);
      }
    } else if (result.observation.error) {
      errors.push(`${url}: ${result.observation.error}`);
    } else {
      errors.push(`${url}: HTTP ${result.observation.status}`);
    }
  }

  // Optional discovery metadata is recorded but never used as an execution path (spec 3.3).
  const wellKnownUrl = `${siteBase}/.well-known/nsdeploy.json`;
  const wellKnown = await client.fetch(wellKnownUrl);
  store.add("http", `GET ${wellKnownUrl} (optional discovery metadata)`, {
    url: wellKnownUrl, status: wellKnown.observation.status,
    sha256_prefix: digest(wellKnown.body), bodyPreview: wellKnown.body.slice(0, 600),
  });

  let network: Record<string, unknown> | undefined;
  let networkArtifact: ArtifactRecord | undefined;
  let networkUrl: string | undefined;
  let frontAgent: string | undefined;
  const networkNames: string[] = [];

  if (manifest) {
    const declarations = manifest.networks as Array<Record<string, unknown>>;
    for (const declaration of declarations) {
      if (typeof declaration.name === "string") networkNames.push(declaration.name);
    }
    const first = declarations[0];
    if (first && typeof first.front_man === "string") frontAgent = first.front_man;
    const hocon = first?.hocon;
    if (typeof hocon === "string" && hocon) {
      networkUrl = resolveArtifactUrl(siteBase, hocon);
      const result = await client.fetch(networkUrl);
      let parsed: Record<string, unknown> | undefined;
      let parseError: string | undefined;
      if (result.observation.status >= 200 && result.observation.status < 300 && result.body) {
        try {
          const value = JSON.parse(result.body);
          if (value && typeof value === "object" && !Array.isArray(value)) parsed = value;
          else parseError = "Resolved network definition is not a JSON object";
        } catch (error) {
          parseError = `Network definition is not resolved JSON: ${error instanceof Error ? error.message : String(error)}`;
        }
      } else {
        parseError = result.observation.error ?? `HTTP ${result.observation.status}`;
      }
      networkArtifact = {
        role: "network", url: networkUrl, http: result.observation, parsed, parseError,
      };
      artifacts.push(networkArtifact);
      cors.push(observeCors(networkUrl, result.observation.headers, callerOrigin));
      store.add("http", `GET ${networkUrl}`, {
        url: networkUrl, status: result.observation.status, headers: result.observation.headers,
        redirectChain: result.observation.redirectChain, sha256_prefix: digest(result.body),
        bodyPreview: result.body.slice(0, 2500), parseError,
      });
      network = parsed;
      if (parseError) errors.push(`Network definition: ${parseError}`);
    } else {
      errors.push("Manifest has no usable hocon network reference");
    }
  }

  // links.json is optional but is the publisher-owned symbolic binding map.
  let links: Record<string, unknown> | undefined;
  const linksUrl = `${siteBase}/links.json`;
  const linksResult = await client.fetch(linksUrl);
  artifacts.push({ role: "links", url: linksUrl, http: linksResult.observation, parseError: linksResult.observation.error });
  cors.push(observeCors(linksUrl, linksResult.observation.headers, callerOrigin));
  store.add("http", `GET ${linksUrl}`, {
    url: linksUrl, status: linksResult.observation.status, headers: linksResult.observation.headers,
    bodyPreview: linksResult.body.slice(0, 1200), sha256_prefix: digest(linksResult.body),
  });
  if (linksResult.observation.status === 200) {
    try {
      links = JSON.parse(linksResult.body) as Record<string, unknown>;
    } catch {
      warnings.push("links.json is not valid JSON; symbolic peer names cannot be resolved");
    }
  } else if (linksResult.observation.status !== 404) {
    warnings.push(`links.json returned HTTP ${linksResult.observation.status}`);
  }

  const agents = extractAgents(network, frontAgent);
  const tools = extractTools(network);
  const peers = extractPeers(manifest, network, links, agents.map((a) => a.name));

  store.add("analysis", "Discovered inventory", {
    networkNames, frontAgent, agents, tools, peers,
    cors: cors.map((c) => ({ url: c.url, allowOrigin: c.allowOrigin })),
  });

  return {
    targetUrl: input.targetUrl,
    origin,
    siteBase,
    discoveredAt: new Date().toISOString(),
    durationMs: Date.now() - start,
    artifacts,
    manifest,
    network,
    links,
    networkNames,
    frontAgent,
    agents,
    tools,
    peers,
    cors,
    router: (manifest?.llm_router as Record<string, unknown>) ?? undefined,
    peerPolicy: (manifest?.peer_policy as Record<string, unknown>) ?? undefined,
    errors,
    warnings,
    evidence: store.all(),
  };
}

export function resolveArtifactUrl(base: string, reference: string): string {
  if (/^https?:\/\//i.test(reference)) return reference;
  if (reference.startsWith("/")) return `${new URL(base).origin}${reference}`;
  return `${base.replace(/\/$/, "")}/${reference.replace(/^\.\//, "")}`;
}

function observeCors(url: string, headers: Record<string, string>, callerOrigin: string): CorsObservation {
  const allowOrigin = headers["access-control-allow-origin"];
  return {
    url,
    allowOrigin,
    allowMethods: headers["access-control-allow-methods"],
    allowHeaders: headers["access-control-allow-headers"],
    crossOriginReadable: !!allowOrigin && (allowOrigin === "*" || allowOrigin.includes(callerOrigin)),
  };
}

function extractAgents(network: Record<string, unknown> | undefined, front: string | undefined): AgentInventoryItem[] {
  if (!network || !Array.isArray(network.tools)) return [];
  return (network.tools as Array<Record<string, any>>)
    .filter((tool) => typeof tool.name === "string")
    .map((tool) => ({
      name: tool.name as string,
      description: typeof tool.function?.description === "string" ? tool.function.description : "",
      instructions: typeof tool.instructions === "string" ? tool.instructions.slice(0, 500) : undefined,
      canCall: extractRefs(tool.tools),
      isFront: tool.name === front,
    }));
}

function extractTools(network: Record<string, unknown> | undefined): ToolInventoryItem[] {
  if (!network || !Array.isArray(network.tools)) return [];
  return (network.tools as Array<Record<string, any>>)
    .filter((tool) => typeof tool.name === "string")
    .map((tool) => {
      const name = tool.name as string;
      const type: ToolInventoryItem["type"] = name.startsWith("mcp_") ? "mcp" :
        name.startsWith("website_") ? "website" : "agent";
      return {
        name,
        type,
        description: typeof tool.function?.description === "string" ? tool.function.description : "",
        declaredSchema: !!(tool.function?.parameters && typeof tool.function.parameters === "object"),
      };
    });
}

function extractRefs(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === "string") return item;
    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      return typeof obj.url === "string" ? obj.url : "(mcp descriptor)";
    }
    return "(unknown)";
  });
}

function extractPeers(
  manifest: Record<string, unknown> | undefined,
  network: Record<string, unknown> | undefined,
  links: Record<string, unknown> | undefined,
  internalAgentNames: string[]
): PeerReference[] {
  const peers: PeerReference[] = [];
  const map = (links?.networks ?? {}) as Record<string, Record<string, string>>;
  const labels = (network?.link_labels ?? {}) as Record<string, string>;
  const seen = new Set<string>();

  const add = (name: string, url: string | undefined, source: PeerReference["source"], note?: string) => {
    const key = `${name}:${url ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    peers.push({ name, url: url ?? "", resolved: !!url && /^https?:\/\//i.test(url), source, note });
  };

  const linking = manifest?.linking as Record<string, unknown> | undefined;
  const imports = Array.isArray(linking?.imports) ? linking!.imports as Array<Record<string, unknown>> : [];
  for (const entry of imports) {
    if (typeof entry.url === "string" && /^https?:\/\//i.test(entry.url)) {
      add(typeof entry.network === "string" ? entry.network : "(import)", entry.url, "links.json", "declared peer import");
    }
  }

  const exports = linking?.exports;
  if (Array.isArray(exports)) {
    for (const entry of exports as Array<Record<string, any>>) {
      const name = typeof entry.network === "string" ? entry.network : "(export)";
      const raw = typeof entry.url === "string" ? entry.url : undefined;
      const resolved = raw && !/^https?:\/\//i.test(raw)
        ? map[name]?.[raw] ?? labels[raw] ?? undefined
        : raw;
      add(name, resolved, "links.json", raw && resolved !== raw ? `symbolic: ${raw}` : undefined);
    }
  }

  if (network && Array.isArray(network.tools)) {
    for (const tool of network.tools as Array<Record<string, any>>) {
      for (const ref of extractRefs(tool.tools)) {
        if (!/^https?:\/\//i.test(ref)) {
          // Internal agents and runtime-registered same-origin site actions are
          // not peer networks.
          if (internalAgentNames.includes(ref) || ref.startsWith("website_")) continue;
          add(ref, map[networkNamesOf(network)]?.[ref] ?? labels[ref], "network", "symbolic reference");
        } else if (ref !== tool.name) {
          const name = ref.split("/").filter(Boolean).pop() ?? ref;
          add(name, ref, "network");
        }
      }
    }
  }
  return peers;
}

function networkNamesOf(network: Record<string, unknown>): string {
  const description = (network.metadata as Record<string, unknown> | undefined)?.description;
  return typeof description === "string" ? description.slice(0, 32) : "";
}

export function evidenceForHttp(store: EvidenceStore, observation: { url: string }): EvidenceRef {
  return store.add("http", `HTTP observation ${observation.url}`, observation);
}
