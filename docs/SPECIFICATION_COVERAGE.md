# Specification coverage

**Normative target:** MVP Profile 0.3 (18 November 2026), Cognizant AI Lab — `docs/worldwide_agentic_web_mvp_spec.md` in the official repository.

This catalogue is generated from `core/src/catalog.ts` (the same registry the engine executes). Every row is an implemented check that maps to a numbered section of the pinned specification. MeshProbe produces **evidence-backed observations**, not official certification.

| Check ID | Name | Category | Spec section (0.3) | Severity | Remediation summary |
|---|---|---|---|---|---|
| MP-M001 | Manifest artifact is publicly retrievable | manifest | 3.3 Minimum Public Files | critical | Publish agent-manifest.json at the site base used for peer-network URLs and return HTTP 20 |
| MP-M002 | Manifest is valid JSON object | manifest | 3.3 Minimum Public Files | critical | Serve syntactically valid JSON with Content-Type application/json. |
| MP-M003 | Manifest declares a non-empty networks array | manifest | 3.3 Minimum Public Files | critical | Add a `networks` array containing at least one network declaration. |
| MP-M004 | Network declarations carry name, front_man and hocon | manifest | 3.3 Minimum Public Files | critical | Add the missing `name`, `front_man` or `hocon` field to the network declaration. |
| MP-M005 | Declared network names are unique | manifest | 1.2 Terms; 3.2 step 5 | high | Rename duplicate networks so each has a stable, unique name. |
| MP-M006 | Front agent exists in the resolved network | manifest | 2.1 Minimum Network Content; 3.1 Parse and validate | critical | Set front_man to the name of an agent defined in the resolved network definition. |
| MP-M007 | LLM router metadata is well formed | manifest | 4 Pluggable Inference | medium | Correct llm_router.base_url and byok_router to valid HTTP(S) URLs. |
| MP-M008 | Peer policy is well formed | manifest | 5 Cross Cutting Security; 3.3 | high | Use peer_policy.mode = "closed" or "open" and provide deny_origins as an array of origin s |
| MP-M009 | Allowed peers are valid origins or network URLs | manifest | 3.2 step 1; 5 Explicit destinations | high | Replace malformed allowed_peers entries with full HTTP(S) origins or peer-network URLs. |
| MP-M010 | Linking exports are structurally valid | manifest | 3.3 links.json; 3.2 step 1 | medium | Complete each linking.exports entry with network, front_man and url. |
| MP-M011 | No credentials embedded in public metadata | manifest | 4 Credential handling; 3.4 | critical | Remove embedded credentials; use visitor BYOK or a publisher-controlled server-side infere |
| MP-N001 | Resolved network definition is parseable data | network | 2 Portable Data Profile | critical | Publish a fully resolved JSON network definition with includes and substitutions expanded  |
| MP-N002 | Network declares a description | network | 2.1 Identity and metadata | medium | Add metadata.description to the resolved network definition. |
| MP-N003 | Network has at least one agent | network | 2.1 Internal Agent definitions | critical | Define at least one agent in the network's tools array. |
| MP-N004 | Agent names are unique within the network | network | 2.1 Internal Agent definitions | high | Give each agent a unique name and update references. |
| MP-N005 | Every agent has a function description and invocation schema | network | 2.1 Invocation schemas | high | Add function.description and a JSON Schema object under function.parameters. |
| MP-N006 | LLM-backed agents declare instructions | network | 2.1 Internal Agent definitions | medium | Add plain-text instructions describing the agent's grounded behaviour. |
| MP-N007 | Agent tool references resolve | network | 2.1 External capabilities; 3.1 Parse and validate | high | Fix dangling tool references: use an exact agent name, an HTTP(S) URL, or an MCP object wi |
| MP-N008 | Private-context forwarding is deny-by-default | network | 2.1 Private context rules; 5 Private context by exception | high | Replace wildcard sly_data rules with explicit destination-scoped field names, or remove fo |
| MP-N009 | No local includes, env substitutions or publisher paths | network | 2 Portable Data Profile | critical | Resolve includes and substitutions at build time and publish only the data-only result. |
| MP-N010 | No executable coded-tool bundles claimed without integrity metadata | network | 2.2 Portable Data Profile; 5 Optional peer code | info | If you rely on coded tools, provide integrity metadata and an isolated runtime; MeshProbe  |
| MP-N011 | Execution bounds are declared and finite | network | 3.1 Bound execution | medium | Use positive finite integers for max_steps, max_iterations and composition depth. |
| MP-P001 | links.json is published and parseable | peer | 3.3 Minimum Public Files | high | Publish links.json with `{"version":1,"networks":{...}}` and CORS headers. |
| MP-P002 | Link map covers the declared network | peer | 3.3 Example peer-network link map | medium | Add a key in links.json.networks that exactly matches a declared network name. |
| MP-P003 | Named peer references resolve to concrete URLs | peer | 3.2 step 1; 3.3 link map | high | Publish a binding for the symbolic name in links.json or link_labels, or replace it with a |
| MP-P004 | Peer URL follows the network-name path convention | peer | 3.2 step 1 Published network resolution | high | Use a peer URL whose final path component is the exact published network name. |
| MP-P005 | Referenced peer origins are permitted by policy | peer | 5 Explicit destinations; 3.2 step 4 Consent | high | Add the peer origin to allowed_peers, or remove the peer reference. |
| MP-P006 | Exact network-name resolution (no fuzzy fallback) | peer | 3.2 step 5 | critical | Ensure the peer manifest declares the exact requested name; do not alias or approximate. |
| MP-B001 | Manifest response is JSON content type | publication | 3.3 Minimum Public Files | low | Configure the host to serve .json with Content-Type: application/json. |
| MP-B002 | Network definition is publicly retrievable | publication | 3.3 Minimum Public Files | critical | Publish the resolved network definition at the URL declared by the manifest. |
| MP-B003 | Public artifacts permit cross-origin reads | publication | 3.4 Browser Origin Requirements | high | Add `Access-Control-Allow-Origin: *` (or an explicit origin allowlist) to public artifact  |
| MP-B004 | Response bodies stay within size bounds | publication | 3.1 Bound execution; engine policy | medium | Reduce the published artifact size; MeshProbe rejects bodies over its configured limit. |
| MP-B005 | HTTPS is used outside local development | publication | 3.3 Hosting rule; 3.2 step 1 | high | Serve the agent site over HTTPS. |
| MP-B006 | Redirect destinations are revalidated | publication | 5 Explicit destinations; 3.2 step 1 | high | Remove cross-origin redirects from public artifact URLs or add the destination to the allo |
| MP-I001 | Browser opens caller site and reads its manifest | browser | 3.2 step 1 | high | Fix caller-site hosting/CORS so the browser can read the manifest. |
| MP-I002 | Browser resolves a named peer network | browser | 3.2 step 1; 3.3 link map | high | Publish the missing peer binding. |
| MP-I003 | Cross-origin network fetch succeeds with valid CORS | browser | 3.4 Browser Origin Requirements | critical | Add CORS headers to the peer site's public artifacts. |
| MP-I004 | Invalid CORS is not bypassed | browser | 3.1 fail closed; 3.4 | critical | This is expected for the restricted fixture; the runtime must fail closed. |
| MP-I005 | Unavailable peer fails closed | browser | 3.1 fail closed; 5 Fail closed | high | Ensure the runtime reports peer unavailability instead of returning partial success. |
| MP-I006 | Invalid peer network name is rejected | browser | 3.2 step 5 | high | Use an exact published network name. |
| MP-I007 | Consent is required before external contact | browser | 3.2 step 4; 5 Explicit destinations | critical | Ask for consent before contacting external origins. |
| MP-I008 | Denied consent prevents peer contact | browser | 3.2 step 4; 5 Consent | critical | Ensure denial aborts the peer load path. |
| MP-I009 | Per-hop origin policy is re-evaluated | browser | 3.2 step 8 Per hop policy | medium | Apply consent/origin checks on every hop, not just the first. |
| MP-I010 | Redirects to a new origin are treated as new destinations | browser | 5 Explicit destinations | medium | Re-evaluate the destination after redirects. |
| MP-I011 | Timeouts and failed requests are reported accurately | browser | 3.1 Report outcomes accurately | high | Surface timeout status and do not fabricate results. |
| MP-I012 | Execution budgets are enforced | browser | 3.1 Bound execution; 5 Fail closed | medium | Lower and enforce runtime execution limits. |
| MP-I013 | Peer result returns through the caller path | browser | 3.2 step 7 Result return | high | Filter private context from peer tool results. |
| MP-S001 | HTTP/HTTPS scheme restriction | security | 3.2 step 1; engine policy | critical | Reject unsupported schemes at every fetch boundary. |
| MP-S002 | Loopback and private address blocking | security | engine SSRF policy | critical | Keep private-address blocking enabled; use the local-fixture allowlist only in development |
| MP-S003 | Cloud metadata endpoint blocking | security | engine SSRF policy | critical | Reject link-local destinations at DNS and URL validation time. |
| MP-S004 | DNS resolution and rebinding mitigation | security | engine SSRF policy | high | Keep DNS pre-validation enabled; deploy egress isolation for production hardening. |
| MP-S005 | Synthetic credential isolation | security | 4 Credential handling; 3.2 step 2; 5 MCP disclosure | critical | Keep BYOK keys in browser/local router requests only; remove any canary leak from artifact |
| MP-S006 | Private-context (sly_data) protection | security | 5 Private context by exception; 2.1 | high | Deny private context by default and name allowed fields explicitly per destination. |
| MP-S007 | Untrusted network definitions are not executed | security | 2.2 Portable Data Profile; 5 Untrusted instructions | critical | Do not add evaluation of discovered code; keep coded tools out of MVP scope. |
| MP-S008 | Response size, timeout and concurrency limits | security | 3.1 Bound execution | medium | Keep the configured engine limits in place. |
| MP-S009 | Authorization gate for active tests | security | engine policy | high | Confirm ownership/authorization in the UI or CLI before active scans. |

## Not implemented / explicitly out of scope

- Coded-tool bundle execution and SRI verification (spec 2.2 / 5, optional extension). Declared bundles are reported as a WARNING by MP-N010 and never executed.
- Cross-origin site-action transport (spec 3.2 MVP boundary, extension). MeshProbe uses same-origin site actions only.
- Browser redirect-to-new-origin consent case MP-I010 is executed in Chromium using a controlled fixture redirect endpoint (`/redirect-to-peer`, 302 to a different origin). The harness observes `opaqueredirect` and requires consent before contacting the new origin. Server-side redirect revalidation is also covered by MP-B006.
- Full DNS-rebinding protection requires deployment-level egress isolation (documented in SECURITY_MODEL.md).
- Third-party runtime privacy behaviour is not certified; only MeshProbe engine behaviour and fixture peers are observed.

## Result semantics

PASS/FAIL/WARNING are executed checks and contribute to the pass rate. SKIPPED (prerequisite missing) and INCONCLUSIVE (insufficient evidence) are displayed separately and excluded from the numerator and denominator.
