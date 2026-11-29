# MeshProbe security and privacy model

## Scope

MeshProbe is a responsible validation tool, not a penetration-testing service. It makes evidence-backed observations about the checks it executes and states the limits of each. It never claims "fully secure", "certified", or "100% compliant".

## Trust boundaries

1. **Scanner → target.** Only HTTP(S) is accepted. `core/src/url-safety.ts` is the single policy source used by discovery, the API and the CLI. Loopback, RFC1918, CGNAT (100.64/10), link-local (169.254/16), IPv6 ULA/link-local, documentation and reserved ranges are rejected. Hostnames are resolved with `dns.lookup(..., {all:true})` before connection and rejected when *any* address is non-public. Every redirect is a new destination and is revalidated (scheme, DNS, address policy) before it is followed. Bodies are capped (default 2 MiB), requests time out (default 8 s), and fetches are bounded by a concurrency semaphore.

2. **Local fixtures.** Loopback origins are blocked by default. `MESHPROBE_ALLOW_LOCAL_ORIGINS` explicitly allowlists fixture origins for local development and CI. In production the default is empty; setting this variable in production is a deliberate operator decision and must be limited to trusted hosts.

3. **Caller → peer.** Browser interoperability runs against fixture origins on distinct ports. The harness records `consent_required` before contact; when consent is denied it issues **zero** peer requests. CORS is enforced by Chromium, never bypassed. A missing manifest, an unreadable response, an invalid network name or an unavailable peer is reported honestly (FAIL/fetch-failed), never replaced by a peer result.

4. **Credentials.** Tests use only generated synthetic canaries (`MP_CANARY_*`). The browser credential-isolation case stores a synthetic key in caller-local storage and verifies it does not reach the peer. No real user key is requested, captured, logged, or forwarded. BYOK belongs to MeshProbe's optional agentic assistant and stays in the browser/router path; it is never written to manifests, network definitions, traces, reports or peer requests.

5. **Private context (`sly_data`).** Synthetic private fields are included in fixture peer calls. The peer fixture returns only the explicitly allowed `session_id`; the private field is excluded. Reports record which synthetic fields were tested and whether they leaked, with an explicit limitation that this is not proof of universal confidentiality.

6. **Untrusted definitions.** Discovered networks are parsed as data only. No discovered JavaScript is evaluated, no coded-tool bundle is executed, and no publisher-only include or environment substitution is resolved at scan time. Such declarations produce FAIL/WARNING checks.

7. **Execution bounds.** Engine-level limits (time, bytes, redirects, concurrency) and fixture-level step budgets are enforced. Over-budget calls return `limit_exceeded`; no success is inferred.

8. **API abuse controls.** Rate limiting (60 req/min per IP), 32 KB JSON body limit, strict request validation, status/timeout handling, bounded in-memory scan records (40 / 2 h), controlled error messages, and browser cleanup in `finally` blocks.

## Known security limitations

- **DNS rebinding:** DNS is validated before connection, but a hostile resolver could change the answer between validation and socket use. Full protection needs pinned sockets or network egress isolation; this deployment does not provide that. Do not expose an unlimited public browser scanner.
- **Self-declared authorization:** the UI/CLI acknowledgement cannot verify ownership of a target.
- **Pattern-based secret scanning:** MP-M011/MP-S005 detect common key formats and canaries, not every possible secret encoding.
- **Third-party runtimes:** MeshProbe observes its own engine and the bundled fixtures; it cannot certify arbitrary external browser runtimes.
- **Public deployment:** the active browser suite is intended for the bundled fixtures. Against arbitrary public targets, deploy with network egress isolation and an allowlist.

## Reporting rules

- No fabricated evidence, no fake scores, no status changed to PASS to improve a dashboard.
- PASS rate = PASS / (PASS + FAIL + WARNING). SKIPPED and INCONCLUSIVE are shown separately.
- Every security finding carries finding ID, severity, observation, impact, evidence, remediation and limitations.
