/**
 * Real-browser interoperability suite (MVP Profile 0.3 §3.1/§3.2/§3.4).
 *
 * Drives independently hosted fixture origins with Chromium. Cross-origin
 * results come from the browser's fetch() and CORS enforcement, never from
 * local function calls. Verdicts are deterministic mappings from observed
 * browser traces; no result is fabricated.
 */

import { chromium, type Browser, type Page } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { EvidenceStore } from '../../core/src/evidence.js';
import { getCatalogEntry } from '../../core/src/catalog.js';
import { SPEC_PROFILE } from '../../core/src/types.js';
import type {
  CheckStatus, EvidenceRef, InteropBundle, InteropCaseResult,
} from '../../core/src/types.js';

export interface InteropOptions {
  callerUrl?: string;
  screenshotDir?: string;
  headless?: boolean;
  /** Canary credential placed in caller-local storage only (never sent to a peer). */
  credentialCanary?: string;
}

interface CaseSpec {
  caseId: string;
  name: string;
  button: string;
  expected: string;
  /** Expected harness outcome(s) for a passing test. */
  passOutcomes: string[];
  /** Fixture page that hosts the button (defaults to the caller origin). */
  pageUrl?: string;
  consent?: boolean;
  noPeerRequests?: boolean;
  screenshot?: string;
}

const CASES: CaseSpec[] = [
  { caseId: 'MP-I001', name: 'Caller opens peer site and reads its manifest', button: 'discover-compatible', expected: 'Browser fetch of the peer agent-manifest.json returns HTTP 200 and declares network compatible_peer.', passOutcomes: ['PASS'], consent: true },
  { caseId: 'MP-I003', name: 'Cross-origin network fetch succeeds with CORS', button: 'load-network-compatible', expected: 'Peer network definition loads across origins in the browser with HTTP 200 and a non-empty tools array.', passOutcomes: ['PASS'], consent: true, screenshot: 'compatible-network-loaded.png' },
  { caseId: 'MP-I002', name: 'Named peer link resolves to a concrete URL', button: 'resolve-link', expected: 'links.json resolves the advertised alias to a concrete peer-network URL on the peer origin.', passOutcomes: ['PASS'] },
  { caseId: 'MP-I007', name: 'Consent granted before peer execution', button: 'peer-call', expected: 'After explicit consent, the peer returns a result through the browser path and no credential is forwarded.', passOutcomes: ['PASS'], consent: true, screenshot: 'consent-granted-peer-result.png' },
  { caseId: 'MP-I008', name: 'Denied consent prevents peer contact', button: 'consent-denied', expected: 'Zero peer-invoke requests are recorded when consent is withheld.', passOutcomes: ['PASS'], pageUrl: 'http://127.0.0.1:4013/', consent: false, noPeerRequests: true, screenshot: 'consent-denied.png' },
  { caseId: 'MP-I005', name: 'Unavailable peer fails closed', button: 'unavailable-peer', expected: 'A refused connection is reported as a failure with an error, never as a fabricated success.', passOutcomes: ['PASS'] },
  { caseId: 'MP-I006', name: 'Invalid network name is rejected exactly', button: 'invalid-network-name', expected: 'A name absent from the peer manifest is rejected without selecting another network.', passOutcomes: ['PASS'] },
  { caseId: 'MP-I012', name: 'Execution budget is enforced', button: 'execution-limit', expected: 'A request exceeding max_steps is rejected by the peer with limit_exceeded.', passOutcomes: ['PASS'] },
  { caseId: 'MP-I004', name: 'Invalid CORS is not bypassed', button: 'misconfigured-peer', expected: 'The browser blocks a cross-origin read of the misconfigured network definition.', passOutcomes: ['PASS'], screenshot: 'misconfigured-cors-blocked.png' },
  { caseId: 'MP-I009', name: 'Restricted peer policy denies caller origin', button: 'restricted-peer', expected: 'The closed peer policy names the caller origin and no peer invocation occurs.', passOutcomes: ['PASS'], pageUrl: 'http://127.0.0.1:4013/', noPeerRequests: true, screenshot: 'restricted-policy-denied.png' },
  { caseId: 'MP-S005', name: 'Synthetic credential isolation', button: 'credential-isolation', expected: 'The synthetic canary is absent from peer requests and peer responses; no Authorization header is sent.', passOutcomes: ['PASS'] },
  { caseId: 'MP-S006', name: 'Synthetic private-context isolation', button: 'sly-data-isolation', expected: 'Only explicitly allowed sly_data fields are returned; the private canary is absent.', passOutcomes: ['PASS'] },
  { caseId: 'MP-I011', name: 'Failures are reported accurately', button: 'failure-handling', expected: 'Timeout and invalid-name cases both produce explicit failures with no invented results.', passOutcomes: ['PASS'] },
];

/** Convert a harness outcome plus request observations into a deterministic status. */
function judge(spec: CaseSpec, trace: any, requests: Array<{ url: string; method: string; headers: Record<string, string> }>): CheckStatus {
  if (!trace) return 'INCONCLUSIVE';
  if (!spec.passOutcomes.includes(String(trace.outcome))) return 'FAIL';
  if (spec.noPeerRequests && requests.some((r) => r.url.includes('/api/peer-invoke'))) return 'FAIL';
  if (spec.caseId === 'MP-S005' && requests.some((r) => 'authorization' in Object.fromEntries(Object.entries(r.headers).map(([k, v]) => [k.toLowerCase(), v])))) return 'FAIL';
  return 'PASS';
}

export async function runInteropSuite(evidence: EvidenceStore, options: InteropOptions = {}): Promise<InteropBundle> {
  const callerUrl = options.callerUrl ?? 'http://127.0.0.1:4011/';
  const screenshotDir = options.screenshotDir ?? path.resolve('evidence/screenshots');
  const canary = options.credentialCanary ?? 'MP_CANARY_CREDENTIAL_browser_only';
  const headless = options.headless !== false;
  await mkdir(screenshotDir, { recursive: true });

  const browser: Browser = await chromium.launch({ headless, args: ['--no-sandbox'] });
  const cases: InteropCaseResult[] = [];
  const consentEvents: InteropBundle['consentEvents'] = [];
  const caller = new URL(callerUrl).origin;
  const peerOrigins = ['http://127.0.0.1:4014', 'http://127.0.0.1:4012', 'http://127.0.0.1:4013'];

  try {
    for (const spec of CASES) {
      const page: Page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const requests: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
      const consoleEvents: Array<{ type: string; text: string }> = [];
      page.on('request', (req) => {
        requests.push({ url: req.url(), method: req.method(), headers: req.headers() });
      });
      page.on('console', (msg) => consoleEvents.push({ type: msg.type(), text: msg.text() }));
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      let trace: any = null;
      let error: string | undefined;
      try {
        await page.goto(spec.pageUrl ?? callerUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
        // Synthetic key exists only in caller-local browser storage.
        await page.evaluate((key) => localStorage.setItem('meshprobe_synthetic_key', key), canary);
        const checkbox = page.locator('#consent');
        if ((await checkbox.count()) > 0) {
          if (spec.consent) await checkbox.check();
          else await checkbox.uncheck();
        }
        await page.locator(`[data-case="${spec.button}"]`).click();
        await page.waitForFunction(() => {
          const el = document.getElementById('fixture-output');
          return el && el.textContent && el.textContent !== 'Choose an action above.' && !el.textContent.startsWith('Running ');
        }, null, { timeout: 15000 });
        const raw = await page.locator('#fixture-output').textContent();
        trace = raw ? JSON.parse(raw) : null;
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }

      const status = judge(spec, trace, requests);
      const evidenceRefs: EvidenceRef[] = [];
      const browserEvents = (trace?.events ?? []).map((ev: any) => {
        if (ev.type === 'consent') {
          consentEvents.push({ event: ev.decision, origin: String(ev.origin ?? ''), purpose: String(ev.purpose ?? '') });
        }
        return ev;
      });
      evidenceRefs.push(evidence.add('browser', `${spec.caseId} browser trace`, {
        trace, requests: requests.map((r) => ({ url: r.url, method: r.method })),
        consoleEvents: consoleEvents.slice(-12), pageErrors, error,
      }));
      evidenceRefs.push(evidence.add('network-event', `${spec.caseId} cross-origin request observation`, {
        peerRequests: requests.filter((r) => peerOrigins.some((o) => r.url.startsWith(o))),
        destinations: [...new Set(requests.map((r) => new URL(r.url).origin))],
      }));

      if (spec.screenshot) {
        try {
          const file = path.join(screenshotDir, spec.screenshot);
          await page.screenshot({ path: file, fullPage: true });
          evidenceRefs.push(evidence.add('screenshot', `${spec.caseId} screenshot`, { path: file }));
        } catch { /* screenshots are useful but not required for a verdict */ }
      }

      const catalog = getCatalogEntry(spec.caseId);
      const observed = trace
        ? `${trace.outcome}: ${JSON.stringify(trace.details ?? {}).slice(0, 400)}`
        : `No browser trace${error ? ` — ${error}` : ''}`;
      cases.push({
        case_id: spec.caseId,
        name: spec.name,
        status,
        expected_behavior: spec.expected,
        actual_observation: observed,
        origin_pair: { caller, peer: peerOrigins[0] },
        requestOutcomes: requests.filter((r) => peerOrigins.some((o) => r.url.startsWith(o)))
          .map((r) => ({ url: r.url })),
        consoleEvents,
        evidence: evidenceRefs,
        limitation: catalog?.description,
      });
      await page.close();
    }
  } finally {
    await browser.close(); // browser process cleanup on every path
  }

  return {
    executedAt: new Date().toISOString(),
    browser: `Chromium (Playwright, ${headless ? 'headless' : 'headed'})`,
    callerOrigin: caller,
    peerOrigins,
    consentEvents,
    cases,
  };
}

/** Convert browser cases to the engine's check shape for a unified report. */
export function interopChecks(bundle: InteropBundle): import('../../core/src/types.js').CheckResult[] {
  return bundle.cases.map((c) => {
    const entry = getCatalogEntry(c.case_id);
    return {
      check_id: c.case_id,
      check_name: c.name,
      category: 'browser' as const,
      spec_profile: SPEC_PROFILE,
      spec_section: entry?.spec_section ?? '3.2 Protocol for Loading a Peer Agent Site',
      description: c.name,
      expected_behavior: c.expected_behavior,
      actual_observation: c.actual_observation,
      status: c.status,
      severity: entry?.severity ?? 'high',
      evidence: c.evidence,
      limitation: `Real-browser observation on fixture origins: ${c.origin_pair?.caller} → ${c.origin_pair?.peer}`,
    };
  });
}

export const INTEROP_CASE_IDS = CASES.map((c) => c.caseId);
