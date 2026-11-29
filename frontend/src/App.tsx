import { NavLink, Route, Routes, Link } from "react-router-dom";
import { ScanProvider, useScans } from "./hooks/useScanData.js";
import OverviewPage from "./pages/OverviewPage.js";
import ScannerPage from "./pages/ScannerPage.js";
import DiscoveryPage from "./pages/DiscoveryPage.js";
import ConformancePage from "./pages/ConformancePage.js";
import InteropPage from "./pages/InteropPage.js";
import SecurityPage from "./pages/SecurityPage.js";
import EvidencePage from "./pages/EvidencePage.js";
import AssistantPage from "./pages/AssistantPage.js";
import DocsPage from "./pages/DocsPage.js";

const NAV = [
  { to: "/", label: "Overview", end: true },
  { to: "/scanner", label: "Scanner" },
  { to: "/discovery", label: "Discovery" },
  { to: "/conformance", label: "Conformance" },
  { to: "/interoperability", label: "Interoperability" },
  { to: "/security", label: "Security" },
  { to: "/evidence", label: "Evidence" },
  { to: "/assistant", label: "Assistant" },
  { to: "/docs", label: "Methodology" },
];

function Header() {
  const { scans, current, select, error } = useScans();
  return (
    <header className="app-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="MeshProbe home">
          <span className="brand-mark" aria-hidden="true">◈</span>
          <span>MeshProbe</span>
          <span className="brand-sub">Open Agentic Web test workbench</span>
        </Link>
        <div className="scan-switcher">
          <label htmlFor="scan-select">Scan</label>
          <select
            id="scan-select"
            value={current?.id ?? ""}
            onChange={(e) => { if (e.target.value) void select(e.target.value); }}
          >
            <option value="">Select a recorded scan…</option>
            {scans.map((scan) => (
              <option key={scan.id} value={scan.id}>
                {scan.id} · {new URL(scan.targetUrl).host} · {scan.status}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error && <div className="header-error" role="alert">API: {error}</div>}
      <nav className="app-nav" aria-label="Primary navigation">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}

function Shell() {
  return (
    <div className="app-shell">
      <Header />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/scanner" element={<ScannerPage />} />
          <Route path="/discovery" element={<DiscoveryPage />} />
          <Route path="/conformance" element={<ConformancePage />} />
          <Route path="/interoperability" element={<InteropPage />} />
          <Route path="/security" element={<SecurityPage />} />
          <Route path="/evidence" element={<EvidencePage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="*" element={<OverviewPage />} />
        </Routes>
      </main>
      <footer className="app-footer">
        <span>MeshProbe · MVP Profile 0.3 (2026-11-18)</span>
        <span>Evidence-backed observations, not official certification.</span>
      </footer>
    </div>
  );
}

export default function App() {
  return <ScanProvider><Shell /></ScanProvider>;
}
