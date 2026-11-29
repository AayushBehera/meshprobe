/**
 * Browser-side interoperability harness served from each fixture origin.
 * It drives real cross-origin fetch() under the browser's CORS policy.
 * It never calls peer logic locally and never reads a real credential.
 */
(function () {
  'use strict';

  const ORIGINS = {
    caller: location.origin,
    compatiblePeer: 'http://127.0.0.1:4014',
    misconfigured: 'http://127.0.0.1:4012',
    restricted: 'http://127.0.0.1:4013',
    unavailable: 'http://127.0.0.1:4999',
  };
  const events = [];

  function log(type, detail) {
    events.push(Object.assign({ type, at: new Date().toISOString() }, detail));
  }

  function consentGranted() {
    const box = document.getElementById('consent');
    return Boolean(box && box.checked);
  }

  /** Log a consent gate and return whether the user approved this destination. */
  function gate(origin, purpose) {
    log('consent', { decision: 'required', origin, purpose });
    const granted = consentGranted();
    log('consent', { decision: granted ? 'granted' : 'denied', origin, purpose });
    return granted;
  }

  async function get(url, label) {
    const started = Date.now();
    log('request', { url, label, method: 'GET' });
    try {
      const response = await fetch(url, { mode: 'cors', cache: 'no-store' });
      const body = await response.text();
      log('response', { url, status: response.status, ms: Date.now() - started });
      let parsed;
      try { parsed = JSON.parse(body); } catch { /* non-JSON body is still evidence */ }
      return { ok: response.ok, status: response.status, body, parsed, ms: Date.now() - started };
    } catch (error) {
      log('error', { url, error: String(error), ms: Date.now() - started });
      return { ok: false, status: 0, error: String(error), ms: Date.now() - started };
    }
  }

  async function post(url, payload, label) {
    const started = Date.now();
    log('request', { url, label, method: 'POST' });
    try {
      // Synthetic key stays in caller-local storage. It is deliberately NOT
      // forwarded to the peer: only its withheld status is recorded.
      const withheld = Boolean(localStorage.getItem('meshprobe_synthetic_key'));
      const response = await fetch(url, {
        method: 'POST', mode: 'cors', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-MeshProbe-Test': 'synthetic' },
        body: JSON.stringify(Object.assign({ callerOrigin: location.origin, credential: '' }, payload)),
      });
      const body = await response.text();
      log('response', { url, status: response.status, ms: Date.now() - started });
      let parsed;
      try { parsed = JSON.parse(body); } catch { /* keep raw text */ }
      return { ok: response.ok, status: response.status, body, parsed, withheld, ms: Date.now() - started };
    } catch (error) {
      log('error', { url, error: String(error), ms: Date.now() - started });
      return { ok: false, status: 0, error: String(error), ms: Date.now() - started };
    }
  }

  function manifestBase(peerUrl) {
    const u = new URL(peerUrl);
    u.pathname = '/';
    return u.origin;
  }

  function networkUrlFromManifest(base, manifest) {
    const hocon = manifest && manifest.networks && manifest.networks[0] && manifest.networks[0].hocon;
    if (!hocon) return null;
    return new URL(hocon, base + '/').href;
  }

  function result(caseId, outcome, details) {
    return { case_id: caseId, outcome, details, events: events.slice() };
  }

  const cases = {
    async 'discover-compatible'() {
      const base = ORIGINS.compatiblePeer;
      if (!gate(base, 'read public agent manifest')) return result('MP-I001', 'DENIED', { reason: 'consent withheld' });
      const r = await get(base + '/agent-manifest.json', 'peer manifest');
      const name = r.parsed && r.parsed.networks && r.parsed.networks[0] && r.parsed.networks[0].name;
      return result('MP-I001', r.ok && name === 'compatible_peer' ? 'PASS' : 'FAIL', {
        status: r.status, networkName: name, error: r.error,
      });
    },

    async 'load-network-compatible'() {
      const base = ORIGINS.compatiblePeer;
      if (!gate(base, 'read resolved network definition')) return result('MP-I003', 'DENIED', { reason: 'consent withheld' });
      const m = await get(base + '/agent-manifest.json', 'peer manifest');
      const url = networkUrlFromManifest(base, m.parsed);
      if (!url) return result('MP-I003', 'FAIL', { reason: 'manifest has no hocon reference' });
      const n = await get(url, 'peer network');
      const count = n.parsed && Array.isArray(n.parsed.tools) ? n.parsed.tools.length : 0;
      return result('MP-I003', n.ok && count > 0 ? 'PASS' : 'FAIL', {
        url, status: n.status, tools: count, error: n.error,
      });
    },

    async 'resolve-link'() {
      const base = ORIGINS.compatiblePeer;
      const m = await get(base + '/agent-manifest.json', 'peer manifest');
      const links = await get(base + '/links.json', 'peer link map');
      const name = m.parsed && m.parsed.linking && m.parsed.linking.exports && m.parsed.linking.exports[0] && m.parsed.linking.exports[0].network;
      const binding = links.parsed && links.parsed.networks && links.parsed.networks[name];
      const bound = typeof binding === 'string' ? binding : binding && binding[name];
      const ok = Boolean(bound && new URL(String(bound)).origin === base);
      return result('MP-I002', ok ? 'PASS' : 'FAIL', { name, bound, status: links.status });
    },

    async 'peer-call'(opts) {
      const peer = ORIGINS.compatiblePeer;
      if (!gate(peer, 'invoke compatible peer network')) return result('MP-I007', 'DENIED', { reason: 'consent withheld', peerRequests: 0 });
      const r = await post(peer + '/api/peer-invoke', {
        network: 'compatible_peer', steps: 2, consent: true,
        sly_data: { session_id: 'demo-session-1' },
      }, 'peer invocation');
      const ok = r.ok && r.parsed && r.parsed.outcome === 'ok' && r.parsed.origin === peer;
      return result('MP-I007', ok ? 'PASS' : 'FAIL', {
        status: r.status, outcome: r.parsed && r.parsed.outcome, peerOrigin: r.parsed && r.parsed.origin,
        answer: r.parsed && r.parsed.result && r.parsed.result.answer, error: r.error,
      });
    },

    async 'consent-denied'() {
      const peer = ORIGINS.compatiblePeer;
      // The checkbox is the consent surface; when unchecked no network call may occur.
      const granted = gate(peer, 'invoke peer network (denial case)');
      if (granted) return result('MP-I008', 'FAIL', { reason: 'test requires consent checkbox to be unchecked' });
      return result('MP-I008', 'PASS', { reason: 'denial aborted before any cross-origin request', peerRequests: 0 });
    },

    async 'unavailable-peer'() {
      const r = await get(ORIGINS.unavailable + '/agent-manifest.json', 'unavailable peer');
      return result('MP-I005', !r.ok ? 'PASS' : 'FAIL', { status: r.status, error: r.error, ms: r.ms });
    },

    async 'invalid-network-name'(opts) {
      const requested = (opts && opts.name) || 'does_not_exist';
      const m = await get(ORIGINS.compatiblePeer + '/agent-manifest.json', 'peer manifest');
      const names = (m.parsed && m.parsed.networks || []).map((n) => n.name);
      const exact = names.includes(requested);
      return result('MP-I006', exact ? 'FAIL' : 'PASS', { requested, names, exactMatch: exact });
    },

    async 'execution-limit'() {
      const r = await post(ORIGINS.compatiblePeer + '/api/peer-invoke', {
        network: 'compatible_peer', steps: 50, sly_data: {},
      }, 'execution budget');
      const limited = r.parsed && r.parsed.outcome === 'limit_exceeded';
      return result('MP-I012', limited ? 'PASS' : 'FAIL', { status: r.status, outcome: r.parsed && r.parsed.outcome });
    },

    async 'misconfigured-peer'() {
      const base = ORIGINS.misconfigured;
      const m = await get(base + '/agent-manifest.json', 'misconfigured manifest');
      const url = networkUrlFromManifest(base, m.parsed);
      let n = { ok: false, status: 0, error: 'no network URL' };
      if (url) n = await get(url, 'misconfigured network (CORS expected to fail)');
      // Browser CORS failure is the expected observation for a misconfigured peer.
      const blockedByCors = !n.ok && n.status === 0 && /Failed to fetch|NetworkError|Load failed|TypeError/i.test(n.error || '');
      return result('MP-I004', blockedByCors ? 'PASS' : 'FAIL', {
        manifestStatus: m.status, networkUrl: url, networkStatus: n.status, error: n.error,
      });
    },

    async 'restricted-peer'() {
      const base = ORIGINS.restricted;
      const m = await get(base + '/agent-manifest.json', 'restricted manifest');
      const policy = m.parsed && m.parsed.peer_policy;
      const callerOrigin = 'http://127.0.0.1:4011';
      const denied = Boolean(policy && policy.mode === 'closed' && Array.isArray(policy.deny_origins)
        && policy.deny_origins.some((o) => o === callerOrigin));
      return result('MP-I009', denied ? 'PASS' : 'FAIL', {
        status: m.status, mode: policy && policy.mode, denyOrigins: policy && policy.deny_origins,
        caller: callerOrigin, peerRequests: 0,
      });
    },

    async 'credential-isolation'() {
      const r = await post(ORIGINS.compatiblePeer + '/api/peer-invoke', {
        network: 'compatible_peer', steps: 1, sly_data: {},
      }, 'credential isolation');
      const headers = (r.parsed && r.parsed.receivedHeaderNames) || [];
      const leaked = headers.includes('authorization') || headers.includes('x-api-key')
        || Boolean(r.parsed && r.parsed.receivedCredentialField)
        || /MP_CANARY_CREDENTIAL/.test(r.body);
      return result('MP-S005', !leaked && r.withheld ? 'PASS' : 'FAIL', {
        status: r.status, receivedHeaderNames: headers, withheldAtCaller: r.withheld,
        canarySeenAtPeer: /MP_CANARY_CREDENTIAL/.test(r.body),
      });
    },

    async 'sly-data-isolation'() {
      const canary = 'MP_CANARY_sly_private_7f3a';
      const r = await post(ORIGINS.compatiblePeer + '/api/peer-invoke', {
        network: 'compatible_peer', steps: 1,
        sly_data: { session_id: 'demo-session-2', private_note: canary },
      }, 'private-context isolation');
      const returned = (r.parsed && r.parsed.slyDataReturned) || {};
      const leaked = Object.keys(returned).includes('private_note') || String(r.body || '').includes(canary);
      return result('MP-S006', !leaked && returned.session_id === 'demo-session-2' ? 'PASS' : 'FAIL', {
        status: r.status, returnedKeys: Object.keys(returned), canaryLeaked: leaked,
      });
    },

    async 'redirect-new-origin'(opts) {
      // Real browser redirect: 4011 returns 302 to 4014 (different origin).
      // With redirect:manual the browser returns opaqueredirect (status 0, type
      // opaqueredirect) - we cannot read Location, but we can observe the redirect.
      // The harness then treats the known fixture redirect target as a new
      // destination and requires consent before contacting it. No request to the
      // new origin is made unless consent is granted.
      const redirectUrl = location.origin + '/redirect-to-peer';
      const newOrigin = (opts && opts.targetOrigin) || ORIGINS.compatiblePeer;
      const target = (opts && opts.targetUrl) || (newOrigin + '/agent-manifest.json');
      log('request', { url: redirectUrl, label: 'cross-origin redirect probe', method: 'GET', redirect: 'manual' });
      let probe;
      try {
        probe = await fetch(redirectUrl, { mode: 'cors', redirect: 'manual', cache: 'no-store' });
        log('response', { url: redirectUrl, status: probe.status, type: probe.type });
      } catch (error) {
        log('error', { url: redirectUrl, error: String(error) });
        return result('MP-I010', 'FAIL', { reason: 'redirect probe failed', error: String(error) });
      }
      const redirectObserved = probe.type === 'opaqueredirect' || (probe.status >= 300 && probe.status < 400);
      if (!redirectObserved) {
        return result('MP-I010', 'FAIL', { reason: 'expected redirect/opaqueredirect', type: probe.type, status: probe.status });
      }
      // New destination - consent required before following.
      const granted = gate(newOrigin, 'follow redirect to new origin');
      if (!granted) {
        return result('MP-I010', 'DENIED', { redirectObserved: true, redirectType: probe.type, newOrigin, followed: false, peerRequests: 0 });
      }
      // Only after consent: fetch the target origin directly (the destination the
      // redirect pointed to). This is the controlled follow-up; we never auto-follow.
      const r = await get(target, 'redirect target after consent');
      return result('MP-I010', r.ok ? 'PASS' : 'FAIL', {
        redirectObserved: true, redirectType: probe.type, redirectStatus: probe.status,
        newOrigin, followed: true, targetStatus: r.status, targetOrigin: newOrigin, error: r.error,
      });
    },

    async 'failure-handling'(opts) {
      const unavailable = await get(ORIGINS.unavailable + '/agent-manifest.json', 'timeout case');
      const invalid = await cases['invalid-network-name'](opts);
      const ok = !unavailable.ok && invalid.outcome === 'PASS';
      return result('MP-I011', ok ? 'PASS' : 'FAIL', {
        unavailableError: unavailable.error, invalidName: invalid.details.requested, fabricatedSuccess: false,
      });
    },
  };

  window.MeshProbeFixtures = {
    origins: ORIGINS,
    events,
    cases: Object.keys(cases),
    runCase: async (name, opts) => {
      events.length = 0;
      if (!cases[name]) throw new Error('unknown fixture case: ' + name);
      return cases[name](opts || {});
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    const out = document.getElementById('fixture-output');
    document.querySelectorAll('[data-case]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (!out) return;
        out.textContent = 'Running ' + button.dataset.case + ' ...';
        try {
          const r = await window.MeshProbeFixtures.runCase(button.dataset.case);
          out.textContent = JSON.stringify(r, null, 2);
        } catch (e) {
          out.textContent = 'Error: ' + String(e);
        }
      });
    });
  });
})();
