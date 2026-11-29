/** Real-browser interoperability smoke test. Requires Playwright Chromium. */

import { spawn, type ChildProcess } from "node:child_process";
import { defaultChromiumLibs, runInteropSuite } from "../../interoperability/src/browser-tests.js";

const CALLER = "http://127.0.0.1:4011/index.html";
const EXPECTED: Record<string, string> = {
  "MP-I001": "PASS", "MP-I002": "PASS", "MP-I003": "PASS", "MP-I004": "PASS",
  "MP-I005": "PASS", "MP-I006": "PASS", "MP-I007": "PASS", "MP-I008": "PASS",
  "MP-I009": "PASS", "MP-I010": "PASS", "MP-I011": "PASS", "MP-I012": "PASS",
  "MP-I013": "PASS", "MP-S005": "PASS", "MP-S006": "PASS",
};

async function reachable(): Promise<boolean> {
  try {
    const response = await fetch("http://127.0.0.1:4011/api/health", { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch { return false; }
}

let child: ChildProcess | undefined;
const cleanup = () => { if (child && !child.killed) child.kill("SIGTERM"); };
process.on("exit", cleanup);

if (!(await reachable())) {
  child = spawn(process.execPath, ["fixtures/server.mjs"], { stdio: "ignore", detached: false });
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (await reachable()) break;
  }
}

// Chromium on this WSL host needs locally extracted shared libraries.
const result = await runInteropSuite({ callerUrl: CALLER, chromiumLibs: defaultChromiumLibs() });
let failures = 0;
for (const testCase of result.cases) {
  const expected = EXPECTED[testCase.case_id];
  const ok = expected === testCase.status;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${testCase.case_id} ${testCase.status.padEnd(12)} ${testCase.name}`);
  if (!ok) console.log(`     observed: ${testCase.actual_observation.slice(0, 200)}`);
}
console.log(`\nBrowser: ${result.browser} · consent events: ${result.consentEvents.length} · failures: ${failures}`);
cleanup();
if (failures > 0) process.exitCode = 1;
