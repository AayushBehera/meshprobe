import { describe, it, expect } from "vitest";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const workerMod = await import(path.join(root, "fixtures/workers/worker.mjs"));
const worker = workerMod.default;

function makeAssets(dir: string) {
  const base = path.join(root, "fixtures", dir);
  return {
    async fetch(req: Request) {
      const url = new URL(req.url);
      let rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const filePath = path.join(base, rel.replace(/^\/+/, ""));
      try {
        const info = await stat(filePath);
        if (!info.isFile()) return new Response("not found", { status: 404 });
        const body = await readFile(filePath);
        const ext = path.extname(filePath);
        const types: Record<string,string> = { ".html":"text/html; charset=utf-8",".json":"application/json; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml" };
        return new Response(body, { status: 200, headers: { "content-type": types[ext] || "application/octet-stream" } });
      } catch {
        return new Response("not found", { status: 404 });
      }
    }
  };
}

async function call(pathname: string, env: any, init?: RequestInit) {
  const req = new Request(`https://fixture.example${pathname}`, init);
  const res = await worker.fetch(req, env);
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { res, text, json };
}

describe("Workers fixture parity (contract)", () => {
  it("serves health endpoint with CORS", async () => {
    const env = { FIXTURE_PROFILE: "compatible", CORS_ENABLED: "true", NETWORK_CORS: "true", ASSETS: makeAssets("peer1-compatible") };
    const { res, json } = await call("/api/health", env);
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.fixture).toBe("compatible");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("handles OPTIONS preflight", async () => {
    const env = { FIXTURE_PROFILE: "compatible", CORS_ENABLED: "true", ASSETS: makeAssets("peer1-compatible") };
    const { res } = await call("/api/peer-invoke", env, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("serves shared harness.js", async () => {
    const env = { FIXTURE_PROFILE: "compatible", CORS_ENABLED: "true", ASSETS: makeAssets("peer1-compatible") };
    const { res, text } = await call("/harness.js", env);
    expect(res.status).toBe(200);
    expect(text).toContain("MeshProbeFixtures");
    expect(res.headers.get("content-type")).toContain("javascript");
  });

  it("serves manifest asset and name-based network route", async () => {
    const env = { FIXTURE_PROFILE: "compatible", CORS_ENABLED: "true", NETWORK_CORS: "true", ASSETS: makeAssets("peer1-compatible") };
    const m = await call("/agent-manifest.json", env);
    expect(m.res.status).toBe(200);
    expect(m.json.networks[0].name).toBe("compatible_peer");
    const n = await call("/compatible_peer", env);
    expect(n.res.status).toBe(200);
    expect(Array.isArray(n.json.tools)).toBe(true);
  });

  it("suppresses CORS for network when NETWORK_CORS=false", async () => {
    const env = { FIXTURE_PROFILE: "misconfigured", CORS_ENABLED: "true", NETWORK_CORS: "false", ASSETS: makeAssets("peer2-misconfigured") };
    const m = await call("/agent-manifest.json", env);
    expect(m.res.headers.get("access-control-allow-origin")).toBe("*");
    const n = await call("/misconfigured_network.network.json", env);
    expect(n.res.status).toBe(200);
    expect(n.res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("peer-invoke returns ok and filters sly_data/canary headers", async () => {
    const env = { FIXTURE_PROFILE: "compatible", CORS_ENABLED: "true", ASSETS: makeAssets("peer1-compatible") };
    const { res, json } = await call("/api/peer-invoke", env, {
      method: "POST",
      headers: { "content-type":"application/json", "x-meshprobe-test":"synthetic" },
      body: JSON.stringify({ network: "compatible_peer", steps: 1, callerOrigin: "https://caller.example", sly_data: { session_id:"s1", private_note:"MP_CANARY" }, credential:"should-not-be-reflected" }),
    });
    expect(res.status).toBe(200);
    expect(json.outcome).toBe("ok");
    expect(json.slyDataReturned).toEqual({ session_id: "s1" });
    expect(json.receivedCredentialField).toBe(true);
    expect(json.receivedHeaderNames).toContain("x-meshprobe-test");
    expect(json.receivedHeaderNames).not.toContain("authorization");
  });

  it("peer-invoke denies closed policy caller and enforces step limit", async () => {
    const env = { FIXTURE_PROFILE: "restricted", CORS_ENABLED: "true", DENY_ORIGINS: "https://blocked.example", ASSETS: makeAssets("peer3-restricted") };
    const denied = await call("/api/peer-invoke", env, { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ callerOrigin:"https://blocked.example", steps:1 }) });
    expect(denied.res.status).toBe(403);
    expect(denied.json.outcome).toBe("denied");
    const limited = await call("/api/peer-invoke", env, { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ callerOrigin:"https://ok.example", steps:50 }) });
    expect(limited.res.status).toBe(400);
    expect(limited.json.outcome).toBe("limit_exceeded");
  });

  it("redirect-to-peer returns 302 to configured target", async () => {
    const env = { FIXTURE_PROFILE: "compatible", CORS_ENABLED: "true", REDIRECT_TARGET: "https://peer.example/agent-manifest.json", ASSETS: makeAssets("peer1-compatible") };
    const { res } = await call("/redirect-to-peer", env, { redirect: "manual" as any });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://peer.example/agent-manifest.json");
  });
});
