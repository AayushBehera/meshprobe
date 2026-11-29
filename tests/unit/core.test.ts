import { describe, expect, it } from "vitest";
import {
  CHECK_CATALOG, EvidenceStore, buildReport, defaultEngineConfig,
  discoverAgentSite, isPrivateAddress, makeCanary, redact,
  reportToHtml, reportToJson, runDeterministic, summarizeChecks,
  validateUrl, type DiscoveryBundle, type EngineConfig,
} from "../../core/src/index.js";

const localConfig: EngineConfig = {
  ...defaultEngineConfig(),
  allowLocalOrigins: ["http://127.0.0.1:4011"],
};

describe("URL safety", () => {
  it("accepts http(s) and rejects other schemes", () => {
    expect(validateUrl("https://example.com/a").isAllowed).toBe(true);
    expect(validateUrl("file:///etc/passwd").isAllowed).toBe(false);
    expect(validateUrl("ftp://example.com/x").isAllowed).toBe(false);
    expect(validateUrl("javascript:alert(1)").isAllowed).toBe(false);
  });

  it("blocks loopback, private, metadata and cloud link-local addresses", () => {
    expect(validateUrl("http://localhost/x").isLoopback).toBe(true);
    expect(validateUrl("http://127.0.0.1/x").isAllowed).toBe(false);
    expect(validateUrl("http://10.0.0.1/x").isAllowed).toBe(false);
    expect(validateUrl("http://172.16.5.4/x").isAllowed).toBe(false);
    expect(validateUrl("http://172.32.0.1/x").isAllowed).toBe(true);
    expect(validateUrl("http://192.168.1.1/x").isAllowed).toBe(false);
    expect(validateUrl("http://169.254.169.254/latest/").isMetadataEndpoint).toBe(true);
    expect(isPrivateAddress("fd00::1")).toBe(true);
    expect(isPrivateAddress("fe80::1")).toBe(true);
  });

  it("allows an explicitly allowlisted local fixture origin", () => {
    const result = validateUrl("http://127.0.0.1:4011/agent-manifest.json", localConfig);
    expect(result.isAllowed).toBe(true);
    expect(result.allowlisted).toBe(true);
  });
});

describe("Evidence redaction", () => {
  it("redacts credential-like values and canaries recursively", () => {
    const canary = makeCanary("MP_UNIT");
    const result = redact({ token: "sk-abcdefghijklmnopqrstuvwxyz", nested: [canary, "safe value"] }, [canary]);
    expect(JSON.stringify(result.value)).not.toContain(canary);
    expect(JSON.stringify(result.value)).not.toContain("sk-abcdefghijklmnopqrstuvwxyz");
    expect(result.redactions).toBeGreaterThan(0);
  });

  it("records redaction counts in the store", () => {
    const store = new EvidenceStore(["MP_UNIT_CANARY"]);
    store.add("analysis", "test", { value: "MP_UNIT_CANARY" });
    expect(store.redactions).toBeGreaterThan(0);
    expect(store.all()[0].data).not.toEqual({ value: "MP_UNIT_CANARY" });
  });
});

function manifestResponse(body: unknown, cors = true): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json",
      ...(cors ? { "access-control-allow-origin": "*" } : {}),
    },
  });
}

const goodManifest = {
  networks: [{ name: "test_network", front_man: "front", hocon: "./test.network.json" }],
  llm_router: { base_url: "https://api.openrouter.ai/api/v1" },
  peer_policy: { mode: "closed", deny_origins: [] },
};
const goodNetwork = {
  metadata: { description: "A test network" },
  max_steps: 5,
  tools: [
    {
      name: "front",
      function: { description: "Front agent", parameters: { type: "object", properties: {} } },
      instructions: "Use only grounded facts.",
      tools: [],
    },
  ],
};

async function fakeFetch(url: string): Promise<Response> {
  if (url.endsWith("agent-manifest.json")) return manifestResponse(goodManifest);
  if (url.endsWith("test.network.json")) return manifestResponse(goodNetwork);
  if (url.endsWith("links.json")) return manifestResponse({ version: 1, networks: { test_network: {} } });
  return new Response("missing", { status: 404 });
}

describe("Discovery and deterministic validation", () => {
  it("discovers a conforming site and reports PASS checks with evidence", async () => {
    const evidence = new EvidenceStore();
    const bundle = await discoverAgentSite({
      targetUrl: "http://127.0.0.1:4011/", config: localConfig, evidence, fetchImpl: fakeFetch as typeof fetch,
    });
    expect(bundle.networkNames).toEqual(["test_network"]);
    expect(bundle.frontAgent).toBe("front");
    expect(bundle.agents).toHaveLength(1);
    const outcome = runDeterministic(bundle, localConfig, evidence);
    const manifestChecks = outcome.checks.filter((c) => c.category === "manifest");
    expect(manifestChecks.length).toBeGreaterThan(5);
    expect(outcome.checks.find((c) => c.check_id === "MP-M001")?.status).toBe("PASS");
    expect(outcome.checks.find((c) => c.check_id === "MP-N001")?.status).toBe("PASS");
    expect(outcome.security.length).toBe(9);
    expect(outcome.checks.every((c) => !!c.spec_section)).toBe(true);
  });

  it("reports FAIL with evidence when the network is invalid", async () => {
    const evidence = new EvidenceStore();
    const brokenFetch = async (url: string) => {
      if (url.endsWith("agent-manifest.json")) return manifestResponse(goodManifest);
      if (url.endsWith("test.network.json")) return manifestResponse({ tools: [{ name: "dup" }, { name: "dup" }] });
      if (url.endsWith("links.json")) return new Response("{}", { status: 200 });
      return new Response("missing", { status: 404 });
    };
    const bundle: DiscoveryBundle = await discoverAgentSite({
      targetUrl: "http://127.0.0.1:4011/", config: localConfig, evidence, fetchImpl: brokenFetch as typeof fetch,
    });
    const outcome = runDeterministic(bundle, localConfig, evidence);
    expect(outcome.checks.find((c) => c.check_id === "MP-N004")?.status).toBe("FAIL");
    expect(outcome.checks.find((c) => c.check_id === "MP-N005")?.status).toBe("FAIL");
  });

  it("never passes a check when the manifest is missing", async () => {
    const evidence = new EvidenceStore();
    const bundle = await discoverAgentSite({
      targetUrl: "http://127.0.0.1:4011/", config: localConfig, evidence,
      fetchImpl: (async () => new Response("missing", { status: 404 })) as typeof fetch,
    });
    const outcome = runDeterministic(bundle, localConfig, evidence);
    expect(outcome.checks.find((c) => c.check_id === "MP-M001")?.status).toBe("FAIL");
    expect(outcome.checks.find((c) => c.check_id === "MP-N001")?.status).toBe("SKIPPED");
  });
});

describe("Catalogue and reports", () => {
  it("maps every implemented check to a specification section", () => {
    expect(CHECK_CATALOG.length).toBeGreaterThan(35);
    for (const entry of CHECK_CATALOG) {
      expect(entry.implemented).toBe(true);
      expect(entry.spec_section.length).toBeGreaterThan(3);
      expect(entry.remediation.length).toBeGreaterThan(5);
    }
  });

  it("excludes skipped and inconclusive checks from the pass rate", () => {
    const summary = summarizeChecks([
      { status: "PASS" }, { status: "PASS" }, { status: "FAIL" }, { status: "SKIPPED" }, { status: "INCONCLUSIVE" },
    ] as any);
    expect(summary.executedPassRate).toBeCloseTo(66.7, 1);
    expect(summary.skipped).toBe(1);
    expect(summary.inconclusive).toBe(1);
  });

  it("generates JSON and HTML reports with the correct terminology", () => {
    const report = buildReport({
      id: "scan_test", targetUrl: "http://127.0.0.1:4011/", origin: "http://127.0.0.1:4011",
      profile: "passive", status: "completed", progress: 100, stage: "complete",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), authorized: false,
      checks: [], security: [], summary: summarizeChecks([]), redactions: 0,
    }, { evidence: [], limitations: ["test limitation"] });
    const json = reportToJson(report);
    expect(JSON.parse(json).terminology.resultLabel).toBe("MeshProbe Profile Compatibility Result");
    expect(JSON.parse(json).terminology.certificationClaim).toBe(false);
    const html = reportToHtml(report);
    expect(html).toContain("MeshProbe Profile Compatibility Result");
    expect(html).toContain("test limitation");
  });
});
