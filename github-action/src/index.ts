/** GitHub Action entry point. Reuses the CLI engine; no duplicate checks. */
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { scan } from '../../cli/src/engine.js';

const target = String(process.env.MESHPROBE_TARGET_URL ?? '').trim();
const profile = (String(process.env.MESHPROBE_PROFILE ?? 'passive') || 'passive') as any;
const authorized = process.env.MESHPROBE_AUTHORIZED === 'true';
const wantInterop = process.env.MESHPROBE_INTEROP === 'true';
const outDir = path.resolve(process.env.MESHPROBE_OUT_DIR ?? 'meshprobe-report');
const failOnBlocking = process.env.MESHPROBE_FAIL_ON_BLOCKING !== 'false';

function setOutput(name: string, value: string) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) void appendFile(file, `${name}=${value}\n`, 'utf8');
}

async function summaryLine(text: string) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) await appendFile(file, `${text}\n`, 'utf8');
}

async function main() {
  if (!target) throw new Error('target-url is required');
  await mkdir(outDir, { recursive: true });

  const chosenProfile = wantInterop && profile === 'passive' ? 'full' : profile;
  const result = await scan(target, {
    profile: chosenProfile,
    authorized: authorized || wantInterop,
    outDir,
  });
  const s = result.report.summary;
  const blocking = result.record!.checks.filter(
    (c) => c.status === 'FAIL' && ['critical', 'high'].includes(c.severity),
  ).length;

  setOutput('report-json', result.files.json ?? '');
  setOutput('report-html', result.files.html ?? '');
  setOutput('pass', String(s.pass));
  setOutput('fail', String(s.fail));
  setOutput('blocking', String(blocking));

  await summaryLine('## MeshProbe scan result');
  await summaryLine(`- Target: \`${result.record!.targetUrl}\``);
  await summaryLine(`- Profile: ${chosenProfile} | Authorized: ${authorized || wantInterop}`);
  await summaryLine(`- Checks: ${s.total} — PASS ${s.pass}, FAIL ${s.fail}, WARNING ${s.warning}, SKIPPED ${s.skipped}, INCONCLUSIVE ${s.inconclusive}`);
  await summaryLine(`- Blocking findings: ${blocking}`);
  await summaryLine(`- Result label: MeshProbe Profile Compatibility Result (not official certification)`);
  if (result.files.json) await summaryLine(`- JSON report: \`${result.files.json}\``);
  if (result.files.html) await summaryLine(`- HTML report: \`${result.files.html}\``);

  console.log(`MeshProbe scan ${result.record!.id}: ${s.pass} PASS / ${s.fail} FAIL / ${blocking} blocking`);
  if (failOnBlocking && blocking > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`meshprobe-action: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
