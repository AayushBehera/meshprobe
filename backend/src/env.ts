/** Centralized backend environment configuration and validation. No secrets are logged. */

export interface AppEnv {
  nodeEnv: string;
  isProd: boolean;
  port: number;
  host: string;
  publicBaseUrl?: string;
  frontendOrigin?: string;
  allowedOrigins: string[];
  allowLocalOriginsRaw?: string;
  authorizationRequired: boolean;
  fixtureCallerUrl: string;
  fixtureUrls: { compatible?: string; misconfigured?: string; restricted?: string };
  databaseUrl?: string;
  sentryDsn?: string;
}

function read(name: string): string | undefined {
  const v = process.env[name];
  if (v === undefined) return undefined;
  const trimmed = v.trim();
  return trimmed === "" ? undefined : trimmed;
}

function parseBool(name: string, fallback: boolean): boolean {
  const v = read(name);
  if (v === undefined) return fallback;
  if (/^(1|true|yes|on)$/i.test(v)) return true;
  if (/^(0|false|no|off)$/i.test(v)) return false;
  throw new Error(`${name} must be a boolean (true/false), got "${v}"`);
}

function parsePort(v: string | undefined): number {
  const n = Number(v ?? "3001");
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`PORT must be an integer 1-65535, got "${v}"`);
  return n;
}

function parseUrl(name: string, v: string | undefined, opts?: { allowHttp?: boolean }): string | undefined {
  if (!v) return undefined;
  let u: URL;
  try { u = new URL(v); } catch { throw new Error(`${name} must be a valid URL`); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error(`${name} must use http/https`);
  if (!opts?.allowHttp && process.env.NODE_ENV === "production" && u.protocol !== "https:") {
    // allow loopback only when explicitly local-dev; prod public URLs should be https
    const host = u.hostname.toLowerCase();
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    if (!local) throw new Error(`${name} must use https in production`);
  }
  return u.origin;
}

function parseOriginList(name: string, v: string | undefined): string[] {
  if (!v) return [];
  return v.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    let u: URL;
    try { u = new URL(s); } catch { throw new Error(`${name} contains invalid origin "${s}"`); }
    if (!["http:", "https:"].includes(u.protocol)) throw new Error(`${name} contains invalid origin "${s}"`);
    return u.origin;
  });
}

export function loadEnv(): AppEnv {
  const nodeEnv = read("NODE_ENV") ?? "development";
  const isProd = nodeEnv === "production";
  const port = parsePort(read("PORT"));
  const host = read("HOST") ?? "0.0.0.0";

  const frontendOrigin = parseUrl("MESHPROBE_FRONTEND_ORIGIN", read("MESHPROBE_FRONTEND_ORIGIN"), { allowHttp: !isProd });
  const publicBaseUrl = parseUrl("MESHPROBE_PUBLIC_BASE_URL", read("MESHPROBE_PUBLIC_BASE_URL"), { allowHttp: !isProd });
  const allowedOrigins = parseOriginList("MESHPROBE_ALLOWED_ORIGINS", read("MESHPROBE_ALLOWED_ORIGINS"));
  if (frontendOrigin && !allowedOrigins.includes(frontendOrigin)) allowedOrigins.push(frontendOrigin);

  const allowLocalOriginsRaw = read("MESHPROBE_ALLOW_LOCAL_ORIGINS");
  // Reconcile proposed "false" default with existing comma-list semantics; core/config handles actual parsing.
  if (isProd && allowLocalOriginsRaw && !/^(false|0|no|off)$/i.test(allowLocalOriginsRaw)) {
    console.warn("[meshprobe] MESHPROBE_ALLOW_LOCAL_ORIGINS is set in production; ensure this is intentional and limited to controlled fixtures.");
  }

  const authorizationRequired = parseBool("MESHPROBE_AUTHORIZATION_REQUIRED", true);

  const fixtureCallerUrl = read("MESHPROBE_FIXTURE_CALLER_URL") ?? "http://127.0.0.1:4011/index.html";
  // Validate if set explicitly
  if (read("MESHPROBE_FIXTURE_CALLER_URL")) parseUrl("MESHPROBE_FIXTURE_CALLER_URL", fixtureCallerUrl, { allowHttp: true });

  return {
    nodeEnv,
    isProd,
    port,
    host,
    publicBaseUrl,
    frontendOrigin,
    allowedOrigins,
    allowLocalOriginsRaw,
    authorizationRequired,
    fixtureCallerUrl,
    fixtureUrls: {
      compatible: read("MESHPROBE_FIXTURE_COMPATIBLE_URL"),
      misconfigured: read("MESHPROBE_FIXTURE_MISCONFIGURED_URL"),
      restricted: read("MESHPROBE_FIXTURE_RESTRICTED_URL"),
    },
    databaseUrl: read("DATABASE_URL"),
    sentryDsn: read("SENTRY_DSN"),
  };
}

export function envSummary(env: AppEnv) {
  return {
    nodeEnv: env.nodeEnv,
    port: env.port,
    host: env.host,
    frontendOrigin: env.frontendOrigin ?? null,
    allowedOrigins: env.allowedOrigins,
    authorizationRequired: env.authorizationRequired,
    databaseConfigured: Boolean(env.databaseUrl),
    sentryConfigured: Boolean(env.sentryDsn),
    localOriginsConfigured: Boolean(env.allowLocalOriginsRaw && !/^(false|0|no|off)$/i.test(env.allowLocalOriginsRaw)),
  };
}
