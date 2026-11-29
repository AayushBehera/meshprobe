# MeshProbe — Implementation Status

_Living document. Last updated 2026-11-29._

## Phase 0 — Verify Phase 1 (COMPLETE, verified)

Claims were treated as unverified and checked directly in the working tree.

| Check | Actual result |
|---|---|
| `git status --short` | Untracked `projects/`; pre-existing modifications to official Cognizant files left untouched. |
| Tree | Only `discovery/` (5 source + 4 test files) and `frontend/` (6 pages) were substantive. `backend/` had package + tsconfig only; other module dirs were empty. |
| Discovery tests | **25 passed (4 files)** — verified by running `npm test` in `discovery/`. |
| Frontend build | **succeeded** (40 modules) — verified by `npm run build`. |
| README | Described unimplemented modules; rewritten. |
| SSRF | Hostname blocklist only; no DNS, weak 172 handling, no redirect revalidation, no size/concurrency limits. |

**Decision:** preserve the discovery package and its passing tests; add a hardened shared core used by API and CLI, with `discovery/` now a compatibility facade over `core/src/url-safety.ts`.

**Profile pinning:** repository spec history inspected — `a793734` (2026-11-09 initial), `fd872b9` (2026-11-10), `a0ceda3` (2026-11-18 links/typos). The spec at the start of the submission period is **MVP Profile 0.3, 18 November 2026**, pinned as normative. Earlier commits are drafts.

## Build log

| Phase | Status | Evidence |
|---|---|---|
| 1 Backend integration | COMPLETE | Express API with scan store, polling, rate limit, validation, report routes; frontend calls real endpoints. |
| 2 Discovery engine | COMPLETE | Manifest/network/links discovery, DNS+address policy, redirect revalidation, CORS observations. |
| 3 Conformance engine | COMPLETE | 56 catalogued checks, spec mapping, honest statuses, evidence per check. |
| 4 Interoperability | COMPLETE | 15 real Chromium cases across independent origins; 15 executed PASS, 0 failures. |
| 5 Security | COMPLETE | 9 engine findings + 2 browser cases; synthetic canaries, sly_data filtering, limits, authorization gate. |
| 6 Reporting | COMPLETE | JSON + HTML reports with formula, terminology, evidence and limitations. |
| 7 Agentic website | COMPLETE | Public manifest/network/links/.well-known, official runtime, site actions, BYOK via runtime UI, peer binding. |
| 8 Product UI | COMPLETE | Nine functional pages, dark theme, real loading/error/empty states, keyboard-accessible controls. |
| 9 CLI + Action | COMPLETE | CLI uses shared core; composite GitHub Action with artifacts and blocking-check failure. |
| 10 Deployment | PREPARED | `.env.example`, DEPLOYMENT.md, CSP/headers, smoke-test commands. **No public deployment claimed.** |
| 11 QA | COMPLETE | 12 unit/integration + 25 discovery + 15 browser cases; production build succeeds. |
| 12 Submission | PREPARED | DEMO_SCRIPT.md, DEVPOST_SUBMISSION.md, SPECIFICATION_COVERAGE.md. Human actions remain. |

## Actual test output (2026-11-29, release-candidate verification)

```
npm run test:all         → PASS (test + test:discovery + test:interop)
npm test                 → 2 files, 12 tests passed
npm run test:discovery   → 4 files, 25 tests passed
npm run test:interop     → 15 cases: 15 PASS, 0 SKIPPED, 0 failures
npm run build            → vite v5.4.21, 46 modules, built successfully
tsc --noEmit (core/backend/cli/action/interop/integration/browser) → PASS
CLI discover/scan/test/report → PASS (deterministic; CLI browser suite reported INCONCLUSIVE as expected)
GitHub Action local run  → PASS (JSON+HTML artifacts, outputs, blocking=0)
```

Live API smoke test of the compatible fixture returned `status: completed`, `43 PASS / 0 FAIL / 1 SKIPPED`; the authorized active scan returned `58 checks: 58 PASS / 0 FAIL / 0 SKIPPED / 0 INCONCLUSIVE`, 15 real-browser cases and consent/security evidence. The misconfigured fixture (`:4102`) returned 11 concrete FAIL checks with evidence; the restricted fixture (`:4103`) produced CORS FAIL observations.

**Self-conformance:** scanning MeshProbe's own served origin with the same engine returned `42 PASS / 0 FAIL / 1 WARNING` (the warning is the reference-peer URL falling outside that scan's deliberately narrow local allowlist). A real Chromium page loaded `/assistant`, booted the official Cognizant runtime and reported **4 website actions connected** with no console errors. All nine UI routes rendered their headings without console errors.

## Known gaps / limitations

- No public deployment or Devpost submission performed (human credentials/actions required).
- Public GitHub Action `uses:` reference is not publish-verified (no public repo/tag).
- Coded-tool bundles are never executed or integrity-verified (out of MVP scope).
- DNS rebinding requires deployment-level egress isolation for full protection.
- BYOK generative chat needs a visitor-supplied key; deterministic scanner/explainer do not.
- In-memory scan store is non-durable; production persistence requires an explicit storage adapter decision.

## Next task

Release candidate is locally verified. Next human/external steps: select hosting, configure production env vars/secrets, deploy frontend+API+(optional controlled fixtures) over HTTPS, run production smoke tests, then record demo and submit.
