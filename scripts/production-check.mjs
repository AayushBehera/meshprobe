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

run('node-version', process.execPath, ['-e', "const [maj]=process.versions.node.split('.').map(Number); if(maj<20){console.error('Node 20+ required'); process.exit(1)} console.log('node',process.version)"]);
run('lockfile', process.execPath, ['-e', "import('node:fs').then(fs=>{if(!fs.existsSync('package-lock.json'))process.exit(1); console.log('lockfile ok')})"]);
run('typecheck', process.execPath, ['scripts/typecheck.mjs']);
if (process.env.npm_execpath) {
  run('build', process.execPath, [process.env.npm_execpath, 'run', 'build']);
} else {
  run('build', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build']);
}
run('env-example', process.execPath, ['-e', "import('node:fs').then(fs=>{for(const f of ['.env.example','docs/ENVIRONMENT_VARIABLES.md','docs/INTEGRATION_MATRIX.md','docs/DEPLOYMENT.md']) if(!fs.existsSync(f)){console.error('missing',f); process.exit(1)} console.log('docs/config ok')})"]);
run('spa-fallback', process.execPath, ['-e', "import('node:fs').then(fs=>{if(!fs.existsSync('frontend/public/_redirects'))process.exit(1); console.log('spa fallback ok')})"]);

const failed = steps.filter(s=>!s.ok);
console.log('\nproduction:check summary');
for (const s of steps) console.log(`${s.ok?'PASS':'FAIL'} ${s.name}`);
if (failed.length) process.exit(1);
