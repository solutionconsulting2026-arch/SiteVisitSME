import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useVisitStore } from './store/visitStore';
import { TokenGate } from './features/session/TokenGate';
import { VisitHome } from './features/home/VisitHome';
import { LocationsList } from './features/locations/LocationsList';
import { PhotoCategoryGrid } from './features/photos/PhotoCategoryGrid';
import { FlqForm } from './features/flq/FlqForm';
import { QueriesList } from './features/queries/QueriesList';
import { Review } from './features/review/Review';
import { AiReview } from './features/ai/AiReview';
import { DemoPanel } from './features/demo/DemoPanel';

// The Demo panel is hidden from RMs. Open any page with ?demo=1 to show it for the session.
const showDemo = (() => {
  try {
    if (new URLSearchParams(window.location.search).has('demo')) sessionStorage.setItem('sv-demo', '1');
    return sessionStorage.getItem('sv-demo') === '1';
  } catch {
    return false;
  }
})();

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
        <Route path="/sv/details" element={<Navigate to="/sv/locations" replace />} />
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
          path="/sv/ai"
          element={
            <RequireSession>
              <AiReview />
            </RequireSession>
          }
        />
        <Route path="/sv/recommend" element={<Navigate to="/sv/review" replace />} />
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
      {showDemo && <DemoPanel />}
    </BrowserRouter>
  );
}

export default App;
