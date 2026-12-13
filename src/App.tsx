import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useVisitStore } from './store/visitStore';
import { TokenGate } from './features/session/TokenGate';
import { VisitHome } from './features/home/VisitHome';
import { VisitDetails } from './features/details/VisitDetails';
import { LocationsList } from './features/locations/LocationsList';
import { PhotoCategoryGrid } from './features/photos/PhotoCategoryGrid';
import { FlqForm } from './features/flq/FlqForm';
import { QueriesList } from './features/queries/QueriesList';
import { Recommendation } from './features/recommend/Recommendation';
import { Review } from './features/review/Review';
import { DemoPanel } from './features/demo/DemoPanel';

function RequireSession({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const hasHydrated = useVisitStore((s) => s._hasHydrated);
  const context = useVisitStore((s) => s.context);
  const submissionSuccess = useVisitStore((s) => s.submissionSuccess);

  const hasTokenInUrl =
    location.hash.includes('t=') || location.search.includes('t=');

  if (!hasHydrated && !hasTokenInUrl) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-bg text-14 text-muted">
        Restoring encrypted site visit session...
      </div>
    );
  }

  if (hasTokenInUrl || (!context && !submissionSuccess)) {
    return <TokenGate />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/sv" replace />} />
        <Route path="/sv/gate" element={<TokenGate />} />
        <Route
          path="/sv"
          element={
            <RequireSession>
              <VisitHome />
            </RequireSession>
          }
        />
        <Route
          path="/sv/details"
          element={
            <RequireSession>
              <VisitDetails />
            </RequireSession>
          }
        />
        <Route
          path="/sv/locations"
          element={
            <RequireSession>
              <LocationsList />
            </RequireSession>
          }
        />
        <Route
          path="/sv/photos"
          element={
            <RequireSession>
              <PhotoCategoryGrid />
            </RequireSession>
          }
        />
        <Route
          path="/sv/flq"
          element={
            <RequireSession>
              <FlqForm />
            </RequireSession>
          }
        />
        <Route
          path="/sv/queries"
          element={
            <RequireSession>
              <QueriesList />
            </RequireSession>
          }
        />
        <Route
          path="/sv/recommend"
          element={
            <RequireSession>
              <Recommendation />
            </RequireSession>
          }
        />
        <Route
          path="/sv/review"
          element={
            <RequireSession>
              <Review />
            </RequireSession>
          }
        />
        <Route path="*" element={<Navigate to="/sv" replace />} />
      </Routes>
      <DemoPanel />
    </BrowserRouter>
  );
}

export default App;
