import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import './lib/i18n';
import App from './App';
import { captureLeadIdFromUrl } from './lib/crmLead';
import { useVisitStore } from './store/visitStore';

registerSW({ immediate: true });

async function enableMocking() {
  const configuredBase = import.meta.env.VITE_API_BASE;
  if (configuredBase && !configuredBase.startsWith('/')) {
    return;
  }
  const { worker } = await import('./mocks/browser');
  await worker.start({
    serviceWorker: {
      url: `${import.meta.env.BASE_URL}mockServiceWorker.js`,
    },
    onUnhandledRequest: 'bypass',
  });
}

// The application sends the RM a link with ?leadid=<CRM lead>. A link for a different lead
// starts a fresh visit so one lead's photos never go to another.
async function prepareLead() {
  if (captureLeadIdFromUrl()) {
    await useVisitStore.persist.rehydrate();
    await useVisitStore.getState().clearAllLocalData();
  }
}

Promise.all([enableMocking(), prepareLead()]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
