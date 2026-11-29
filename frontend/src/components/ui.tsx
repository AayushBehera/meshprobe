import type { ReactNode } from "react";
import type { CheckStatus, ScanSummary, Severity } from "../types/scan.js";

export function StatusPill({ status }: { status: CheckStatus | string }) {
  return <span className={`status-pill status-${String(status).toLowerCase()}`}>{status}</span>;
}

export function SeverityTag({ severity }: { severity: Severity }) {
  return <span className={`severity-tag severity-${severity}`}>{severity}</span>;
}

export function Card({ title, subtitle, children, action }: {
  title?: string; subtitle?: string; children: ReactNode; action?: ReactNode;
}) {
  return (
    <section className="card">
      {(title || action) && (
        <header className="card-header">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ title, message, action, children }: { title: string; message: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      <p>{message}</p>
      {children ?? action}
    </div>
  );
}

export function Loading({ label = "Working…" }: { label?: string }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return <div className="error-banner" role="alert"><strong>Error.</strong> {message}</div>;
}

export function SummaryStrip({ summary }: { summary: ScanSummary }) {
  const rate = summary.executedPassRate === null ? "n/a" : `${summary.executedPassRate}%`;
  const items: Array<[string, string | number, string]> = [
    ["Compatibility result", rate, "accent"],
    ["PASS", summary.pass, "pass"],
    ["FAIL", summary.fail, "fail"],
    ["WARNING", summary.warning, "warning"],
    ["SKIPPED", summary.skipped, "muted"],
    ["INCONCLUSIVE", summary.inconclusive, "inconclusive"],
  ];
  return (
    <div className="summary-strip">
      {items.map(([label, value, tone]) => (
        <div className={`summary-item tone-${tone}`} key={label}>
          <span className="summary-label">{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

export function KeyValue({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="kv">
      <dt>{label}</dt>
      <dd className={mono ? "mono" : undefined}>{value ?? "—"}</dd>
    </div>
  );
}

export function EvidenceList({ evidence }: { evidence: Array<{ evidence_id: string; kind: string; summary: string; captured_at: string; data: unknown; redacted?: boolean }> }) {
  if (!evidence.length) return <p className="muted">No evidence captured for this check.</p>;
  return (
    <details className="evidence-list">
      <summary>{evidence.length} evidence item{evidence.length === 1 ? "" : "s"}</summary>
      {evidence.map((e) => (
        <div className="evidence-item" key={e.evidence_id}>
          <div className="evidence-head">
            <code>{e.evidence_id}</code>
            <span className="tag">{e.kind}</span>
            <time>{new Date(e.captured_at).toLocaleString()}</time>
            {e.redacted && <span className="tag">redacted</span>}
          </div>
          <p>{e.summary}</p>
          <pre>{JSON.stringify(e.data, null, 2).slice(0, 1800)}</pre>
        </div>
      ))}
    </details>
  );
}
