/**
 * MeshProbe same-origin site actions.
 *
 * These actions are real: they call the MeshProbe API on this origin. They never
 * forward a user's BYOK credential, never contact a peer, and never decide a
 * conformance verdict — the deterministic engine does that.
 */

const API = "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    cache: "no-store",
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 2000) }; }
  if (!response.ok) return { ok: false, reason: body.error || `HTTP ${response.status}`, status: response.status };
  return { ok: true, data: body };
}

/** Register every action. Called by the official Cognizant runtime. */
export async function registerActions(actions) {
  actions.register({
    name: "list_scans",
    description: "List real MeshProbe scans recorded on this site with their ids, status and summary. Call this first when the developer asks about recent scans.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => {
      const result = await request("/scans");
      if (!result.ok) return result;
      return { ok: true, scans: result.data.scans };
    },
  });

  actions.register({
    name: "get_scan",
    description: "Retrieve one recorded scan by its id, including its deterministic checks, evidence references and summary. Use an id from website_list_scans.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["scanId"],
      properties: { scanId: { type: "string", description: "Exact scan id from website_list_scans." } },
    },
    execute: async (args) => {
      const result = await request(`/scans/${encodeURIComponent(args.scanId)}`);
      if (!result.ok) return result;
      const scan = result.data;
      return {
        ok: true,
        id: scan.id,
        targetUrl: scan.targetUrl,
        status: scan.status,
        summary: scan.summary,
        checks: (scan.checks || []).map((c) => ({
          check_id: c.check_id, name: c.check_name, status: c.status,
          observed: c.actual_observation, spec_section: c.spec_section,
          remediation: c.remediation, evidence: c.evidence.map((e) => e.evidence_id),
        })),
      };
    },
  });

  actions.register({
    name: "explain_finding",
    description: "Return a grounded, deterministic explanation and recorded remediation for one check in one real scan. Never fabricates evidence.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["scanId", "checkId"],
      properties: {
        scanId: { type: "string", description: "Exact scan id." },
        checkId: { type: "string", description: "Exact check id from website_get_scan, e.g. MP-B003." },
      },
    },
    execute: async (args) => {
      const result = await request("/assistant/explain", {
        method: "POST",
        body: JSON.stringify({ scanId: args.scanId, checkId: args.checkId }),
      });
      return result;
    },
  });

  actions.register({
    name: "start_authorized_scan",
    description: "Start a new MeshProbe scan. Only use this when the developer explicitly confirms they own the target or are authorized to test it. Passive profile needs no authorization flag; active and full profiles do. The browser asks for confirmation first.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["url", "profile", "authorized"],
      properties: {
        url: { type: "string", description: "HTTP(S) target URL." },
        profile: { type: "string", enum: ["passive", "active", "full"], description: "Testing profile." },
        authorized: { type: "boolean", description: "True only after explicit developer confirmation." },
      },
    },
    execute: async (args) => {
      if (args.profile !== "passive" && args.authorized !== true) {
        return { ok: false, reason: "Active testing requires explicit authorization." };
      }
      const result = await request("/scans", {
        method: "POST",
        body: JSON.stringify({ url: args.url, profile: args.profile, authorized: args.authorized === true }),
      });
      return result;
    },
  });
}
