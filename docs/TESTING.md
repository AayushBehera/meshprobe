# Testing

## Commands

```bash
cd projects/meshprobe
npm install                 # install all workspaces
npm test                    # core unit + integration tests (vitest)
npm run test:discovery      # Phase 1 discovery module unit tests
npm run test:interop        # real Chromium cross-origin suite
npm run test:all            # all of the above
npm run build               # frontend production build

# TypeScript checks (project-local TS compiler)
./frontend/node_modules/.bin/tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --strict --skipLibCheck --esModuleInterop --types node core/src/index.ts backend/src/server.ts cli/src/index.ts cli/src/engine.ts github-action/src/index.ts interoperability/src/browser-tests.ts tests/integration/scan.test.ts tests/browser/run.ts

# CLI
npx tsx cli/src/index.ts discover http://127.0.0.1:4011/
npx tsx cli/src/index.ts scan http://127.0.0.1:4011/ --profile passive --out /tmp/scan.json
npx tsx cli/src/index.ts test http://127.0.0.1:4011/ --out /tmp/test.json
npx tsx cli/src/index.ts report --input /tmp/scan.json --format html --out /tmp/report.html

# GitHub Action local execution
MESHPROBE_TARGET_URL=http://127.0.0.1:4011/ MESHPROBE_PROFILE=passive MESHPROBE_OUT_DIR=/tmp/mp-action npx tsx github-action/src/index.ts
```

## What each suite covers

| Suite | Files | Coverage |
|---|---|---|
| Unit | `tests/unit/core.test.ts` | URL/address policy, redaction, discovery, deterministic checks, catalogue, status aggregation, JSON/HTML report terminology |
| Integration | `tests/integration/scan.test.ts` | Local HTTP server → ScanStore → validation → evidence → JSON report |
| Discovery | `discovery/test/*.test.ts` | URL validator facade, manifest discoverer, network resolver, orchestrator (12+25 = 37 tests combined) |
| Browser | `interoperability/src/browser-tests.ts`, `tests/browser/run.ts` | 15 real-browser cases across fixture origins: discovery, named links, cross-origin network load, CORS blocking, unavailable peer, invalid name, consent granted/denied, per-hop policy, failure handling, execution budget, result return, synthetic credential and `sly_data` isolation |

## Browser test requirements

Playwright 1.65.1 with Chromium. On a standard CI runner: `npx playwright install --with-deps chromium`. On hosts with missing shared libraries, `defaultChromiumLibs()` in `interoperability/src/browser-tests.ts` discovers locally extracted libraries in `.local/chromium-libs/` (populated with `apt-get download` + `dpkg-deb -x`, no root required) or `MESHPROBE_CHROME_LIBS`.

## Verified results (2026-11-29, this workspace)

```
npm test                 → Test Files 2 passed (2), Tests 12 passed (12)
npm run test:discovery   → Test Files 4 passed (4), Tests 25 passed (25)
npm run test:interop     → 15 cases: 15 PASS, 0 SKIPPED, 0 failures
npm run build            → vite v5.4.21, 46 modules, built successfully
```

MP-I010 is now executed as a real browser case: the fixture returns a 302 from the caller origin to a different fixture origin, the browser observes an `opaqueredirect`/redirect response, and the harness requires consent before contacting the new origin. Server-side redirect revalidation remains covered by MP-B006.

Additional verified checks:

- Authorized active API scan: 58 checks (57 PASS, 1 SKIPPED), 15 browser cases, 10 consent events, 9 security findings.
- Misconfigured fixture `:4102`: 11 FAIL checks with evidence (invalid router URL, invalid peer policy, wrong front agent, duplicates, missing schemas, dangling refs, wildcard `sly_data`, publisher-only include, invalid bound, exact-name failure).
- Restricted fixture `:4103`: MP-B003 CORS FAIL; browser confirms cross-origin reads are blocked.
- Self-conformance: MeshProbe's own served artifacts scored 42 PASS / 0 FAIL / 1 WARNING (peer URL outside that scan's narrow allowlist).
- UI smoke: all nine routes rendered without console errors; `/assistant` booted the official runtime and connected 4 same-origin site actions.
- CLI `discover`, `scan`, `report` and the GitHub Action entry point all executed against the shared engine.

## Fixture port families

`fixtures/server.mjs` serves two intentional families (all started by `npm run fixtures:dev`):

- **4011-4014 (canonical automated test harness):** 4011 compatible caller, 4012 misconfigured, 4013 restricted, 4014 compatible peer. Used by unit/integration/browser tests, CLI examples, and smoke checks.
- **4101-4104 (richer demo fixtures):** 4101 compatible-site, 4102 misconfigured-site, 4103 restricted-site, 4104 reference-peer. Served for manual/demo use; not the default automated test target.

## Manual smoke tests

```bash
npm run fixtures:dev &          # 8 origins: 4011-4014 test harness + 4101-4104 demo fixtures
npm run dev:api &               # API on :3001
npm run dev                     # frontend on :3000 (proxies /api to :3001)

curl http://127.0.0.1:3001/api/health
curl -s -X POST http://127.0.0.1:3001/api/scans \
  -H 'Content-Type: application/json' \
  -d '{"url":"http://127.0.0.1:4011/","profile":"active","authorized":true}'
# poll /api/scans/<id>; then GET /api/scans/<id>/report?format=html

npx tsx cli/src/index.ts scan http://127.0.0.1:4011/ --profile passive --out scan.json
npx tsx cli/src/index.ts report --input scan.json --format html --out scan.html
```

Negative checks: scanning `file:///etc/passwd` is rejected; scanning `http://127.0.0.1:4012/` (misconfigured) produces concrete FAIL checks; `http://127.0.0.1:4013/` (restricted) produces CORS FAIL observations.
