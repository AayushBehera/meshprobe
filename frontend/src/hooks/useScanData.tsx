import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../services/api.js";
import type { ScanListItem, ScanRecord } from "../types/scan.js";

interface ScanContextValue {
  scans: ScanListItem[];
  current: ScanRecord | null;
  loading: boolean;
  error: string;
  select: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  start: (input: { url: string; profile: string; authorized: boolean }) => Promise<string>;
  clearError: () => void;
}

const ScanContext = createContext<ScanContextValue | null>(null);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [scans, setScans] = useState<ScanListItem[]>([]);
  const [current, setCurrent] = useState<ScanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const pollRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await api.scans();
      setScans(result.scans);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const select = useCallback(async (id: string) => {
    try {
      const record = await api.scan(id);
      setCurrent(record);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const start = useCallback(async (input: { url: string; profile: string; authorized: boolean }) => {
    const created = await api.createScan(input);
    await refresh();
    await select(created.id);
    return created.id;
  }, [refresh, select]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!current || (current.status !== "running" && current.status !== "queued")) return;
    const timer = window.setInterval(async () => {
      try {
        const record = await api.scan(current.id);
        setCurrent(record);
        if (record.status !== "running" && record.status !== "queued") {
          if (timer) window.clearInterval(timer);
          pollRef.current = null;
          await refresh();
        }
      } catch { /* polling errors are shown on the next refresh */ }
    }, 1200);
    pollRef.current = timer;
    return () => {
      if (timer) window.clearInterval(timer);
      pollRef.current = null;
    };
  }, [current?.id, current?.status, refresh]);

  return (
    <ScanContext.Provider value={{
      scans, current, loading, error, select, refresh, start,
      clearError: () => setError(""),
    }}>
      {children}
    </ScanContext.Provider>
  );
}

export function useScans(): ScanContextValue {
  const value = useContext(ScanContext);
  if (!value) throw new Error("useScans must be used inside ScanProvider");
  return value;
}
