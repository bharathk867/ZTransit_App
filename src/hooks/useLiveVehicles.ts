import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchVehicles } from '../services/api.ts';
import type { VehiclesResponse } from '../types/transit.ts';

const POLL_INTERVAL_SECONDS = 20;

export function useLiveVehicles(filters: {
  routeId: string;
  q: string;
  onTripOnly: boolean;
  limit: number;
}) {
  const [data, setData] = useState<VehiclesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsToNextPoll, setSecondsToNextPoll] = useState<number>(POLL_INTERVAL_SECONDS);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (isManualOrBackground = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (isManualOrBackground) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const res = await fetchVehicles(
          {
            routeId: filters.routeId || undefined,
            q: filters.q || undefined,
            onTripOnly: filters.onTripOnly,
            limit: filters.limit,
          },
          controller.signal
        );
        setData(res);
        setError(res.error);
        setSecondsToNextPoll(POLL_INTERVAL_SECONDS);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to fetch live vehicles');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filters.routeId, filters.q, filters.onTripOnly, filters.limit]
  );

  useEffect(() => {
    void load(false);

    const pollTimer = window.setInterval(() => {
      void load(true);
    }, POLL_INTERVAL_SECONDS * 1000);

    const tickTimer = window.setInterval(() => {
      setSecondsToNextPoll((prev) => (prev <= 1 ? POLL_INTERVAL_SECONDS : prev - 1));
    }, 1000);

    return () => {
      abortRef.current?.abort();
      window.clearInterval(pollTimer);
      window.clearInterval(tickTimer);
    };
  }, [load]);

  return {
    data,
    loading,
    refreshing,
    error,
    secondsToNextPoll,
    refreshNow: () => void load(true),
  };
}
