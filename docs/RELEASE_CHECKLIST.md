# MeshProbe Release Candidate Checklist

Date: 2026-11-29  
Branch/worktree state: `projects/meshprobe/` is untracked in the parent repo; pre-existing modified tracked files outside `projects/meshprobe/` were preserved and not reverted.

## Phase 0 — Release candidate verification

- [x] Inspected repository and git status before modifying files.
- [x] Reviewed deployment, security, testing, architecture, and submission docs.
- [x] Verified existing build and test commands; fixed release-relevant gaps (MP-I010 redirect case, CLI `test` command, fixture documentation).
- [x] Confirmed frontend, backend, CLI, GitHub Action, and agentic runtime work locally.
- [x] Reconciled fixture port families: 4011-4014 canonical automated harness, 4101-4104 richer demo fixtures; both served by `fixtures/server.mjs`.
- [x] Reconciled test inventory: 12 unit/integration + 25 discovery + 15 browser = 52 automated tests; all passing.
- [x] Reviewed MP-I010 and implemented a controlled cross-origin redirect fixture/case; verified PASS in Chromium.
- [x] Verified final manifest/network/links/runtime artifacts and self-scan.

## Verified commands

| Command | Result |
|---|---|
| `npm run test:all` | PASS — unit/integration 12, discovery 25, browser 15 (0 failures) |
| `npm test` | PASS — 2 files, 12 tests |
| `npm run test:discovery` | PASS — 4 files, 25 tests |
| `npm run test:interop` | PASS — 15 cases, 15 PASS, 0 SKIPPED, 0 failures |
| `npm run build` | PASS — Vite production build (46 modules) |
| `frontend/node_modules/.bin/tsc --noEmit ...` (core/backend/cli/action/interop/tests) | PASS |
| `tsx cli/src/index.ts discover <url>` | PASS — returned manifest/network/links/agents/peers |
| `tsx cli/src/index.ts scan <url> --profile passive --out ...` | PASS — 43 PASS, 0 FAIL, 0 WARNING, 1 SKIPPED, 0 INCONCLUSIVE |
| `tsx cli/src/index.ts test <url> --out ...` | PASS — active deterministic scan; browser suite reported INCONCLUSIVE in CLI (honest) |
| `tsx cli/src/index.ts report --input ... --format html --out ...` | PASS — HTML report generated |
| `MESHPROBE_TARGET_URL=... tsx github-action/src/index.ts` | PASS — JSON/HTML artifacts, GITHUB_OUTPUT values, blocking=0 |

## Browser product workflow smoke (local)

- [x] Dashboard/Overview renders.
- [x] Nine routes render h1 headings: `/`, `/scanner`, `/discovery`, `/conformance`, `/interoperability`, `/security`, `/evidence`, `/assistant`, `/docs`.
- [x] Discovery data visible after scan (compatible peer/manifest/network evidence via API/UI).
- [x] Passive scan completed with real results.
- [x] Active authorized scan completed with real results.
- [x] Conformance, Interoperability, Security, Evidence pages show scan content in-session.
- [x] JSON and HTML report endpoints return valid artifacts; UI exposes report links.
- [x] Deterministic assistant explanation endpoint returns grounded explanation.
- [x] Error/unavailable-target handling observed in UI scan flow.
- [x] No blocking console/page errors observed in smoke (favicon/resource noise filtered).

## Release blockers

- [ ] Public deployment not performed (requires human credentials/approval).
- [ ] Devpost submission and demo video not performed.
- [ ] Public `uses:` GitHub Action reference not publish-verified (no public repo/tag).

## Notes

- MP-I010 is now PASS with real browser evidence (controlled 302 redirect, `opaqueredirect` observed, consent gated before follow-up). MP-B006 still covers server-side redirect revalidation.
- CLI `test` command defaults to active+authorized for explicit operator intent; it still reports browser suite as INCONCLUSIVE because CLI does not run Playwright.
- Production config must keep `MESHPROBE_ALLOW_LOCAL_ORIGINS` unset and fixture origins non-public unless deliberately deployed as controlled demo fixtures over HTTPS.

## Integration prep (2026-11-29)

- [x] Centralized backend env validation (`backend/src/env.ts`) with URL/bool/port checks.
- [x] CORS allowlist for split frontend/API origins; OPTIONS preflight handled.
- [x] Render-ready bind `0.0.0.0:$PORT`, trust proxy in prod, graceful shutdown.
- [x] Cloudflare Pages SPA fallback `frontend/public/_redirects`.
- [x] Render config `render.yaml`.
- [x] Cloudflare Workers fixture templates `fixtures/workers/*`.
- [x] GitHub Actions CI and deploy template workflows.
- [x] Optional Sentry backend init (no-op when unset/unavailable; redaction).
- [x] Optional Neon/Postgres storage adapters prepared (`backend/src/storage/*`); in-memory fallback preserved. **Note:** ScanStore still uses in-memory map; async storage wiring is a follow-up before claiming durable persistence.
- [x] `.env.example`, `docs/ENVIRONMENT_VARIABLES.md`, `docs/INTEGRATION_MATRIX.md`, `docs/DEPLOYMENT.md` updated.
- [x] `npm run typecheck`, `npm run production:check`, `npm run integration:check` pass.
