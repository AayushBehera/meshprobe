import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ScanStore } from "../../backend/src/scans.js";
import { buildReport, reportToJson } from "../../core/src/index.js";

let server: Server;
let base: string;

const manifest = {
  networks: [{ name: "integration_network", front_man: "front", hocon: "./network.json" }],
  peer_policy: { mode: "closed", deny_origins: [] },
};
const network = {
  metadata: { description: "Integration network" },
  tools: [{ name: "front", function: { description: "Front", parameters: { type: "object", properties: {} } }, instructions: "Grounded only.", tools: [] }],
};

beforeAll(async () => {
  server = createServer((req, res) => {
    const headers = { "content-type": "application/json", "access-control-allow-origin": "*" };
    if (req.url === "/agent-manifest.json") { res.writeHead(200, headers).end(JSON.stringify(manifest)); return; }
    if (req.url === "/network.json") { res.writeHead(200, headers).end(JSON.stringify(network)); return; }
    if (req.url === "/links.json") { res.writeHead(200, headers).end(JSON.stringify({ version: 1, networks: { integration_network: {} } })); return; }
    res.writeHead(404, { "content-type": "text/plain" }).end("not found");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no server address");
  base = `http://127.0.0.1:${address.port}`;
  process.env.MESHPROBE_ALLOW_LOCAL_ORIGINS = base;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("Scan pipeline integration", () => {
  it("discovers, validates, records evidence and produces a JSON report", async () => {
    const store = new ScanStore();
    const record = store.create({ url: `${base}/`, profile: "passive", authorized: false });
    const deadline = Date.now() + 15000;
    while (record.status !== "completed" && record.status !== "failed" && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    expect(record.status).toBe("completed");
    expect(record.discovery?.networkNames).toEqual(["integration_network"]);
    expect(record.checks.length).toBeGreaterThan(30);
    expect(record.checks.find((c) => c.check_id === "MP-B003")?.status).toBe("PASS");
    expect(record.checks.find((c) => c.check_id === "MP-I000")?.status).toBe("SKIPPED");
    const report = buildReport(record, { evidence: record.discovery?.evidence ?? [], limitations: ["integration test"] });
    const json = JSON.parse(reportToJson(report));
    expect(json.schema).toBe("meshprobe-report/v1");
    expect(json.tool.profile).toBe("MVP Profile 0.3 (2026-11-18)");
    expect(json.evidence.length).toBeGreaterThan(0);
  });
});
