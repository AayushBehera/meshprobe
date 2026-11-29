# MeshProbe Environment Variables

All variables are validated by `backend/src/env.ts` where applicable. Never commit real secrets. Never expose server secrets through `VITE_` variables.

| Name | Purpose | Required | Default / Example | Used by | Server/Client | Secret |
|---|---|---|---:|---|---|---|
| `NODE_ENV` | Runtime mode | No | `development` / `production` | backend, core config | Server | No |
| `HOST` | API bind host | No | `0.0.0.0` | backend | Server | No |
| `PORT` | API listen port | No (Render injects) | `3001` / `10000` | backend | Server | No |
| `MESHPROBE_PUBLIC_BASE_URL` | Public API base URL for metadata/links | Prod recommended | `https://meshprobe-api.onrender.com` | backend/docs | Server | No |
| `MESHPROBE_FRONTEND_ORIGIN` | Allowed frontend origin for CORS | Prod recommended | `https://meshprobe.pages.dev` | backend CORS | Server | No |
| `MESHPROBE_ALLOWED_ORIGINS` | Extra CORS origins, comma-separated | No | `https://a.example,https://b.example` | backend CORS | Server | No |
| `MESHPROBE_ALLOW_LOCAL_ORIGINS` | SSRF exemption for controlled local fixtures. Accepts comma-separated origins or `false`/empty. | No; **must be false/unset in prod** | `false` | core URL safety, backend/env | Server | No |
| `MESHPROBE_AUTHORIZATION_REQUIRED` | Require explicit authorization for active scans | No | `true` | backend policy | Server | No |
| `MESHPROBE_TIMEOUT_MS` | Fetch timeout bound | No | `8000` | core | Server | No |
| `MESHPROBE_MAX_BYTES` | Max response bytes | No | `2000000` | core | Server | No |
| `MESHPROBE_MAX_REDIRECTS` | Max redirects | No | `4` | core | Server | No |
| `MESHPROBE_FIXTURE_CALLER_URL` | Caller page for browser interop | Only for active browser interop | `http://127.0.0.1:4011/index.html` | scans/browser suite | Server | No |
| `MESHPROBE_FIXTURE_COMPATIBLE_URL` | Public compatible fixture origin | Optional deploy | `https://...` | docs/deploy config | Server | No |
| `MESHPROBE_FIXTURE_MISCONFIGURED_URL` | Public misconfigured fixture origin | Optional deploy | `https://...` | docs/deploy config | Server | No |
| `MESHPROBE_FIXTURE_RESTRICTED_URL` | Public restricted fixture origin | Optional deploy | `https://...` | docs/deploy config | Server | No |
| `MESHPROBE_CHROME_LIBS` | Chromium shared libs path (constrained hosts) | No | `/path/to/libs` | interop | Server | No |
| `MESHPROBE_SCREENSHOT_DIR` | Browser screenshot output dir | No | `./evidence/screenshots` | interop | Server | No |
| `DATABASE_URL` | Neon/Postgres connection string for optional persistence | Optional | `postgresql://user:pass@host/db?sslmode=require` | storage adapter | Server | **Yes** |
| `SENTRY_DSN` | Sentry backend DSN | Optional | `https://...@sentry.io/...` | monitoring | Server | **Yes** (treat as sensitive) |
| `VITE_API_BASE_URL` | API base URL baked into frontend build | Prod required for split origin | `https://meshprobe-api.onrender.com` | frontend api client | Client (build-time) | No |
| `VITE_APP_ENV` | Frontend environment label | No | `production` | frontend | Client (build-time) | No |

## Validation rules

- URL vars must be valid `http/https` URLs; production public URLs should be HTTPS.
- `PORT` must be integer 1-65535.
- `MESHPROBE_ALLOW_LOCAL_ORIGINS=false`/unset disables local exemptions. In production, setting real origins logs a warning and should be limited to controlled fixtures.
- Missing optional services (`DATABASE_URL`, `SENTRY_DSN`) must not prevent startup or core scans.
- Invalid required configuration fails startup with a clear error; invalid optional config is surfaced clearly and the optional feature is disabled.

## Secret handling

- Do not commit `.env`.
- Do not put secrets in `VITE_*` vars or frontend bundles.
- Do not log `DATABASE_URL`, `SENTRY_DSN`, or credentials.
- Redact sensitive values in reports and errors.