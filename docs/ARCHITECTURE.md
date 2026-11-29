# MeshProbe Architecture

_Updated as implementation proceeds._

## Intent

Modular monolith. A single TypeScript engine (`src/core`) is the only implementation of discovery, conformance, interoperability, security testing, evidence and reporting. The web API, CLI and GitHub Action are thin adapters over that engine.

## Layers

```
frontend (React/Vite, static build)  ──HTTP──>  backend/server.ts (Express)
                                                   │
                        CLI / GitHub Action ───────┤
                                                   ▼
                                            src/core/scan.ts
                    ┌──────────────────────────────┼──────────────────────┐
                    ▼              ▼                ▼                    ▼
              discovery      conformance      interoperability      security/evidence
           (reuses existing   (spec 0.3        (Playwright +        (redaction, JSON/
            discovery/ module)  check IDs)      fixture origins)     HTML reports)
```

- **Discovery**: hardened HTTP GET with scheme/IP/DNS/redirect/size checks. Public mode blocks loopback, RFC1918, link-local, metadata, and other non-public addresses. Local fixture origins are allowed only when explicitly configured by an environment variable (`MESHPROBE_ALLOW_LOCAL_ORIGINS`) for development/tests.
- **Verdict ownership**: only the deterministic conformance engine emits conformance verdicts. The assistant explains evidence; it never invents results.
- **Browser tests**: Chromium via Playwright. Fixture profiles run on separate ports (distinct origins). Cross-origin success comes from real `fetch` under browser CORS, never from local function calls.
- **Evidence**: every check references captured HTTP/browser/assertion evidence. Reports redact synthetic and real-looking secrets before serialization.

## Key decisions

1. Keep existing `discovery/` module and tests; fix its defects rather than rewriting the product from scratch.
2. Use the official `skills/agentify-website` runtime, network builder and validator for MeshProbe's own published agentic website. Do not modify files under `skills/`, `examples/` or repository docs.
3. The scanner is read-only against targets: no arbitrary code from discovered sites is executed in the backend; browser harness code comes only from MeshProbe's own fixtures.
4. Scan records are in-process with a bounded in-memory store (suitable for a single-instance demo); CLI/Action create their own scan in the same process.

## Security model

- SSRF: validate URL before fetch, validate every redirect target, resolve DNS and reject non-public addresses, cap responses (default 2 MiB), timeouts, no credential forwarding, no proxying of arbitrary URLs.
- Consent: the browser harness requires an explicit grant before any peer contact; denial is verified by observing zero peer requests.
- Secrets: only synthetic values are used in tests. Reports apply redaction to keys, tokens, bearer headers and `sly_data` private fields.
- Secrets never needed: MeshProbe works without an LLM key; optional BYOK is configuration only.
