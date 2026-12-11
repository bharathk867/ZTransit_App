import {
  Bus,
  Compass,
  Info,
  LayoutDashboard,
  MapPin,
  Menu,
  Radio,
  RefreshCw,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { TransportStatusResponse } from '../types/transit.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { FreshnessIndicator } from './FreshnessIndicator.tsx';

interface AppShellProps {
  children: ReactNode;
  status: TransportStatusResponse | null;
  statusLoading: boolean;
  onRefreshStatus: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/routes', label: 'Bus Routes', icon: Bus },
  { to: '/stops', label: 'Bus Stops', icon: MapPin },
  { to: '/live', label: 'Live Tracking', icon: Radio },
  { to: '/journey', label: 'Journey Planner', icon: Compass },
  { to: '/about', label: 'About & Sources', icon: Info },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Transport Overview',
  '/routes': 'Bus Route Explorer',
  '/stops': 'Bus Stop Explorer',
  '/live': 'Live Bus Tracking',
  '/journey': 'Journey Planner',
  '/about': 'About & Data Sources',
};

export function AppShell({
  children,
  status,
  statusLoading,
  onRefreshStatus,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'ZTransit';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <NavLink
            to="/"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
          >
            <BrandLogo dark />
          </NavLink>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 px-3 py-5 space-y-1 overflow-y-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-slate-800 text-xs text-slate-400 space-y-1">
          <div className="font-medium text-slate-200">Chennai MTC Network</div>
          <div>GTFS Static &amp; Reclaim RT</div>
          <div className="font-mono text-[11px] text-slate-400">
            {status?.gtfsStatic.loaded && status.gtfsStatic.stats
              ? `${status.gtfsStatic.stats.routes.toLocaleString()} routes · ${status.gtfsStatic.stats.stops.toLocaleString()} stops`
              : 'Indexing GTFS feed...'}
          </div>
        </div>
      </aside>

      {/* Mobile Header (compact, <=15% viewport height) */}
      <header className="lg:hidden sticky top-0 z-40 h-14 bg-slate-900 text-white border-b border-slate-800 px-4 flex items-center justify-between gap-4">
        <NavLink to="/" onClick={() => setMobileMenuOpen(false)}>
          <BrandLogo dark />
        </NavLink>
        <div className="flex items-center gap-3">
          <div className="bg-white/95 px-2.5 py-1 rounded-md">
            <FreshnessIndicator
              freshness={status?.realtime.freshness}
              compact
            />
          </div>
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-14 z-30 bg-slate-900/50 backdrop-blur-xs">
          <nav
            aria-label="Mobile navigation"
            className="bg-slate-900 text-white border-b border-slate-800 px-4 py-4 space-y-1 shadow-xl"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen min-w-0">
        {/* Desktop Top Header */}
        <header className="hidden lg:flex h-16 bg-white border-b border-slate-200 px-8 items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display text-base font-semibold text-slate-900 truncate">
              {pageTitle}
            </h1>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="text-xs text-slate-500 whitespace-nowrap">
              Chennai MTC Public Transit
            </span>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <FreshnessIndicator
              freshness={status?.realtime.freshness}
              ageSeconds={status?.realtime.feedAgeSeconds}
            />
            <button
              type="button"
              onClick={onRefreshStatus}
              disabled={statusLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh Status</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-8 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            ZTransit Public Transport Assistant · Chennai MTC GTFS Static &amp;
            Reclaim Chennai GTFS-Realtime
          </div>
          <div>
            Map tiles &copy;{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="text-blue-700 hover:underline"
            >
              OpenStreetMap contributors
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
