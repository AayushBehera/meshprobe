/** Optional Sentry backend monitoring. No-op when SENTRY_DSN is unset or package unavailable. */

export interface SentryHandle {
  enabled: boolean;
  captureException: (err: unknown, context?: Record<string, unknown>) => void;
  close: () => Promise<void>;
}

const noop: SentryHandle = {
  enabled: false,
  captureException: () => {},
  close: async () => {},
};

export async function initSentry(env: { sentryDsn?: string; nodeEnv: string }): Promise<SentryHandle> {
  if (!env.sentryDsn) return noop;
  try {
    const mod = await import(/* @vite-ignore */ "@sentry/node" as string) as any;
    mod.init({
      dsn: env.sentryDsn,
      environment: env.nodeEnv,
      tracesSampleRate: 0,
      sendDefaultPii: false,
      beforeSend(event: any) {
        // Redact obvious sensitive fields.
        if (event.request?.data) event.request.data = "[redacted]";
        if (event.request?.cookies) event.request.cookies = undefined;
        return event;
      },
    });
    return {
      enabled: true,
      captureException: (err, context) => mod.captureException(err, context ? { extra: context } : undefined),
      close: async () => { await mod.close(2000); },
    };
  } catch (err) {
    console.warn("[meshprobe] Sentry configured but unavailable; continuing without it.", err instanceof Error ? err.message : String(err));
    return noop;
  }
}
