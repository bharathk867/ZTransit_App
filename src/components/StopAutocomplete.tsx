import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { searchStops } from '../services/api.ts';
import type { StopSummary } from '../types/transit.ts';

interface StopAutocompleteProps {
  id: string;
  label: string;
  placeholder: string;
  selectedStop: StopSummary | null;
  onSelect: (stop: StopSummary | null) => void;
}

export function StopAutocomplete({
  id,
  label,
  placeholder,
  selectedStop,
  onSelect,
}: StopAutocompleteProps) {
  const [inputValue, setInputValue] = useState(selectedStop?.stopName ?? '');
  const [results, setResults] = useState<StopSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(
      selectedStop ? `${selectedStop.stopName} (${selectedStop.stopId})` : ''
    );
  }, [selectedStop]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    const query =
      selectedStop &&
      inputValue === `${selectedStop.stopName} (${selectedStop.stopId})`
        ? selectedStop.stopName
        : inputValue.trim();

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await searchStops(
          { q: query, limit: 15 },
          controller.signal
        );
        setResults(res.stops);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to search stops');
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [inputValue, open, selectedStop]);

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700 mb-1.5"
      >
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          value={inputValue}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setInputValue(e.target.value);
            if (selectedStop) {
              onSelect(null);
            }
            setOpen(true);
          }}
          className="w-full h-11 rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 transition-colors"
        />
        {loading ? (
          <Loader2
            className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-700 animate-spin"
            aria-hidden="true"
          />
        ) : (
          inputValue && (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onClick={() => {
                setInputValue('');
                onSelect(null);
                setOpen(true);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <X className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute z-50 mt-1.5 w-full max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100"
        >
          {error ? (
            <div className="px-3.5 py-3 text-xs text-red-700">{error}</div>
          ) : results.length === 0 && !loading ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">
              No bus stops found matching "{inputValue}"
            </div>
          ) : (
            results.map((stop) => (
              <button
                key={stop.stopId}
                type="button"
                role="option"
                aria-selected={selectedStop?.stopId === stop.stopId}
                onClick={() => {
                  onSelect(stop);
                  setInputValue(`${stop.stopName} (${stop.stopId})`);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/70 focus-visible:bg-blue-50 focus-visible:outline-none transition-colors flex items-start gap-2.5"
              >
                <MapPin
                  className="h-4 w-4 text-blue-700 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {stop.stopName}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    {stop.stopId} · {stop.routesCount} routes ·{' '}
                    {stop.stopLat.toFixed(4)}, {stop.stopLon.toFixed(4)}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
