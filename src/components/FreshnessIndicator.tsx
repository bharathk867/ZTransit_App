import { AlertTriangle, CheckCircle2, WifiOff } from 'lucide-react';
import type { FeedFreshness } from '../types/transit.ts';

interface FreshnessIndicatorProps {
  freshness: FeedFreshness | undefined;
  ageSeconds?: number | null;
  compact?: boolean;
}

export function FreshnessIndicator({
  freshness,
  ageSeconds,
  compact = false,
}: FreshnessIndicatorProps) {
  if (!freshness) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
        Checking feed
      </span>
    );
  }

  if (freshness === 'LIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>LIVE</span>
        {!compact && typeof ageSeconds === 'number' && (
          <span className="font-mono font-normal text-slate-500">
            · {ageSeconds}s ago
          </span>
        )}
      </span>
    );
  }

  if (freshness === 'STALE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>STALE</span>
        {!compact && typeof ageSeconds === 'number' && (
          <span className="font-mono font-normal text-slate-500">
            · {Math.round(ageSeconds / 60)}m ago
          </span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>UNAVAILABLE</span>
    </span>
  );
}
