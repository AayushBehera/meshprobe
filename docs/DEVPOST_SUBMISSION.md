# Devpost submission package — MeshProbe

> **Status:** prepared. The human entrant must perform account login, video recording/upload and the final Devpost submission. No video upload or submission is claimed here.

## 1. Project name

MeshProbe

## 2. Short tagline

An evidence-backed workbench that tests whether an Open Agentic Web actually works across independent origins — in a real browser.

## 3. Problem

A website can publish an agent manifest, a resolved network, peer references and capability metadata, and still be unusable by another website. Files may 404, lack CORS, declare a front agent that does not exist, bind a peer name incorrectly, omit consent, leak private context, or fail in a browser for reasons JSON validation cannot see. Developers need to know not just "are the files present?" but "can another origin discover, load and use this network safely, and what evidence proves it?"

## 4. Solution

MeshProbe discovers published artifacts, validates them against a pinned specification profile with deterministic checks, and then runs a real Chromium suite against independent fixture origins. Every result carries evidence, expected vs observed behaviour, a spec reference, a limitation where relevant, and developer remediation. A grounded assistant explains actual records; it never decides a verdict.

## 5. How it works

1. **URL/target policy** — HTTP(S) only, DNS pre-validation, private-address blocking, redirect revalidation, size/time/concurrency limits.
2. **Discovery** — peer URL convention → site base → `agent-manifest.json` → exact network name → resolved JSON definition → `links.json`.
3. **Deterministic validation** — 56 catalogued checks across manifest, network, peer, publication, browser and security categories.
4. **Real browser interoperability** — consent gate, cross-origin fetch under browser CORS, unavailable peer, invalid name, budget limit, peer result return, synthetic credential/`sly_data` isolation.
5. **Evidence and reports** — redaction, evidence IDs, JSON and HTML reports with explicit status meanings and limitations.

## 6. What makes it different

MeshProbe tests browser-observable behaviour between independent origins, not merely artifact structure. CORS failures, consent denials and peer unavailability are captured as request/console evidence. A denied consent produces zero peer requests, and an unavailable peer never produces an invented result. Verdicts remain with the deterministic engine.

## 7. Open Agentic Web implementation

MeshProbe is itself a conforming agentic website: public `agent-manifest.json`, `links.json`, a fully resolved `meshprobe.network.json`, the official Cognizant browser runtime under `/runtime/`, a public front agent (`meshprobe_coordinator`) with conformance/interoperability/remediation specialists, same-origin site actions that call the real API, a BYOK settings panel supplied by the official runtime, and a `links.json` peer binding to an independently hosted reference peer. Local peer URLs are loopback and must be updated for public deployment.

Normative profile: MVP Profile 0.3, 18 November 2026. Repository history inspected: initial spec 2026-11-09, update 2026-11-10, profile/link fix 2026-11-18. Earlier commits are pre-profile drafts.

Verified locally: MeshProbe's own published artifacts were scanned by the same deterministic engine (`42 PASS / 0 FAIL / 1 WARNING`), and a real Chromium page booted the official runtime and connected all four same-origin site actions with no console errors.

## 8. Technical architecture

Modular monolith: shared deterministic core (`core/src`) → Express API (`backend/src`) and CLI (`cli/src`) → React/Vite frontend. Playwright browser suite (`interoperability/src`) and four fixture origins (`fixtures/`). Reports in `core/src/report.ts`. See `docs/ARCHITECTURE.md`.

## 9. Security and privacy

Synthetic canaries only; no real API keys captured or forwarded; private-context allow rules tested; no arbitrary remote code executed; CORS and consent never bypassed; SSRF policy shared across all adapters. Full model and limitations in `docs/SECURITY_MODEL.md`.

## 10. Community tools

- CLI with `discover`, `scan`, `report`, `fixtures` commands using the same engine.
- Reusable composite GitHub Action producing JSON/HTML artifacts and failing on blocking checks.
- Four reproducible fixture sites with explicit expected results.
- Versioned specification coverage catalogue (`docs/SPECIFICATION_COVERAGE.md`).

## 11. Technologies

TypeScript, Node.js, Express, React, Vite, Vitest, Playwright/Chromium, JSON Schema-compatible validation, Cognizant nsDeploy browser runtime, GitHub Actions.

## 12. Known limitations

No public deployment verified yet; coded tools are not executed; DNS rebinding needs deployment egress isolation; browser redirect-consent case is SKIPPED locally; authorization is self-declared; the assistant requires BYOK for generative answers (the deterministic explainer works without a key).

## 13. Public demo instructions

Placeholder — no verified public URL yet. Local demo: `npm run fixtures:dev`, `npm run dev:api`, `npm run dev`, then follow `docs/DEMO_SCRIPT.md`.

## 14. Repository URL

PLACEHOLDER — set to the public GitHub repository URL before submission.

## 15. Deployment URL

PLACEHOLDER — set only after the deployed frontend, API, public artifacts and fixture origins have been smoke-tested.

## Submission checklist (human actions)

- [ ] Create/verify GitHub repository and push the project.
- [ ] Deploy frontend, API and three independent fixture origins over HTTPS.
- [ ] Replace placeholder URLs above.
- [ ] Record the ≤2-minute demo video with the entrant's own narration.
- [ ] Capture screenshots from the checklist in `docs/DEMO_SCRIPT.md`.
- [ ] Upload video, fill Devpost form, submit before deadline.
