import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.tsx';
import { useTransportStatus } from './hooks/useTransportStatus.ts';
import { AboutPage } from './pages/AboutPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { JourneyPlannerPage } from './pages/JourneyPlannerPage.tsx';
import { LiveTrackingPage } from './pages/LiveTrackingPage.tsx';
import { RoutesPage } from './pages/RoutesPage.tsx';
import { StopsPage } from './pages/StopsPage.tsx';

export default function App() {
  const { data: status, loading: statusLoading, refresh } = useTransportStatus(20_000);

  return (
    <AppShell
      status={status}
      statusLoading={statusLoading}
      onRefreshStatus={refresh}
    >
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage status={status} statusLoading={statusLoading} />
          }
        />
        <Route path="/routes" element={<RoutesPage />} />
        <Route path="/stops" element={<StopsPage />} />
        <Route path="/live" element={<LiveTrackingPage />} />
        <Route path="/journey" element={<JourneyPlannerPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
