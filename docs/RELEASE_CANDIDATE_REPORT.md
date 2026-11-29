# MeshProbe Release Candidate Report

Date: 2026-11-29  
Scope: local release-candidate verification and hardening only. No deployment, publishing, or submission performed.

## 1. Actual architecture

MeshProbe remains a modular monolith in `projects/meshprobe/`:

- `core/src/` — deterministic engine: URL/SSRF policy, safe fetch, discovery, 56-check catalog, validation, security checks, evidence/redaction, JSON/HTML reports.
- `backend/src/` — Express API and in-memory scan store/job runner (`/api/health`, `/api/catalog`, `/api/discovery`, `/api/scans`, results/report, `/api/assistant/explain`).
- `frontend/` — React/Vite SPA (9 routes) consuming real API endpoints; serves Open Agentic Web artifacts from `frontend/public/`.
- `interoperability/src/` + `tests/browser/run.ts` — real Playwright Chromium cross-origin suite against fixture origins.
- `fixtures/` — two fixture families served by one host: 4011-4014 automated test harness, 4101-4104 richer demo fixtures.
- `cli/` — thin adapter over shared engine (`discover`, `scan`, `test`, `report`, `fixtures`).
- `github-action/` — composite action + Node entry point using shared engine.

## 2. Features verified

- Deterministic discovery and conformance checks produce evidence-backed statuses (PASS/FAIL/WARNING/SKIPPED/INCONCLUSIVE).
- Real browser interop checks run in Chromium across independent origins, including consent, CORS, unavailable peer, invalid name, budget, result return, credential isolation, sly_data isolation, and cross-origin redirect consent (MP-I010).
- API scan lifecycle works for passive and authorized active scans; report endpoints return JSON/HTML.
- Frontend routes render and in-session SPA navigation shows scan results on Conformance/Interoperability/Security/Evidence pages.
- Deterministic assistant explanation endpoint returns grounded output with no LLM key.
- CLI and GitHub Action local execution produce usable artifacts/outputs.
- MeshProbe self-artifacts are published and agent runtime boots with 4 site actions connected (prior verified smoke; artifacts unchanged except docs/tests hardening).

## 3. Exact test commands and results

| Command | Result |
|---|---|
| `npm run test:all` | **PASS**. Ran `test`, `test:discovery`, `test:interop`. |
| `npm test` | **PASS**. Vitest: 2 files passed, 12 tests passed. |
| `npm run test:discovery` | **PASS**. Vitest: 4 files passed, 25 tests passed. |
| `npm run test:interop` | **PASS**. 15 cases: 15 PASS, 0 SKIPPED, 0 failures. Browser: Chromium (Playwright chromium), consent events: 12. |
| `npm run build` | **PASS**. `tsc && vite build` — 46 modules transformed, built successfully. |
| `./frontend/node_modules/.bin/tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --strict --skipLibCheck --esModuleInterop --types node core/src/index.ts backend/src/server.ts cli/src/index.ts cli/src/engine.ts github-action/src/index.ts interoperability/src/browser-tests.ts tests/integration/scan.test.ts tests/browser/run.ts` | **PASS** (no output/errors). |

## 4. Test totals, failures, skipped cases

- Automated totals: **52 tests/cases passed, 0 failed** (12 unit/integration + 25 discovery + 15 browser).
- Browser interoperability: **15/15 PASS, 0 SKIPPED**.
- MP-I010 is no longer skipped; it passes with real browser evidence.

## 5. Browser interoperability evidence

- Suite: `interoperability/src/browser-tests.ts`, run by `tests/browser/run.ts`.
- Environment: Playwright Chromium with `LD_LIBRARY_PATH` pointing to `.local/chromium-libs/extracted/usr/lib/x86_64-linux-gnu`.
- Real origin behavior: tests run against fixture HTTP origins on 4011-4014; harness uses browser `fetch()`; CORS/redirect behavior observed by browser.
- MP-I010 evidence: caller-origin request to `/redirect-to-peer` returns 302 to `http://127.0.0.1:4014/agent-manifest.json`; browser `fetch(..., {redirect:'manual'})` observes `opaqueredirect`; harness gates consent for new origin before follow-up fetch. Result: PASS.
- Other key cases: MP-I004 CORS block, MP-I008 consent denied (zero peer requests), MP-S005 credential isolation, MP-S006 sly_data isolation all PASS.

## 6. Official profile compatibility results

- Normative target pinned: **MVP Profile 0.3 (18 November 2026)**.
- MeshProbe self-scan (prior verified local run, artifacts unchanged): **42 PASS / 0 FAIL / 1 WARNING / 0 SKIPPED**; warning due reference peer outside narrow local allowlist.
- Live compatible fixture active scan: **58 PASS / 0 FAIL / 0 WARNING / 0 SKIPPED / 0 INCONCLUSIVE**.
- Misconfigured fixture: 11 concrete FAIL checks with evidence.
- Restricted fixture: CORS FAIL observation (MP-B003).
- Not an official certification or Cognizant endorsement.

## 7. Security limitations

- Coded-tool bundles are never executed or integrity-verified.
- No universal DNS-rebinding protection without deployment-level egress isolation.
- Authorization is self-declared; MeshProbe cannot verify target ownership.
- Secret detection is pattern-based redaction, not a proof of absence.
- Browser redirect-consent case validates controlled fixture redirect behavior; server-side redirect revalidation is separately covered by MP-B006.
- In-memory scan store: non-durable, process-local, not suitable as durable production history without adapter.

## 8. CLI and GitHub Action verification

CLI (with `MESHPROBE_ALLOW_LOCAL_ORIGINS` set for local fixtures):

- `discover http://127.0.0.1:4011/` — PASS; returned manifest/network/links, agents, peer.
- `scan http://127.0.0.1:4011/ --profile passive --out /tmp/opencode/mp-cli-scan.json` — PASS; 43 PASS / 0 FAIL / 0 WARNING / 0 SKIPPED / 0 INCONCLUSIVE; record written.
- `test http://127.0.0.1:4011/ --out /tmp/opencode/mp-cli-test.json` — PASS; 43 PASS / 0 FAIL / 0 WARNING / 0 SKIPPED / 1 INCONCLUSIVE (browser suite INCONCLUSIVE in CLI by design).
- `report --input /tmp/opencode/mp-cli-scan.json --format html --out /tmp/opencode/mp-cli-report.html` — PASS; HTML written.

GitHub Action local execution (`github-action/src/index.ts`):

- PASS with `MESHPROBE_TARGET_URL=http://127.0.0.1:4011/`, `MESHPROBE_PROFILE=passive`, `MESHPROBE_OUT_DIR=/tmp/opencode/mp-action`.
- Outputs: `report-json`, `report-html`, `pass=43`, `fail=0`, `blocking=0`.
- Artifacts created in out dir; step summary/output files written.
- `action.yml` inputs/outputs reviewed; blocking behavior controlled by `fail-on-blocking`. Public `uses:` reference remains unverified until repo/tag published.

## 9. Required environment variables

See `.env.example` and `docs/DEPLOYMENT.md`. Key vars:

- `PORT` — API listen port (default 3001).
- `MESHPROBE_ALLOW_LOCAL_ORIGINS` — **dev/test only**; must be unset in production.
- `MESHPROBE_FIXTURE_CALLER_URL` — caller fixture URL for browser interop runs; set only in controlled demo/test environments.
- `MESHPROBE_CHROME_LIBS` — optional Chromium shared-lib path for constrained hosts.
- Any provider keys for BYOK are user-supplied at runtime in browser; no server-side LLM key required.

## 10. Remaining external integrations

- Production hosting for frontend static assets and Node API.
- Optional controlled public HTTPS fixture deployment for public browser interop demo.
- Optional durable scan storage adapter if persistent history is required.
- GitHub repo/release tag for publishable Action `uses:` reference.
- Optional analytics/error monitoring (only with privacy review).

## 11. Remaining human actions

- Choose hosting and configure production environment/secrets.
- Deploy frontend/API/(optional fixtures) over HTTPS.
- Run production smoke tests on deployed URLs.
- Replace placeholder URLs in submission/docs after verification.
- Record narrated demo video and capture screenshots.
- Submit to Devpost with explicit human approval.

## Release-candidate decision

**Ready for external integrations and deployment planning**, subject to the limitations above. All requested local verification commands were executed; builds/tests passed; MP-I010 was implemented and verified; CLI and GitHub Action ran locally; browser workflows were smoke-tested. No public deployment/certification is claimed.