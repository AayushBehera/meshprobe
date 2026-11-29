#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsc = path.join(root, 'frontend/node_modules/.bin/tsc');
const args = ['--noEmit','--module','nodenext','--moduleResolution','nodenext','--target','es2022','--strict','--skipLibCheck','--esModuleInterop','--types','node',
  'core/src/index.ts','backend/src/server.ts','cli/src/index.ts','cli/src/engine.ts','github-action/src/index.ts','interoperability/src/browser-tests.ts','tests/integration/scan.test.ts','tests/browser/run.ts'];
const r = spawnSync(tsc, args, { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
