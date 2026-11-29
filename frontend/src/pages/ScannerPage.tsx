import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useScans } from "../hooks/useScanData.js";
import { api } from "../services/api.js";
import { Card, ErrorBanner, Loading, StatusPill, SummaryStrip } from "../components/ui.js";
import type { TestProfile } from "../types/scan.js";

const FIXTURES = [
  import.meta.env.VITE_FIXTURE_COMPATIBLE_URL,
  import.meta.env.VITE_FIXTURE_MISCONFIGURED_URL,
  import.meta.env.VITE_FIXTURE_RESTRICTED_URL,
].filter((url): url is string => Boolean(url));
const DEFAULT_TARGET = FIXTURES[0] ?? "";

export default function ScannerPage() {
  const { start, current, error } = useScans();
  const [url, setUrl] = useState(DEFAULT_TARGET);
  const [profile, setProfile] = useState<TestProfile>("passive");
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");

  const validate = (): string => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "Only http and https URLs are supported.";
      if (!parsed.hostname) return "Enter a hostname.";
      return "";
    } catch { return "Enter a valid absolute URL, for example https://example.com/."; }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = validate();
    if (problem) { setLocalError(problem); return; }
    if (profile !== "passive" && !authorized) {
      setLocalError("You must confirm you own the target or are authorized to test it.");
      return;
    }
    setLocalError("");
    setBusy(true);
    try { await start({ url, profile, authorized }); }
    catch (e) { setLocalError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="page-stack">
      <div className="page-title">
        <span className="eyebrow">Scan entry</span>
        <h1>Scanner</h1>
        <p>Passive discovery is the default. Active browser tests require an explicit authorization acknowledgement.</p>
      </div>

      <div className="two-column scanner-layout">
        <Card title="Start a scan" subtitle="The deterministic engine runs without any LLM key.">
          <form onSubmit={submit} className="form-stack">
            <label htmlFor="target-url">Target URL</label>
            <input id="target-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-agentic-site.example/" autoComplete="url" />
            <p className="hint">Try a demo fixture: {FIXTURES.map((fixture, i) => (
              <button type="button" className="inline-link" key={fixture} onClick={() => setUrl(fixture)}>fixture {i + 1}</button>
            ))}</p>

            <fieldset>
              <legend>Testing profile</legend>
              <div className="radio-row">
                {(["passive", "active", "full"] as TestProfile[]).map((option) => (
                  <label key={option} className={profile === option ? "radio-card selected" : "radio-card"}>
                    <input type="radio" name="profile" value={option} checked={profile === option} onChange={() => setProfile(option)} />
                    <span><strong>{option}</strong><small>{option === "passive" ? "Discovery + deterministic checks" : option === "active" ? "Adds real browser interoperability" : "All checks and full evidence"}</small></span>
                  </label>
                ))}
              </div>
            </fieldset>

            {profile !== "passive" && (
              <label className="checkbox-row">
                <input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
                <span>I own this target or have explicit authorization to run active interoperability tests against it.</span>
              </label>
            )}

            {(localError || error) && <ErrorBanner message={localError || error} />}
            <button className="button primary" type="submit" disabled={busy}>
              {busy ? "Starting…" : "Start scan"}
            </button>
          </form>
        </Card>

        <Card title="Current scan" subtitle="Progress is polled from the API; no results are pre-filled.">
          {!current ? <p className="muted">No scan selected. Start one or choose a recorded scan above.</p> : (
            <div className="stack">
              <div className="scan-head">
                <code>{current.id}</code>
                <StatusPill status={current.status} />
              </div>
              <p className="mono break">{current.targetUrl}</p>
              <div className="progress" role="progressbar" aria-valuenow={current.progress} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${current.progress}%` }} />
              </div>
              <p className="muted">Stage: <strong>{current.stage}</strong> · profile: {current.profile} · authorized: {String(current.authorized)}</p>
              {current.status === "running" || current.status === "queued" ? <Loading label="Executing checks in the engine…" /> : null}
              {current.error && <ErrorBanner message={current.error} />}
              {current.status === "completed" && (
                <>
                  <SummaryStrip summary={current.summary} />
                  <div className="button-row">
                    <Link className="button ghost" to="/conformance">View checks</Link>
                    <Link className="button ghost" to="/discovery">View discovery</Link>
                    <a className="button ghost" href={api.reportUrl(current.id, "json")} download>Download JSON</a>
                    <a className="button ghost" href={api.reportUrl(current.id, "html")} target="_blank" rel="noreferrer">Open HTML report</a>
                  </div>
                </>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
