#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const steps = [];
function run(name, cmd, args, opts={}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...opts });
  steps.push({ name, ok: r.status === 0 });
  return r.status === 0;
}

run('production-check', process.execPath, ['scripts/production-check.mjs']);
run('unit-integration', 'npm', ['test']);
run('discovery', 'npm', ['run','test:discovery']);
// Browser interop requires Chromium + fixtures; run when available.
if (process.env.MESHPROBE_SKIP_BROWSER === '1') {
  console.log('SKIP browser interop (MESHPROBE_SKIP_BROWSER=1)');
  steps.push({ name: 'browser-interop', ok: true, skipped: true });
} else {
  run('browser-interop', 'npm', ['run','test:interop']);
}

console.log('\nintegration:check summary');
for (const s of steps) console.log(`${s.ok?'PASS':'FAIL'} ${s.name}${s.skipped?' (skipped)':''}`);
if (steps.some(s=>!s.ok)) process.exit(1);
