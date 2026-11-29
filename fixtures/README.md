# MeshProbe fixtures

`fixtures/server.mjs` serves **two fixture families** (eight independent origins). Both are intentional: the 4011-4014 family is the stable automated test harness used by unit/integration/browser tests and CLI smoke checks; the 4101-4104 family provides richer demo fixtures for manual/browser demos.

## Automated test harness family (canonical for tests/CI)

| Fixture | Origin | Dir | Purpose |
|---|---|---|---|
| `peer1-compatible` (caller) | `http://127.0.0.1:4011` | `peer1-compatible` | Compatible manifest/network/links, CORS enabled, browser harness. |
| `peer2-misconfigured` | `http://127.0.0.1:4012` | `peer2-misconfigured` | Deliberate conformance faults with evidence. |
| `peer3-restricted` | `http://127.0.0.1:4013` | `peer3-restricted` | Strict origin policy / CORS-restricted artifacts. |
| `peer1-compatible` (peer) | `http://127.0.0.1:4014` | `peer1-compatible` | Independent peer origin used by cross-origin browser tests. |

## Richer demo family

| Fixture | Origin | CORS | Intended result |
|---|---|---|---|
| `compatible-site` | `http://localhost:4101` | `Access-Control-Allow-Origin: *` | Discovery succeeds; peer network loads after consent. |
| `misconfigured-site` | `http://localhost:4102` | allowed | Discovery succeeds but deterministic checks FAIL with concrete evidence. |
| `restricted-site` | `http://localhost:4103` | **denied** (header omitted) | Browser cannot read artifacts; origin policy denies the caller. Fail closed. |
| `reference-peer` | `http://localhost:4104` | allowed | Independent peer network loaded into the compatible site's browser runtime. |

`compatible-site/runtime/` is an unmodified copy of the official Cognizant `skills/agentify-website/runtime/`. Its `interop.html` imports the official `kernel.js`, `remote.js` and `trace.js` modules and uses `AgentNetwork`, `validateNetwork`, `fetchManifest`, `fetchText`, `resolveUrl` and `RemoteRegistry` to load a peer network. The consent gate is in that page and no cross-origin request is issued until the visitor grants consent.

## Run locally

```bash
# from the repository root
npm run fixtures:dev
```

This starts all four servers. Stop them with `Ctrl+C`.

## Expected observations

- **Compatible:** `agent-manifest.json`, `meshprobe_compatible.network.json`, `links.json` all HTTP 200 with CORS. The harness records `consent_required`, then `consent_granted`, then real fetch requests to `localhost:4104`, and reports `status: ok` with front agent `reference_agent`.
- **Denied consent:** the harness records `consent_denied` and **zero** requests to the peer origin.
- **Misconfigured:** FAIL checks include invalid router URL, invalid peer-policy mode, wrong `front_man`, duplicate agent names, missing function description/schema, unresolved tool references, wildcard `sly_data`, publisher-only `include`, negative `max_steps`, and an unbound symbolic peer link.
- **Restricted:** the browser reports a CORS error for `localhost:4103` artifacts; no artifact content is readable. MeshProbe reports the restriction, not a network outage.
- **Unavailable peer:** point `loadPeer` at `http://localhost:4199/meshprobe_reference_peer` to observe a connection failure reported as `fetch-failed`.
- **Invalid network name:** request `meshprobe_wrong_name` to observe `name-mismatch` with the exact available names listed.

## Deploying publicly

Host each directory at a distinct public origin (for example four independent static hosts/subdomains). Keep the CORS policy identical: `compatible-site` and `reference-peer` allow cross-origin reads, `restricted-site` omits the headers. Public deployments must use HTTPS; loopback HTTP is development-only.
