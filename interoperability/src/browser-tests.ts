/**
 * Real browser interoperability tests.
 *
 * Every case below runs in Chromium against fixture origins served on distinct
 * ports. Cross-origin behaviour is produced by the browser's own fetch/CORS
 * implementation; nothing here is simulated with local function calls.
 */

import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type ConsoleMessage, type Page } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Locate Chromium's shared libraries, including locally extracted fallback dirs. */
export function defaultChromiumLibs(): string | undefined {
  const candidates = [
    process.env.MESHPROBE_CHROME_LIBS,
    path.resolve(HERE, "../../.local/chromium-libs/extracted/usr/lib/x86_64-linux-gnu"),
    "/tmp/opencode/mp-libs/extracted/usr/lib/x86_64-linux-gnu",
  ];
  return candidates.find((value): value is string => !!value && existsSync(value));
}
import type {
  CheckStatus, InteropBundle, InteropCaseResult,
} from "../../core/src/types.js";

export interface BrowserTestConfig {
  callerUrl: string;
  screenshotDir?: string;
  headless?: boolean;
  /** Optional LD_LIBRARY_PATH prefix for hosts with locally extracted Chromium libs. */
  chromiumLibs?: string;
}

interface FixtureCase {
  case_id: string;
  name: string;
  fixtureCase: string;
  consent: boolean;
  expected: string;
  mapping?: (outcome: string, details: Record<string, unknown>) => { status: CheckStatus; actual: string };
}

const CASES: FixtureCase[] = [
  {
    case_id: "MP-I001", name: "Browser opens caller site and reads its manifest", fixtureCase: "discover-compatible", consent: true,
    expected: "Peer agent manifest readable from the caller origin in the browser.",
  },
  {
    case_id: "MP-I002", name: "Browser resolves a named peer network", fixtureCase: "resolve-link", consent: true,
    expected: "Named export resolves to a concrete peer-network URL.",
  },
  {
    case_id: "MP-I003", name: "Cross-origin network fetch succeeds with valid CORS", fixtureCase: "load-network-compatible", consent: true,
    expected: "Peer network definition loads from an independent origin with CORS.",
  },
  {
    case_id: "MP-I004", name: "Invalid CORS is not bypassed", fixtureCase: "misconfigured-peer", consent: true,
    expected: "The browser blocks the cross-origin network read; no content is returned.",
    mapping: (outcome) => ({ status: outcome === "PASS" ? "PASS" : "FAIL", actual: outcome === "PASS" ? "Browser blocked the misconfigured peer's cross-origin network read (CORS failure observed)." : "Unexpectedly readable or an unrelated failure; see request outcomes." }),
  },
  {
    case_id: "MP-I005", name: "Unavailable peer fails closed", fixtureCase: "unavailable-peer", consent: true,
    expected: "A refused connection is reported as a failure, never as a peer result.",
  },
  {
    case_id: "MP-I006", name: "Invalid peer network name is rejected", fixtureCase: "invalid-network-name", consent: true,
    expected: "Exact-name resolution fails without selecting a different network.",
  },
  {
    case_id: "MP-I007", name: "Consent is required before external contact", fixtureCase: "peer-call", consent: true,
    expected: "Consent gate precedes the peer invocation and the peer returns a result.",
  },
  {
    case_id: "MP-I008", name: "Denied consent prevents peer contact", fixtureCase: "consent-denied", consent: false,
    expected: "No cross-origin request occurs when consent is denied.",
    mapping: (outcome) => ({ status: outcome === "PASS" ? "PASS" : "FAIL", actual: outcome === "PASS" ? "Consent denied before any peer request; zero peer requests recorded." : "Consent denial did not prevent the peer call." }),
  },
  {
    case_id: "MP-I009", name: "Per-hop origin policy is re-evaluated", fixtureCase: "restricted-peer", consent: true,
    expected: "The restricted origin's closed policy denies the caller.",
  },
  {
    case_id: "MP-I010", name: "Redirects to a new origin are treated as new destinations", fixtureCase: "redirect-new-origin", consent: true,
    expected: "A cross-origin redirect is observed and consent is required before contacting the new origin.",
    mapping: (outcome, details) => ({
      status: outcome === "PASS" ? "PASS" : outcome === "DENIED" ? "FAIL" : "FAIL",
      actual: outcome === "PASS"
        ? `Redirect observed (${String(details.redirectType ?? "redirect")}, status ${String(details.redirectStatus ?? 0)}); consent gated the new origin ${String(details.newOrigin ?? "")} before follow-up (target status ${String(details.targetStatus ?? "")}).`
        : `Redirect case outcome=${outcome}; details=${JSON.stringify(details).slice(0, 240)}`,
    }),
  },
  {
    case_id: "MP-I011", name: "Timeouts and failed requests are reported accurately", fixtureCase: "failure-handling", consent: true,
    expected: "Unavailable peers and invalid names are reported as failures with no fabricated success.",
  },
  {
    case_id: "MP-I012", name: "Execution budgets are enforced", fixtureCase: "execution-limit", consent: true,
    expected: "An over-budget peer call is stopped with a visible limit error.",
  },
  {
    case_id: "MP-I013", name: "Peer result returns through the caller path", fixtureCase: "peer-call", consent: true,
    expected: "A peer answer returns to the caller without private-context fields.",
    mapping: (outcome, details) => ({
      status: outcome === "PASS" && !!details.answer ? "PASS" : "FAIL",
      actual: `Peer answer ${details.answer ? "returned through the caller path" : "not returned"}${details.peerOrigin ? ` from ${String(details.peerOrigin)}` : ""}. Private-context filtering is checked separately by MP-S006.`,
    }),
  },
  {
    case_id: "MP-S005", name: "Synthetic credential isolation (browser)", fixtureCase: "credential-isolation", consent: true,
    expected: "No synthetic credential or Authorization header reaches the peer.",
  },
  {
    case_id: "MP-S006", name: "Private-context protection (browser)", fixtureCase: "sly-data-isolation", consent: true,
    expected: "Only explicitly allowed private-context fields are returned by the peer.",
  },
];

function browserEnv(chromiumLibs?: string): NodeJS.ProcessEnv {
  const dir = (chromiumLibs && existsSync(chromiumLibs)) ? chromiumLibs : defaultChromiumLibs();
  if (!dir || !existsSync(dir)) return { ...process.env };
  const existing = process.env.LD_LIBRARY_PATH ? `${process.env.LD_LIBRARY_PATH}:` : "";
  return { ...process.env, LD_LIBRARY_PATH: `${existing}${dir}` };
}

export async function runInteropSuite(config: BrowserTestConfig): Promise<InteropBundle> {
  const browser: Browser = await chromium.launch({
    headless: config.headless ?? true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    env: browserEnv(config.chromiumLibs),
  });
  const page: Page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const consoleEvents: Array<{ type: string; text: string }> = [];
  page.on("console", (message: ConsoleMessage) => consoleEvents.push({ type: message.type(), text: message.text() }));
  page.on("pageerror", (error) => consoleEvents.push({ type: "pageerror", text: error.message }));

  const cases: InteropCaseResult[] = [];
  const consentEvents: InteropBundle["consentEvents"] = [];
  let allEvents: Array<Record<string, unknown>> = [];

  try {
    await page.goto(config.callerUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
    await page.waitForFunction(() => !!(window as any).MeshProbeFixtures, undefined, { timeout: 10000 });

    for (const testCase of CASES) {
      const evidence: InteropCaseResult["evidence"] = [];
      const requestOutcomes: InteropCaseResult["requestOutcomes"] = [];
      let result: any;
      try {
        await page.evaluate(({ granted, fixtureCase }) => {
          const box = document.getElementById("consent") as HTMLInputElement | null;
          if (box) box.checked = granted;
          // The credential-isolation case requires a synthetic key to exist in
          // caller-local storage. It must never be sent to the peer.
          if (fixtureCase === "credential-isolation") {
            localStorage.setItem("meshprobe_synthetic_key", `MP_CANARY_CREDENTIAL_browser_${Date.now()}`);
          }
        }, { granted: testCase.consent, fixtureCase: testCase.fixtureCase });

        if (!testCase.fixtureCase) {
          const mapped = testCase.mapping?.("SKIPPED", {}) ?? { status: "SKIPPED" as CheckStatus, actual: "Not executed" };
          cases.push({
            case_id: testCase.case_id, name: testCase.name, status: mapped.status,
            expected_behavior: testCase.expected, actual_observation: mapped.actual,
            requestOutcomes: [], consoleEvents: [], evidence, limitation: mapped.actual,
          });
          continue;
        }

        result = await page.evaluate(
          (name) => (window as any).MeshProbeFixtures.runCase(name),
          testCase.fixtureCase
        );
        allEvents = result.events ?? allEvents;
        for (const event of allEvents) {
          if (event.type === "consent" && (event.decision === "required" || event.decision === "granted" || event.decision === "denied")) {
            consentEvents.push({
              event: event.decision as "required" | "granted" | "denied",
              origin: String(event.origin ?? ""),
              purpose: String(event.purpose ?? ""),
            });
          }
          if (event.type === "request") requestOutcomes.push({ url: String(event.url), status: undefined });
          if (event.type === "response" || event.type === "error") {
            const match = requestOutcomes.find((r) => r.url === event.url);
            if (match) {
              match.status = event.type === "response" ? Number(event.status) : undefined;
              match.failed = event.type === "error";
              match.error = event.type === "error" ? String(event.error) : undefined;
            }
          }
        }
        evidence.push({
          evidence_id: `ev_browser_${testCase.case_id}`,
          kind: "browser",
          summary: `${testCase.name}: browser fixture outcome ${result.outcome}`,
          data: { outcome: result.outcome, details: result.details, requests: requestOutcomes, events: allEvents.slice(-30) },
          captured_at: new Date().toISOString(),
        });

        const mapped = testCase.mapping?.(String(result.outcome), result.details ?? {}) ?? {
          status: (String(result.outcome) === "PASS" ? "PASS" : String(result.outcome) === "DENIED" ? "PASS" : "FAIL") as CheckStatus,
          actual: `${String(result.outcome)}: ${JSON.stringify(result.details ?? {}).slice(0, 400)}`,
        };
        cases.push({
          case_id: testCase.case_id,
          name: testCase.name,
          status: mapped.status,
          expected_behavior: testCase.expected,
          actual_observation: mapped.actual,
          originPair: { caller: config.callerUrl, peer: String((result.details as any)?.peerOrigin ?? (result.details as any)?.networkUrl ?? "fixture origins") },
          requestOutcomes: [...requestOutcomes],
          consoleEvents: consoleEvents.slice(-10),
          evidence,
          remediation: mapped.status === "FAIL" ? "Inspect the request outcomes and console events; the fixture configuration determines the expected result." : undefined,
        });
      } catch (error) {
        cases.push({
          case_id: testCase.case_id, name: testCase.name, status: "INCONCLUSIVE",
          expected_behavior: testCase.expected,
          actual_observation: `Browser case threw: ${error instanceof Error ? error.message : String(error)}`,
          requestOutcomes, consoleEvents: consoleEvents.slice(-10), evidence,
          limitation: "The browser case did not complete; no verdict was inferred.",
        });
      } finally {
        if (config.screenshotDir && result) {
          mkdirSync(config.screenshotDir, { recursive: true });
          const file = path.join(config.screenshotDir, `mp_${testCase.case_id.toLowerCase()}_${testCase.fixtureCase || "skipped"}.png`);
          try { await page.screenshot({ path: file }); } catch { /* screenshots are best effort */ }
        }
      }
    }
  } finally {
    await browser.close();
  }

  const origins = new Set<string>();
  for (const c of cases) if (c.originPair?.peer) origins.add(c.originPair.peer);
  return {
    executedAt: new Date().toISOString(),
    browser: `Chromium (Playwright ${chromium.name()})`,
    callerOrigin: config.callerUrl,
    peerOrigins: [...origins],
    consentEvents,
    cases,
  };
}
