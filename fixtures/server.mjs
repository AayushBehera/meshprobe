/**
 * MeshProbe fixture host. Serves three fixture profiles on four distinct
 * browser origins (compat caller 4011, misconfigured 4012, restricted 4013,
 * compat peer 4014) with the CORS behaviour each profile is designed to test.
 *
 * Only synthetic data is used. This server never sees a real LLM credential.
 */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MOUNTS = [
  { port: 4011, dir: 'peer1-compatible', cors: true, networkCors: true },
  { port: 4014, dir: 'peer1-compatible', cors: true, networkCors: true },
  { port: 4012, dir: 'peer2-misconfigured', cors: true, networkCors: false },
  { port: 4013, dir: 'peer3-restricted', cors: true, networkCors: true },
  // Richer demo fixtures: multiple deliberate faults / strict CORS denial.
  { port: 4101, dir: 'compatible-site', cors: true, networkCors: true },
  { port: 4102, dir: 'misconfigured-site', cors: true, networkCors: true },
  { port: 4103, dir: 'restricted-site', cors: false, networkCors: false },
  { port: 4104, dir: 'reference-peer', cors: true, networkCors: true },
];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function corsHeaders(mount, req) {
  const h = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-MeshProbe-Test',
    'Cache-Control': 'no-store',
  };
  if (!mount.cors) delete h['Access-Control-Allow-Origin'];
  return h;
}

function send(res, status, body, headers = {}, contentType = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': contentType, ...headers });
  res.end(body);
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64 * 1024) throw new Error('body too large');
  }
  return body ? JSON.parse(body) : {};
}

/** Synthetic peer invocation. Echoes only header NAMES, never values. */
function peerInvoke(req, res, mount, input, headers) {
  const origin = `${req.headers['x-forwarded-proto'] ?? 'http'}://${req.headers.host}`;
  const steps = Number(input.steps ?? 1);
  const policy = mount.dir === 'peer3-restricted'
    ? { mode: 'closed', denyOrigins: ['http://127.0.0.1:4011', 'http://127.0.0.1:4014'] }
    : { mode: 'open', denyOrigins: [] };
  const caller = String(input.callerOrigin ?? '');
  if (policy.mode === 'closed' && policy.denyOrigins.some((o) => o === caller || caller.startsWith(o))) {
    return send(res, 403, JSON.stringify({
      outcome: 'denied', reason: 'peer_policy denies caller origin', origin, caller,
      receivedHeaderNames: Object.keys(req.headers).map((k) => k.toLowerCase()),
    }), headers);
  }
  if (!Number.isFinite(steps) || steps > 5 || steps < 1) {
    return send(res, 400, JSON.stringify({
      outcome: 'limit_exceeded', reason: 'max_steps=5 exceeded', origin, steps,
      receivedHeaderNames: Object.keys(req.headers).map((k) => k.toLowerCase()),
    }), headers);
  }
  const sly = input.sly_data && typeof input.sly_data === 'object' ? input.sly_data : {};
  const allowed = ['session_id'];
  const filtered = Object.fromEntries(Object.entries(sly).filter(([k]) => allowed.includes(k)));
  return send(res, 200, JSON.stringify({
    outcome: 'ok', origin, network: String(input.network ?? ''), steps,
    result: { answer: `peer ${mount.dir} handled ${steps} step(s) for network ${input.network ?? ''}` },
    slyDataReturned: filtered,
    receivedHeaderNames: Object.keys(req.headers).map((k) => k.toLowerCase()),
    receivedCredentialField: typeof input.credential === 'string' && input.credential.length > 0,
  }), headers);
}

function createServer(mount) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const headers = corsHeaders(mount, req);
    if (req.method === 'OPTIONS') return send(res, 204, '', headers);
    if (url.pathname === '/api/health') {
      return send(res, 200, JSON.stringify({ ok: true, fixture: mount.dir, port: mount.port }), headers);
    }
    if (url.pathname === '/api/peer-invoke' && req.method === 'POST') {
      try {
        return peerInvoke(req, res, mount, await readBody(req), headers);
      } catch (e) {
        return send(res, 400, JSON.stringify({ outcome: 'bad_request', error: String(e) }), headers);
      }
    }
    // Controlled cross-origin redirect for MP-I010. The target is always a fixed
    // fixture origin so the test never becomes an open redirect.
    if (url.pathname === '/redirect-to-peer') {
      const target = 'http://127.0.0.1:4014/agent-manifest.json';
      res.writeHead(302, { ...headers, Location: target });
      return res.end('');
    }
    let rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    // Peer-network URLs follow the spec convention: final path component is the
    // published network name. Map them to the manifest's resolved artifact.
    const nameRoutes = {
      '/compatible_peer': '/compatible_peer.network.json',
      '/misconfigured_network': '/misconfigured_network.network.json',
      '/restricted_peer': '/restricted_peer.network.json',
    };
    if (nameRoutes[rel]) rel = nameRoutes[rel];
    const shared = rel === '/harness.js' || rel === '/styles.css';
    const base = shared ? path.join(ROOT, 'shared') : path.join(ROOT, mount.dir);
    const relPath = path.normalize(rel).replace(/^(\.\.[\/\\])+/, '');
    let filePath = path.join(base, relPath);
    if (!filePath.startsWith(base)) return send(res, 403, 'forbidden', headers);
    // Peer-network URL convention: a bare final path component is the network
    // name; map it to the resolved <name>.network.json artifact.
    if (!path.extname(relPath) && relPath !== '/' && !(await stat(filePath).catch(() => null))) {
      const resolved = path.join(base, `${relPath}.network.json`);
      if (resolved.startsWith(base) && (await stat(resolved).catch(() => null))) filePath = resolved;
    }
    try {
      const info = await stat(filePath);
      if (!info.isFile()) throw new Error('not a file');
      const body = await readFile(filePath);
      const isNetwork = /\.network\.json$/.test(filePath);
      const h = { ...headers };
      if (isNetwork && !mount.networkCors) delete h['Access-Control-Allow-Origin'];
      send(res, 200, body, h, TYPES[path.extname(filePath)] ?? 'application/octet-stream');
    } catch {
      send(res, 404, JSON.stringify({ error: 'not found', path: rel }), headers);
    }
  });
}

const servers = MOUNTS.map((mount) => {
  const server = createServer(mount);
  server.listen(mount.port, '127.0.0.1', () =>
    console.log(`fixture ${mount.dir} listening on http://127.0.0.1:${mount.port}`));
  return server;
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    servers.forEach((s) => s.close());
    process.exit(0);
  });
}
