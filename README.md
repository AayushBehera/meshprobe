# MeshProbe

An Open Agentic Web interoperability, conformance and security testing workbench.

MeshProbe answers a question that JSON validation alone cannot: **can another website actually discover, load and use an agentic website's network in a real browser, safely, across origins?** It publishes evidence for every answer and tells the developer what to fix.

> Normative target: **MVP Profile 0.3 (18 November 2026)** of the Cognizant *Minimum Viable Specification for a Worldwide Agentic Web*. Results are evidence-backed observations, not official certification.

## Quick start

```bash
cd projects/meshprobe
npm install
npm run fixtures:dev     # 8 fixture origins: 4011-4014 test harness + 4101-4104 demo (separate terminal/background)
npm run dev:api          # API on :3001
npm run dev              # frontend on :3000, proxies /api to :3001
```

Open `http://localhost:3000`, enter `http://127.0.0.1:4011/`, choose a profile and start a scan. No LLM key is required.

## What is implemented

- **Discovery:** URL/SSRF policy, manifest resolution, exact network-name resolution, resolved network parsing, `links.json` peer bindings, CORS and artifact observations (`core/src/discovery.ts`, hardened `discovery/` facade).
- **Deterministic validation:** 56 versioned checks mapped to specification sections, with statuses PASS / FAIL / WARNING / SKIPPED / INCONCLUSIVE, evidence and remediation (`core/src/catalog.ts`, `core/src/validation.ts`).
- **Security suite:** scheme/address/metadata policy tests, DNS pre-validation evidence, synthetic canary isolation, private-context filtering, untrusted-definition handling and resource bounds (`core/src/security.ts`).
- **Real browser interoperability:** 15 Chromium cases across independent origins, with consent granted/denied, CORS enforcement, unavailable peers, invalid names, execution budgets and peer result return (`interoperability/src/browser-tests.ts`).
- **API:** `POST /api/discovery`, `POST /api/scans`, `GET /api/scans/:id`, `/results`, `/report`, `GET /api/health`, `GET /api/catalog`, `POST /api/assistant/explain` (`backend/src/server.ts`).
- **Reports:** durable JSON and HTML with pass-rate formula, status meanings, evidence and limitations (`core/src/report.ts`).
- **MeshProbe as an Open Agentic Website:** public `agent-manifest.json`, `links.json`, `meshprobe.network.json`, `.well-known/` metadata, official browser runtime, same-origin site actions, BYOK settings via the runtime UI (`frontend/public/`).
- **Frontend:** nine functional pages — Overview, Scanner, Discovery, Conformance, Interoperability, Security, Evidence, Assistant, Methodology (`frontend/src/pages/`).
- **CLI and GitHub Action:** same engine, no duplicate implementation (`cli/`, `github-action/`).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Frontend dev server |
| `npm run dev:api` | API server |
| `npm run fixtures:dev` | Eight fixture origins (4011-4014 test harness, 4101-4104 demo fixtures) |
| `npm run build` | Frontend production build |
| `npm test` | Core unit + integration tests |
| `npm run test:discovery` | Phase 1 discovery unit tests |
| `npm run test:interop` | Real Chromium cross-origin suite |
| `npm run test:all` | All automated tests |
| `npm run cli -- --help` | CLI usage |

## CLI

```bash
npx tsx cli/src/index.ts discover http://127.0.0.1:4011/
npx tsx cli/src/index.ts scan http://127.0.0.1:4011/ --profile passive --out scan.json
npx tsx cli/src/index.ts test http://127.0.0.1:4011/ --out test.json
npx tsx cli/src/index.ts report --input scan.json --format html --out scan.html
```

Active profiles require `--authorized`. Browser cases are run through the web API where fixtures and Chromium are configured; the CLI never infers a browser verdict.

## GitHub Action

```yaml
- uses: cognizant-ai-labs/meshprobe@v1
  with:
    target-url: ${{ vars.AGENTIC_SITE_URL }}
    profile: passive
    fail-on-blocking: 'true'
```

See `github-action/action.yml` for all inputs, outputs and artifact upload behaviour.

## Documentation

- `docs/ARCHITECTURE.md` — layers and decisions
- `docs/SPECIFICATION_COVERAGE.md` — check-to-specification map
- `docs/SECURITY_MODEL.md` — trust boundaries and limitations
- `docs/TESTING.md` — suites and verified results
- `docs/DEPLOYMENT.md` — production configuration
- `docs/DEMO_SCRIPT.md` — judge-ready walkthrough
- `docs/DEVPOST_SUBMISSION.md` — submission content
- `docs/IMPLEMENTATION_STATUS.md` — phase log

## Fixtures

| Origin | Profile | Expected |
|---|---|---|
| `http://127.0.0.1:4011` / `:4101` | compatible caller | discovery and peer load succeed after consent |
| `http://127.0.0.1:4012` / `:4102` | misconfigured | concrete FAIL checks with evidence |
| `http://127.0.0.1:4013` / `:4103` | restricted (CORS denied) | browser blocks cross-origin reads |
| `http://127.0.0.1:4014` / `:4104` | reference peer | independent peer network |

`fixtures/compatible-site/` additionally contains an official-runtime harness (`interop.html`) that uses Cognizant `kernel.js`, `remote.js` and `trace.js` directly.

## Deployment status

No public deployment has been performed or verified. See `docs/DEPLOYMENT.md` for exact steps and `docs/DEVPOST_SUBMISSION.md` for placeholders that must be replaced only after smoke tests pass.

## License

Apache 2.0, consistent with the Cognizant agentic-web repository. The copied runtime under `frontend/public/runtime/` and `fixtures/compatible-site/runtime/` is the unmodified official implementation.
