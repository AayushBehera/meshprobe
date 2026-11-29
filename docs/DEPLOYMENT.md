# MeshProbe Deployment Guide (Integration-Ready)

This document prepares MeshProbe for the selected stack. **No public deployment is claimed here.** Perform deployment only with authorized accounts and real credentials.

## Selected stack

| Component | Service | Notes |
|---|---|---|
| Frontend | Cloudflare Pages | Static Vite build from `frontend/dist` |
| API | Render Web Service (Node) | Express API, `PORT` binding, `/api/health` |
| Fixtures (optional public demo) | Cloudflare Workers | 4 independent origins, static assets + small fetch handler |
| CI/deploy workflows | GitHub Actions | CI in `.github/workflows/ci.yml`; deploy template in `deploy.yml` |
| Optional persistence | Neon PostgreSQL | `DATABASE_URL`; falls back to in-memory when unset/unavailable |
| Optional monitoring | Sentry | Backend only, `SENTRY_DSN` |
| Uptime | UptimeRobot | Monitor frontend URL and `GET /api/health` |

## 1. Local preflight

```bash
cd projects/meshprobe
npm ci
npm run production:check
# full local check including browser interop (requires Chromium + fixtures)
npm run integration:check
```

## 2. Cloudflare Pages (frontend)

- **Root directory:** `projects/meshprobe` (if deploying from monorepo)
- **Build command:** `npm ci --include=dev && npm run build`
- **Build output:** `frontend/dist`
- **Node version:** 22
- **Env vars:** `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`, `VITE_APP_ENV=production`
- **SPA fallback:** `frontend/public/_redirects` contains `/* /index.html 200`
- **Secret rule:** never put server secrets in `VITE_*`

## 3. Render (backend API)

- **Root directory:** `projects/meshprobe`
- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm run serve`
- **Health check path:** `/api/health`
- **Env vars:** see `.env.example` / `docs/ENVIRONMENT_VARIABLES.md`

Minimum production env:
```env
NODE_ENV=production
HOST=0.0.0.0
PORT=10000
MESHPROBE_AUTHORIZATION_REQUIRED=true
MESHPROBE_ALLOW_LOCAL_ORIGINS=false
MESHPROBE_FRONTEND_ORIGIN=https://<your-pages>.pages.dev
MESHPROBE_ALLOWED_ORIGINS=https://<your-pages>.pages.dev
MESHPROBE_PUBLIC_BASE_URL=https://<your-render>.onrender.com
```

Optional:
```env
DATABASE_URL=postgresql://...sslmode=require
SENTRY_DSN=https://...
```

Notes:
- Do not assume Playwright/Chromium is available on Render free web service. Active browser interop should run in CI/controlled environment or a separate worker job.
- Scan store is in-memory by default (non-durable). Neon adapter is prepared; enable only with `DATABASE_URL` and validate migrations/connectivity.

## 4. Cloudflare Workers fixtures (optional public interop demo)

Prepared in `fixtures/workers/`:
- `worker.mjs` - fetch handler with `/api/health`, `/api/peer-invoke`, `/redirect-to-peer`, static assets.
- `wrangler.*.toml` - per-fixture templates.

Deploy each fixture as a separate Worker with its own origin. Before deploy, replace placeholders in wrangler vars (`REDIRECT_TARGET`, `DENY_ORIGINS`) with real deployed origins. Do not enable local-origin exemptions in production API.

## 5. GitHub Actions

- `ci.yml` runs install, typecheck, unit, discovery, browser interop, build, production check.
- `deploy.yml` is a template; configure secrets and environment protection before enabling.
- Composite action `github-action/action.yml` remains for scanning targets; public `uses:` reference requires publishing repo/tag.

## 6. Neon PostgreSQL (optional, deferred for initial demo)

- **Current state:** in-memory scan store is authoritative. `backend/src/storage/*` contains prepared adapters/factory, but async storage is **not wired into the live ScanStore lifecycle**.
- **Do not claim durable persistence** in the initial public demo.
- To enable later: wire ScanStore to `ScanStorage`, add integration tests against real Postgres/Neon, verify create/update/get/list/report across restarts, then set `DATABASE_URL`.

## 7. Sentry (optional)

- Backend only. Set `SENTRY_DSN` on Render.
- Initialized via `backend/src/monitoring/sentry.ts`; disabled when unset/unavailable.
- Do not send request bodies/secrets; PII disabled.

## 8. UptimeRobot

Monitor:
- `GET https://<pages-domain>/` (frontend)
- `GET https://<render-domain>/api/health` (API)

Health endpoint returns JSON, does not trigger scans, and does not expose secrets.

## 9. Production smoke test checklist

After deployment:
- [ ] Frontend loads over HTTPS and all 9 routes render on refresh/deep link.
- [ ] `/api/health` returns ok and expected env summary.
- [ ] CORS allows only configured frontend origin.
- [ ] Passive discovery/scan works against an allowed public target.
- [ ] Report JSON/HTML downloads work.
- [ ] Assistant deterministic explain works.
- [ ] No local-origin exemptions enabled in production.
- [ ] No secrets in frontend bundle/network responses.
- [ ] Optional services fail gracefully when disabled.

## 10. Not done

- No actual Cloudflare/Render/Neon/Sentry/UptimeRobot accounts connected.
- No public URLs verified.
- No Devpost submission.