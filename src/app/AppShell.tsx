import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { theme } from '../theme';
import { svApi } from '../lib/api';
import { overallCompletionPct, sectionStatus } from '../lib/svRules';
import { getLeadId } from '../lib/crmLead';
import { processSubmissionQueue } from '../store/queue';
import { useVisitStore } from '../store/visitStore';
import type { SectionId } from '../types/sv';
import { Button } from '../components/Button';
import { SheetModal } from '../components/SheetModal';
import { ToastContainer } from '../components/Toast';

export const CHECKLIST_SECTIONS: { id: SectionId; path: string; label: string }[] = [
  { id: 'locations', path: '/sv/locations', label: '1. Business & locations' },
  { id: 'photos', path: '/sv/photos', label: '2. Site photos' },
  { id: 'flq', path: '/sv/flq', label: '3. Forced Labour (FLQ)' },
  { id: 'queries', path: '/sv/queries', label: '4. Valuation & covenants' },
  { id: 'ai', path: '/sv/ai', label: '5. AI review' },
  { id: 'review', path: '/sv/review', label: '6. Review & submit' },
];

interface AppShellProps {
  children: React.ReactNode;
  showWorkspaceRails?: boolean;
  stickyBar?: React.ReactNode;
}

export function AppShell({
  children,
  showWorkspaceRails = true,
  stickyBar,
}: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const forceOffline = useVisitStore((s) => s.forceOffline);
  const lastSavedAt = useVisitStore((s) => s.lastSavedAt);
  const setLastSavedAt = useVisitStore((s) => s.setLastSavedAt);
  const clearAllLocalData = useVisitStore((s) => s.clearAllLocalData);

  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [idleWarnOpen, setIdleWarnOpen] = useState(false);
  const [idleSecLeft, setIdleSecLeft] = useState(60);
  const idleRef = useRef<number | null>(null);

  const effectiveOnline = online && !forceOffline;
  const queuedCount =
    draft?.submission?.status === 'QUEUED' || draft?.submission?.status === 'FAILED' ? 1 : 0;
  const isSyncing = draft?.submission?.status === 'UPLOADING';

  // Online/offline listeners + auto-flush offline queue
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      const st = useVisitStore.getState();
      if (
        !st.forceOffline &&
        (st.draft?.submission?.status === 'QUEUED' || st.draft?.submission?.status === 'FAILED')
      ) {
        processSubmissionQueue();
      }
    };
    const onOffline = () => setOnline(false);
    const onFocus = () => {
      const st = useVisitStore.getState();
      if (
        navigator.onLine &&
        !st.forceOffline &&
        (st.draft?.submission?.status === 'QUEUED' || st.draft?.submission?.status === 'FAILED')
      ) {
        processSubmissionQueue();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Retry queue immediately when forceOffline is toggled back off
  useEffect(() => {
    if (effectiveOnline && draft?.submission?.status === 'QUEUED') {
      processSubmissionQueue();
    }
  }, [effectiveOnline, draft?.submission?.status]);

  // Autosave every 20 seconds when online
  useEffect(() => {
    if (!draft || !context || !effectiveOnline) return;
    const interval = window.setInterval(async () => {
      try {
        const currentDraft = useVisitStore.getState().draft;
        if (!currentDraft) return;
        const res = await svApi.saveDraft(currentDraft.visitId, currentDraft);
        setLastSavedAt(res.savedAt);
      } catch {
        // ignore transient autosave failure
      }
    }, 20000);
    return () => window.clearInterval(interval);
  }, [draft?.visitId, context?.appRef, effectiveOnline, setLastSavedAt]);

  // 20-minute idle timeout
  useEffect(() => {
    if (!context) return;
    const resetTimer = () => {
      if (idleWarnOpen) return;
      if (idleRef.current) window.clearTimeout(idleRef.current);
      idleRef.current = window.setTimeout(() => {
        setIdleSecLeft(60);
        setIdleWarnOpen(true);
      }, 20 * 60 * 1000);
    };
    const evts = ['mousemove', 'keydown', 'click', 'touchstart'];
    evts.forEach((e) => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (idleRef.current) window.clearTimeout(idleRef.current);
      evts.forEach((e) => window.removeEventListener(e, resetTimer));
    };
  }, [context, idleWarnOpen]);

  useEffect(() => {
    if (!idleWarnOpen) return;
    const t = window.setInterval(() => {
      setIdleSecLeft((s) => {
        if (s <= 1) {
          window.clearInterval(t);
          setIdleWarnOpen(false);
          clearAllLocalData().then(() => navigate('/sv/gate'));
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [idleWarnOpen, clearAllLocalData, navigate]);

  const completionPct = draft && context ? overallCompletionPct(draft, context) : 0;
  const leadId = getLeadId();

  return (
    <div className="min-h-[100dvh] flex flex-col bg-bg text-ink">
      {/* RHB corporate accent bar */}
      <div className="h-1 w-full flex" aria-hidden="true">
        <div className="h-full flex-1 bg-primary" />
        <div className="h-full w-16 shrink-0 bg-accent" />
      </div>

      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/sv"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src={theme.brand.logoSrc}
              alt={theme.brand.logoAlt}
              className="h-7 sm:h-8 w-auto object-contain"
            />
            <span className="h-5 w-px bg-line" aria-hidden="true" />
            <span className="text-14 sm:text-16 font-semibold text-ink tracking-tight">
              {theme.brand.portalTitle}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            {lastSavedAt && (
              <span className="hidden sm:inline text-12 text-muted tabular-nums">
                Saved{' '}
                {new Date(lastSavedAt).toLocaleTimeString('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
            <div
              role="status"
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-12 font-medium ${
                isSyncing
                  ? 'bg-primary text-white'
                  : effectiveOnline
                    ? 'bg-primary-soft text-primary'
                    : 'bg-warning text-white'
              }`}
            >
              {isSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : effectiveOnline ? (
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isSyncing ? 'Syncing' : effectiveOnline ? 'Online' : 'Offline'}
                {queuedCount > 0 ? ` (${queuedCount})` : ''}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 mx-auto w-full max-w-[1200px] px-4 py-5 sm:px-6 sm:py-6 ${
          stickyBar ? 'pb-28 sm:pb-8' : ''
        }`}
      >
        {showWorkspaceRails && context && draft ? (
          <div className="grid grid-cols-1 sm:grid-cols-[260px_minmax(0,760px)] gap-6 items-start justify-center">
            {/* Tablet & Desktop Left Checklist Rail */}
            <aside className="hidden sm:block sticky top-20 rounded-card border border-line bg-surface p-3.5 space-y-2">
              <div className="px-2 pb-3 border-b border-line space-y-0.5">
                <p className="text-14 font-semibold text-ink leading-snug">{context.companyName}</p>
                <p className="text-12 text-muted tabular-nums">
                  {context.appRef}
                  {leadId ? ` · CRM lead #${leadId}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between px-2 pb-2 border-b border-line">
                <span className="text-12 font-semibold uppercase tracking-wide text-muted">
                  Checklist
                </span>
                <span className="text-12 font-bold text-primary tabular-nums">
                  {completionPct}%
                </span>
              </div>
              <nav aria-label="Site visit sections" className="space-y-1">
                <Link
                  to="/sv"
                  className={`flex items-center justify-between rounded-lg px-3 min-h-[44px] text-14 font-medium ${
                    location.pathname === '/sv'
                      ? 'bg-primary-soft text-primary'
                      : 'text-ink hover:bg-bg'
                  }`}
                >
                  <span>Visit overview</span>
                </Link>
                {CHECKLIST_SECTIONS.map((sec) => {
                  const st = sectionStatus(sec.id, draft, context);
                  const active = location.pathname.startsWith(sec.path);
                  return (
                    <Link
                      key={sec.id}
                      to={sec.path}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 min-h-[44px] text-14 transition-colors ${
                        active
                          ? 'bg-primary-soft font-semibold text-primary'
                          : 'text-ink hover:bg-bg'
                      }`}
                    >
                      <span className="truncate">{sec.label}</span>
                      {st === 'DONE' && (
                        <Check className="h-4 w-4 text-success shrink-0 animate-tick" aria-label="Done" />
                      )}
                      {st === 'HAS_ISSUES' && (
                        <AlertTriangle className="h-4 w-4 text-danger shrink-0" aria-label="Has issues" />
                      )}
                      {st === 'IN_PROGRESS' && (
                        <span className="h-2 w-2 rounded-full bg-warning shrink-0" aria-label="In progress" />
                      )}
                    </Link>
                  );
                })}
              </nav>
            </aside>

            {/* Center Form Column */}
            <div className="min-w-0 w-full">{children}</div>

          </div>
        ) : (
          <div>{children}</div>
        )}
      </main>

      {stickyBar}

      <SheetModal
        open={idleWarnOpen}
        onClose={() => setIdleWarnOpen(false)}
        title="Session timeout warning"
        description="You have been inactive for 20 minutes. For data security, your local encrypted draft will be cleared soon."
      >
        <div className="space-y-4">
          <p className="text-14 font-medium text-warning">
            Signing out and clearing local data in{' '}
            <span className="font-bold tabular-nums">{idleSecLeft}s</span>
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIdleWarnOpen(false);
                clearAllLocalData().then(() => navigate('/sv/gate'));
              }}
            >
              Sign out now
            </Button>
            <Button onClick={() => setIdleWarnOpen(false)}>Keep working</Button>
          </div>
        </div>
      </SheetModal>

      <ToastContainer />
    </div>
  );
}
