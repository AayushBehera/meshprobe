/**
 * CLI and GitHub Action shared entry points. Both call the same engine modules
 * used by the web API; neither reimplements discovery or validation.
 */

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  buildReport, discoverAgentSite, EvidenceStore, reportToHtml, reportToJson,
  validateUrl, SPEC_PROFILE,
} from '../../core/src/index.js';
import { ScanStore, engineConfig } from '../../backend/src/scans.js';
import { runInteropSuite } from '../../interoperability/src/browser-tests.js';
import type { DiscoveryBundle, InteropBundle, ReportDocument, TestProfile } from '../../core/src/types.js';

export interface ScanCliOptions {
  profile?: TestProfile;
  authorized?: boolean;
  interop?: boolean;
  outDir?: string;
  timeoutMs?: number;
}

export interface ScanCliResult {
  record: Awaited<ReturnType<ScanStore['get']>>;
  report: ReportDocument;
  files: { json?: string; html?: string };
}

const LIMITATIONS = [
  'MeshProbe produces evidence-backed observations, not official Cognizant certification.',
  'Checks are limited to the versioned catalogue exposed by GET /api/catalog.',
  'Coded-tool bundles are never executed or integrity-verified.',
  'DNS rebinding cannot be fully prevented without deployment-level egress isolation.',
  'Only synthetic credentials are used in isolation tests; no real key is captured or forwarded.',
];

function sleep(ms: number) { return new Promise((resolve) => setTimeout(resolve, ms)); }

export async function discover(url: string): Promise<{ safety: unknown; bundle: DiscoveryBundle; evidence: EvidenceStore }> {
  const config = engineConfig();
  const safety = validateUrl(url, config);
  if (!safety.isAllowed) throw new Error(safety.reason ?? 'Target URL rejected by SSRF policy');
  const evidence = new EvidenceStore();
  const bundle = await discoverAgentSite({
    targetUrl: url, config, evidence, callerOrigin: 'https://meshprobe.local',
  });
  return { safety, bundle, evidence };
}

/** Create a scan through the same ScanStore the HTTP API uses and wait for completion. */
export async function scan(url: string, options: ScanCliOptions = {}): Promise<ScanCliResult> {
  const config = engineConfig();
  const safety = validateUrl(url, config);
  if (!safety.isAllowed) throw new Error(safety.reason ?? 'Target URL rejected by SSRF policy');
  const profile = options.profile ?? 'passive';
  const authorized = options.authorized === true;
  if (profile !== 'passive' && !authorized) {
    throw new Error('Active interoperability testing requires --authorized (you must control or own the target).');
  }
  const store = new ScanStore();
  const record = store.create({ url, profile, authorized });
  const deadline = Date.now() + (options.timeoutMs ?? 180_000);
  while (record.status !== 'completed' && record.status !== 'failed') {
    if (Date.now() > deadline) throw new Error(`Scan ${record.id} timed out`);
    await sleep(150);
  }
  if (record.status === 'failed') throw new Error(record.error ?? 'Scan failed');

  const finalRecord = store.get(record.id) ?? record;
  const report = buildReport(finalRecord, {
    evidence: [
      ...(finalRecord.discovery?.evidence ?? []),
      ...(finalRecord.interop?.cases ?? []).flatMap((c) => c.evidence),
    ],
    limitations: LIMITATIONS,
  });
  const files: { json?: string; html?: string } = {};
  if (options.outDir) {
    const dir = path.resolve(options.outDir);
    await mkdir(dir, { recursive: true });
    const jsonPath = path.join(dir, `${record.id}.json`);
    const htmlPath = path.join(dir, `${record.id}.html`);
    await writeFile(jsonPath, reportToJson(report), 'utf8');
    await writeFile(htmlPath, reportToHtml(report), 'utf8');
    files.json = jsonPath;
    files.html = htmlPath;
  }
  return { record: finalRecord, report, files };
}

export async function interop(options: { callerUrl?: string; screenshotDir?: string } = {}): Promise<InteropBundle> {
  const chromeLibs = process.env.MESHPROBE_CHROME_LIBS || undefined;
  return runInteropSuite({
    callerUrl: options.callerUrl ?? process.env.MESHPROBE_FIXTURE_CALLER_URL ?? 'http://127.0.0.1:4011/index.html',
    screenshotDir: options.screenshotDir ?? path.resolve('evidence/screenshots'),
    chromiumLibs: chromeLibs,
  });
}

/** Convert an existing report file into the other format. */
export async function convertReport(inputFile: string, format: 'json' | 'html', outDir?: string) {
  const { readFile } = await import('node:fs/promises');
  const source = JSON.parse(await readFile(path.resolve(inputFile), 'utf8')) as ReportDocument;
  if (source.schema !== 'meshprobe-report/v1') throw new Error('Not a MeshProbe v1 report');
  const output = format === 'json' ? reportToJson(source) : reportToHtml(source);
  const target = path.resolve(outDir ?? path.dirname(path.resolve(inputFile)),
    `${path.basename(inputFile).replace(/\.[^.]+$/, '')}.${format}`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, output, 'utf8');
  return target;
}

export const ENGINE_INFO = { name: 'MeshProbe', version: '1.0.0', specProfile: SPEC_PROFILE };
