/** MeshProbe HTTP API. Thin adapter over the shared deterministic engine. */

import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { CHECK_CATALOG, CATALOG_VERSION, buildReport, reportToHtml, reportToJson, validateUrl } from "../../core/src/index.js";
import { ScanStore, engineConfig } from "./scans.js";
import { loadEnv, envSummary } from "./env.js";
import { initSentry } from "./monitoring/sentry.js";

const appEnv = loadEnv();
const app = express();
const store = new ScanStore();
const sentry = await initSentry({ sentryDsn: appEnv.sentryDsn, nodeEnv: appEnv.nodeEnv });
const port = appEnv.port;
const host = appEnv.host;
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, "../../frontend/dist");

app.disable("x-powered-by");
if (appEnv.isProd) app.set("trust proxy", 1);
app.use(express.json({ limit: "32kb" }));

function isAllowedOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  if (appEnv.allowedOrigins.includes(origin)) return origin;
  if (!appEnv.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;
  return null;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; " +
    "worker-src 'self' blob:; frame-ancestors 'self'");
  const origin = isAllowedOrigin(req.headers.origin);
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  next();
});

const buckets = new Map<string, { count: number; reset: number }>();
app.use("/api", (req: Request, res: Response, next: NextFunction) => {
  const key = req.ip ?? "unknown";
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now > bucket.reset) buckets.set(key, { count: 1, reset: now + 60_000 });
  else if (++bucket.count > 60) {
    res.status(429).json({ error: "Rate limit exceeded (60 requests/minute)." });
    return;
  }
  next();
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "meshprobe-api",
    version: "1.0.0",
    specProfile: "MVP Profile 0.3 (2026-11-18)",
    stats: store.stats(),
    env: envSummary(appEnv),
    browserFixtures: appEnv.isProd ? "not enabled in production web service" : "npm run fixtures:dev",
  });
});

app.get("/api/catalog", (_req: Request, res: Response) => {
  res.json({ version: CATALOG_VERSION, specProfile: "MVP Profile 0.3 (2026-11-18)", checks: CHECK_CATALOG });
});

app.post("/api/discovery", async (req: Request, res: Response) => {
  const url = String(req.body?.url ?? "");
  const safety = validateUrl(url, engineConfig());
  if (!safety.isAllowed) {
    res.status(400).json({ error: safety.reason ?? "Target URL rejected" });
    return;
  }
  // Passive discovery uses the same engine but does not create an active scan job.
  const record = store.create({ url, profile: "passive", authorized: false });
  res.status(202).json({ id: record.id, status: record.status, pollUrl: `/api/scans/${record.id}` });
});

app.post("/api/scans", (req: Request, res: Response) => {
  const url = String(req.body?.url ?? "").trim();
  const profile = String(req.body?.profile ?? "passive");
  const authorized = req.body?.authorized === true;
  if (!["passive", "active", "full"].includes(profile)) {
    res.status(400).json({ error: "profile must be passive, active or full" });
    return;
  }
  const safety = validateUrl(url, engineConfig());
  if (!safety.isAllowed) {
    res.status(400).json({ error: safety.reason ?? "Target URL rejected" });
    return;
  }
  if (profile !== "passive" && !authorized) {
    res.status(403).json({ error: "Active testing requires explicit authorization acknowledgement." });
    return;
  }
  const record = store.create({ url, profile: profile as any, authorized });
  res.status(202).json({
    id: record.id, status: record.status, stage: record.stage, progress: record.progress,
    pollUrl: `/api/scans/${record.id}`, resultsUrl: `/api/scans/${record.id}/results`,
  });
});

app.get("/api/scans", (_req: Request, res: Response) => {
  res.json({ scans: store.list(20).map(({ id, targetUrl, profile, status, progress, stage, createdAt, summary }) => ({ id, targetUrl, profile, status, progress, stage, createdAt, summary })) });
});

app.get("/api/scans/:id", (req: Request, res: Response) => {
  const record = store.get(String(req.params.id));
  if (!record) { res.status(404).json({ error: "Scan not found" }); return; }
  res.json(record);
});

app.get("/api/scans/:id/results", (req: Request, res: Response) => {
  const record = store.get(String(req.params.id));
  if (!record) { res.status(404).json({ error: "Scan not found" }); return; }
  res.json({ id: record.id, status: record.status, summary: record.summary, checks: record.checks, security: record.security, interop: record.interop });
});

app.get("/api/scans/:id/report", (req: Request, res: Response) => {
  const record = store.get(String(req.params.id));
  if (!record) { res.status(404).json({ error: "Scan not found" }); return; }
  if (record.status !== "completed") { res.status(409).json({ error: "Scan has not completed" }); return; }
  const evidence = [
    ...(record.discovery?.evidence ?? []),
    ...(record.interop?.cases ?? []).flatMap((c) => c.evidence),
  ];
  const report = buildReport(record, {
    evidence,
    limitations: [
      "MeshProbe produces evidence-backed observations, not official Cognizant certification.",
      "Checks are limited to the versioned catalogue exposed at /api/catalog.",
      "Coded-tool bundles are never executed; coded-tool integrity is not evaluated.",
      "DNS rebinding cannot be fully prevented without deployment-level egress isolation.",
      "Synthetic credentials are used for isolation tests; no real key is captured or forwarded.",
    ],
  });
  if (String(req.query.format ?? "json") === "html") {
    res.type("html").send(reportToHtml(report));
    return;
  }
  res.type("application/json").send(reportToJson(report));
});

/** Deterministic, key-free assistant explanations grounded in an actual scan. */
app.post("/api/assistant/explain", (req: Request, res: Response) => {
  const id = String(req.body?.scanId ?? "");
  const checkId = String(req.body?.checkId ?? "");
  const record = store.get(id);
  if (!record) { res.status(404).json({ error: "Scan not found" }); return; }
  const check = record.checks.find((c) => c.check_id === checkId);
  if (!check) { res.status(404).json({ error: "Check not found in this scan" }); return; }
  const related = record.checks.filter((c) => c.category === check.category && c.status === "FAIL" && c.check_id !== checkId).slice(0, 4);
  res.json({
    scanId: record.id,
    targetUrl: record.targetUrl,
    grounded: true,
    explanation: `${check.check_id} (${check.check_name}) returned ${check.status}. ${check.actual_observation} The check expected: ${check.expected_behavior}. Specification reference: ${check.spec_section} of MVP Profile 0.3.`,
    remedy: check.remediation ?? "No remediation is supplied for this status; inspect the evidence before acting.",
    evidence: check.evidence,
    relatedFailures: related.map((c) => ({ check_id: c.check_id, check_name: c.check_name, actual_observation: c.actual_observation })),
    disclosure: "This explanation is generated deterministically from the recorded scan. No inference model was used and no result was inferred.",
  });
});

if (existsSync(dist)) {
  // Public Open Agentic Web artifacts must be readable from other origins
  // (spec 3.3 / 3.4). Business/API endpoints deliberately keep normal policies.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const path = req.path.toLowerCase();
    const publicArtifact = path === "/agent-manifest.json" || path === "/links.json" ||
      path.endsWith(".network.json") || path.startsWith("/.well-known/") ||
      path === "/site-actions.js" || path.startsWith("/runtime/");
    if (publicArtifact) {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    next();
  });
  // Peer-network URL convention: the final path component is the network name.
  // Map it to the published resolved definition so an external caller can load
  // MeshProbe's own network from a stable, name-based URL.
  app.get("/meshprobe_network", (_req: Request, res: Response) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.type("application/json").sendFile(path.join(dist, "meshprobe.network.json"));
  });
  app.use(express.static(dist, { index: false }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) { next(); return; }
    res.sendFile(path.join(dist, "index.html"));
  });
} else {
  app.get("/", (_req: Request, res: Response) => {
    res.type("html").send("<h1>MeshProbe API</h1><p>Build the frontend to serve the dashboard here.</p>");
  });
}

app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[meshprobe] request error:", error.message);
  sentry.captureException(error);
  res.status(500).json({ error: "Internal server error" });
});

const server = app.listen(port, host, () => {
  console.log(`[meshprobe] API listening on http://${host}:${port} (${appEnv.nodeEnv})`);
});

function shutdown(signal: string) {
  console.log(`[meshprobe] ${signal} received, shutting down`);
  server.close(async () => { await sentry.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
