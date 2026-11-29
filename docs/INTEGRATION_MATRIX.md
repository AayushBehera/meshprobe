# MeshProbe Integration Matrix

Status legend: **Prepared** = code/config/template ready in repo; **Requires credentials/deploy** = needs external account/config; **Optional** = core works without it.

| Integration | Purpose | Required/Optional | Prepared in repo | Configuration / env | External steps | Status |
|---|---|---|---|---|---|---|
| Cloudflare Pages | Host React/Vite frontend static build | Required for selected stack | `frontend/public/_redirects` SPA fallback; `VITE_API_BASE_URL` support; build `npm run build` output `frontend/dist` | `VITE_API_BASE_URL`, `VITE_APP_ENV` | Create Pages project, connect repo or direct upload, set build command `npm run build`, output dir `frontend/dist`, root `projects/meshprobe` (or configure), add env vars | Prepared; deploy requires account |
| Cloudflare Workers | Independent HTTPS fixture origins for browser interop demo | Optional for core; required for public browser-interop demo | `fixtures/workers/worker.mjs`, per-fixture `wrangler.*.toml` templates, health/peer-invoke/redirect endpoints, assets binding | `FIXTURE_PROFILE`, `CORS_ENABLED`, `NETWORK_CORS`, `DENY_ORIGINS`, `REDIRECT_TARGET` in wrangler vars; deploy-time origin URLs | Create Cloudflare account, set API token/account id, set real origin URLs, deploy 4 workers, verify HTTPS/CORS | Prepared template; deploy requires account |
| Render | Host Express API (Node) | Required for selected stack | `backend/src/env.ts` validation; `0.0.0.0` binding; `PORT`; graceful shutdown; `/api/health`; CORS allowlist; `render.yaml` | `NODE_ENV`, `PORT`, `HOST`, `MESHPROBE_PUBLIC_BASE_URL`, `MESHPROBE_FRONTEND_ORIGIN`, `MESHPROBE_ALLOWED_ORIGINS`, optional DB/Sentry vars | Create Render Web Service, set root/build/start commands, add env vars, confirm health check `/api/health` | Prepared; deploy requires account |
| GitHub Actions | CI tests/builds; deployment templates | Required for selected stack | `.github/workflows/ci.yml`, `.github/workflows/deploy.yml` (template); existing composite `github-action/action.yml` | Workflow secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_PAGES_PROJECT`; runtime env on Render/Pages | Connect repo, configure secrets/environments, review workflow paths for repo layout | Prepared; secrets/deploy require account |
| Neon PostgreSQL | Optional durable scan history | Optional (deferred for initial public demo) | `backend/src/storage/*` adapter/factory prepared; memory fallback verified. **Not wired into live ScanStore lifecycle** - in-memory store remains authoritative. | `DATABASE_URL` | Wire async storage into ScanStore, run migration/connectivity tests, then enable in staging | **Deferred/prepared only**; do not claim durable persistence |
| Sentry | Optional backend error monitoring | Optional | `backend/src/monitoring/sentry.ts` optional init; env-gated; no-op when DSN missing; redaction-minded config | `SENTRY_DSN`, `NODE_ENV` | Create Sentry project, set DSN on Render backend only | Prepared (optional); credentials required to enable |
| UptimeRobot | Public uptime monitoring | Optional/ops | Stable `/api/health` (no scan trigger, no secrets) | none (monitor config external) | Create monitors for frontend URL and `GET /api/health`; set interval/alerts | Prepared endpoint; account setup required |

## Compatibility notes

- **Node/Render:** Engine `>=20`; tested on Node 22. Start command uses `npm run serve` (`tsx backend/src/server.ts`).
- **Cloudflare Pages:** Static Vite build; no server-side secrets in `VITE_*`.
- **Cloudflare Workers fixtures:** No Node fs, no Playwright, no Chromium. Worker uses fetch/assets bindings only.
- **Playwright/Chromium:** Not assumed on Render free web service. Browser interop runs in CI or controlled env with Chromium installed.
- **Neon/Sentry:** Optional; dynamic import/fallback so core scanner works without them.
