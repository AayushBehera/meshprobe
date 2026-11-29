# Demo script (~1 min 45 s, under 2 minutes)

The entrant must narrate personally. Prioritise actual browser footage. Do not script fake success; every frame should be a real run.

| Time | Scene | On screen | Narration (short) |
|---|---|---|---|
| 0:00–0:10 | 1 — Problem | MeshProbe overview hero | "Publishing an agent network doesn't prove another website can load it. MeshProbe tests that difference in a real browser." |
| 0:10–0:22 | 2 — Start scan | Scanner form: enter `http://127.0.0.1:4011/`, profile active, tick authorization, Start | "I'm scanning a compatible fixture on its own origin. Active tests need my explicit authorization." |
| 0:22–0:38 | 3 — Discover | Discovery page: manifest URL, network, agents, peer links, CORS observations | "Discovery resolves the manifest, the front agent, the resolved network and the named peer link — with the actual HTTP responses." |
| 0:38–0:55 | 4 — Interoperability | Interop workbench: consent timeline then request outcomes to port 4014 | "Consent is required before the peer is contacted. After I allow it, Chromium fetches the peer network from a different origin and the result comes back through the caller." |
| 0:55–1:10 | 5 — Failure | Switch scan to `http://127.0.0.1:4012/`; conformance shows red FAIL rows with expected vs observed | "The misconfigured fixture fails for concrete reasons: invalid front agent, duplicate names, dangling references and an unbound peer link — each with evidence." |
| 1:10–1:22 | 6 — Security | Security center: synthetic canary and `sly_data` findings, limits shown | "Only synthetic canaries are used. We observe that the peer never receives the caller's credential and that private fields are filtered." |
| 1:22–1:36 | 7 — Explain | Assistant page: select a failed check → grounded explanation and remediation | "The assistant explains the recorded finding. It cannot invent a result or change a verdict." |
| 1:36–1:48 | 8 — Report | Evidence page → download JSON, open HTML report | "Every claim links to evidence, and both report formats publish the pass-rate formula and the limitations." |
| 1:48–1:55 | 9 — Community | Terminal: `meshprobe discover ...` or GitHub Action snippet | "The same engine ships as a CLI and a GitHub Action." |

## Screenshot capture checklist

- [ ] Overview hero with real scan statistics (not fabricated).
- [ ] Scanner with authorization acknowledgement visible.
- [ ] Discovery explorer: artifact table with HTTP 200 and CORS.
- [ ] Conformance dashboard with FAIL rows expanded (expected vs observed + evidence).
- [ ] Interoperability workbench: consent events and cross-origin request outcomes.
- [ ] Security center: canary isolation finding with limitations.
- [ ] Assistant: grounded explanation of a real failed check.
- [ ] Evidence explorer + downloaded JSON/HTML report open.
- [ ] CLI output and GitHub Action workflow snippet.

## Suggested screenshot sequence

Overview → Scanner → Discovery → Conformance → Interoperability → Security → Assistant → Evidence → CLI.

## YouTube title and description

**Title:** MeshProbe — Does the Open Agentic Web actually work across origins?

**Description:** MeshProbe discovers and validates Open Agentic Web artifacts, then tests real browser interoperability between independent origins with consent, CORS and evidence. Built for the Cognizant Open Agentic Web Challenge. Repository: PLACEHOLDER. Demo profile: MVP Profile 0.3 (2026-11-18). No API key required for the deterministic scanner.

## Judge testing instructions

1. Open PLACEHOLDER (frontend URL).
2. Start a passive scan of the compatible fixture URL shown on the Overview page.
3. Select the scan in the header and visit Discovery, Conformance and Evidence.
4. Run an authorized active scan to see real browser consent and peer results.
5. Scan the misconfigured fixture to see concrete failures; scan the restricted one to see CORS denial.
6. Download the JSON and HTML reports. No sign-up or API key is needed.

## Troubleshooting

- **No scans appear:** ensure the API is running and `/api/health` returns `ok: true`.
- **Browser suite inconclusive:** start `npm run fixtures:dev`; verify Chromium (`npx playwright install --with-deps chromium`) and set `MESHPROBE_CHROME_LIBS` if the host lacks browser shared libraries.
- **All artifact checks FAIL with private-address errors:** `MESHPROBE_ALLOW_LOCAL_ORIGINS` must include fixture origins for local runs and must be unset in production.
- **Assistant chat needs a key:** deterministic explanations work without one; BYOK is optional and configured in the runtime settings panel.
