// Reads MeshProbe shares with independently hosted peers through its action bridge.
// Only public scan observations are shared. No credentials, no private context,
// no active testing and no writes are available to a caller.
const CALLERS = ['http://127.0.0.1:4011', 'http://127.0.0.1:4014'];

async function readScan(scanId) {
  const response = await fetch(`/api/scans/${encodeURIComponent(scanId)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return { ok: false, reason: `HTTP ${response.status}` };
  const scan = await response.json();
  return {
    ok: true,
    scan_id: scan.id,
    status: scan.status,
    summary: scan.summary,
    checks: (scan.checks ?? []).map((c) => ({
      id: c.check_id, status: c.status, severity: c.severity,
      observed: c.actual_observation, spec_section: c.spec_section,
    })),
  };
}

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: 'get_scan_summary',
      description: 'Read a public MeshProbe scan summary by scan id. Returns status, counts and non-sensitive check outcomes. No credentials, no private context, no writes.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: CALLERS,
      inputSchema: {
        type: 'object',
        properties: { scan_id: { type: 'string' } },
        required: ['scan_id'],
        additionalProperties: false,
      },
      execute: async ({ scan_id }) => readScan(String(scan_id ?? '')),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
