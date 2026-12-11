import { useCallback, useEffect, useState } from 'react';
import { fetchTransportStatus } from '../services/api.ts';
import type { TransportStatusResponse } from '../types/transit.ts';

export function useTransportStatus(pollIntervalMs = 20_000) {
  const [data, setData] = useState<TransportStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetchTransportStatus(signal);
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load transport status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);

    // Also poll quickly while static GTFS is still indexing on cold boot
    const timer = window.setInterval(() => {
      void refresh();
    }, pollIntervalMs);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [pollIntervalMs, refresh]);

  // If GTFS static is still loading on initial boot, re-check after 2.5s
  useEffect(() => {
    if (data && !data.gtfsStatic.loaded && data.gtfsStatic.loading) {
      const quickTimer = window.setTimeout(() => {
        void refresh();
      }, 2500);
      return () => window.clearTimeout(quickTimer);
    }
  }, [data, refresh]);

  return { data, loading, error, refresh: () => void refresh() };
}
