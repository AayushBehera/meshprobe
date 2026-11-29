#!/usr/bin/env node
/**
 * MeshProbe CLI — thin adapter over the same deterministic engine used by the API.
 * No inference key is required.
 */

import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import {
  buildReport, createSecurityMaterials, discoverAgentSite, engineConfig,
  EvidenceStore, reportToHtml, reportToJson, runDeterministic, summarizeChecks,
  type ScanRecord, type TestProfile,
} from "../../core/src/index.js";

function usage(): string {
  return `MeshProbe CLI — Open Agentic Web interoperability testing

Usage:
  meshprobe discover <url>
  meshprobe scan <url> [--profile passive|active|full] [--authorized] [--out file.json]
  meshprobe test <url> [--profile passive|active|full] [--authorized] [--out file.json]
  meshprobe report --input scan.json --format json|html [--out file]
  meshprobe fixtures

Options:
  --authorized   Confirm you own the target or are authorized for active tests.
  --out          Write output to a file instead of stdout.
  --input        Scan record file produced by "scan --out".
  --format       json (default) or html.
  --help         Show this help.

MeshProbe never executes discovered code and never requires an LLM key.
Local fixture origins are allowed only when MESHPROBE_ALLOW_LOCAL_ORIGINS is set.`;
}

function argValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

async function runScan(url: string, profile: TestProfile, authorized: boolean): Promise<ScanRecord> {
  const config = engineConfig();
  const evidence = new EvidenceStore();
  const discovery = await discoverAgentSite({ targetUrl: url, config, evidence });
  const deterministic = runDeterministic(discovery, config, evidence, createSecurityMaterials());
  const checks = deterministic.checks;
  if (profile !== "passive") {
    checks.push({
      check_id: "MP-I000", check_name: "Browser interoperability suite", category: "browser",
      spec_profile: "MVP Profile 0.3 (2026-11-18)", spec_section: "3.1 Browser Execution",
      description: "Run real-browser cross-origin cases",
      expected_behavior: "Suite completes and reports observable outcomes",
      actual_observation: authorized
        ? "Browser suite is available through the web API (POST /api/scans) where a fixture server and Chromium are configured. CLI reports deterministic checks only."
        : "Not run: active profile requires --authorized.",
      status: authorized ? "INCONCLUSIVE" : "SKIPPED",
      severity: "high", evidence: [],
      limitation: "No browser verdict is inferred by the CLI.",
    });
  }
  const now = new Date().toISOString();
  return {
    id: `cli_${Date.now().toString(36)}`,
    targetUrl: url,
    origin: discovery.origin,
    profile,
    status: "completed",
    progress: 100,
    stage: "complete",
    createdAt: now,
    updatedAt: now,
    completedAt: now,
    authorized,
    discovery,
    checks,
    security: deterministic.security,
    summary: summarizeChecks(checks),
    redactions: evidence.redactions,
  };
}

function printSummary(scan: ScanRecord): void {
  const s = scan.summary;
  console.log(`\nMeshProbe Profile Compatibility Result`);
  console.log(`Target: ${scan.targetUrl}`);
  console.log(`Origin: ${scan.origin || "(not resolved)"}`);
  console.log(`Executed pass rate: ${s.executedPassRate === null ? "n/a" : `${s.executedPassRate}%`}`);
  console.log(`PASS ${s.pass} · FAIL ${s.fail} · WARNING ${s.warning} · SKIPPED ${s.skipped} · INCONCLUSIVE ${s.inconclusive}`);
  for (const check of scan.checks.filter((c) => c.status === "FAIL")) {
    console.log(`  FAIL ${check.check_id} ${check.check_name}: ${check.actual_observation}`);
  }
  console.log("Evidence-backed observations only. Not an official certification.\n");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0] ?? "--help";
  if (command === "--help" || command === "help") { console.log(usage()); return; }

  if (command === "fixtures") {
    console.log("Start fixture origins with: npm run fixtures:dev");
    console.log("Test harness origins (used by automated tests): 4011 compatible/caller · 4012 misconfigured · 4013 restricted · 4014 compatible peer");
    console.log("Richer demo origins (served by same host): 4101 compatible-site · 4102 misconfigured-site · 4103 restricted-site · 4104 reference-peer");
    return;
  }

  if (command === "discover" || command === "scan" || command === "test") {
    const url = args[1];
    if (!url) { console.error(usage()); process.exitCode = 2; return; }
    const profile = (argValue(args, "--profile") ?? (command === "test" ? "active" : "passive")) as TestProfile;
    if (!["passive", "active", "full"].includes(profile)) { console.error("Invalid --profile"); process.exitCode = 2; return; }
    const authorized = args.includes("--authorized") || command === "test";
    if (profile !== "passive" && !authorized) {
      console.error("Active testing requires --authorized (you must own or be authorized to test the target).");
      process.exitCode = 2;
      return;
    }
    const scan = await runScan(url, profile, authorized);
    if (command === "discover" && scan.discovery) {
      console.log(JSON.stringify({
        targetUrl: scan.discovery.targetUrl,
        manifestUrl: scan.discovery.artifacts.find((a) => a.role === "manifest")?.url,
        networkUrl: scan.discovery.artifacts.find((a) => a.role === "network")?.url,
        linksUrl: scan.discovery.artifacts.find((a) => a.role === "links")?.url,
        networkNames: scan.discovery.networkNames,
        frontAgent: scan.discovery.frontAgent,
        agents: scan.discovery.agents,
        peers: scan.discovery.peers,
        errors: scan.discovery.errors,
      }, null, 2));
    } else {
      printSummary(scan);
    }
    const out = argValue(args, "--out");
    if (out) { await writeFile(out, JSON.stringify(scan, null, 2)); console.log(`Scan record written to ${out}`); }
    if (scan.checks.some((c) => c.status === "FAIL")) process.exitCode = 1;
    return;
  }

  if (command === "report") {
    const input = argValue(args, "--input");
    if (!input || !existsSync(input)) { console.error("report requires --input <scan.json> from 'scan --out'."); process.exitCode = 2; return; }
    const scan = JSON.parse(await readFile(input, "utf8")) as ScanRecord;
    const report = buildReport(scan, {
      evidence: [...(scan.discovery?.evidence ?? [])],
      limitations: ["CLI deterministic report. Browser cases must be run through the web API.", "Not an official certification."],
    });
    const format = argValue(args, "--format") ?? "json";
    const output = format === "html" ? reportToHtml(report) : reportToJson(report);
    const out = argValue(args, "--out");
    if (out) { await writeFile(out, output); console.log(`Report written to ${out}`); }
    else process.stdout.write(output);
    return;
  }

  console.error(`Unknown command: ${command}\n\n${usage()}`);
  process.exitCode = 2;
}

main().catch((error) => {
  console.error(`MeshProbe error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
