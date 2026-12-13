import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  Eye,
  FileCheck2,
  Globe,
  RefreshCw,
  Shield,
  Sun,
} from 'lucide-react';
import { theme } from '../theme';
import { svApi } from '../lib/api';
import { flqResult, overallCompletionPct, sectionStatus } from '../lib/svRules';
import { formatRM } from '../lib/format';
import { processSubmissionQueue } from '../store/queue';
import { useVisitStore } from '../store/visitStore';
import type { SectionId } from '../types/sv';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ProgressRing } from '../components/ProgressRing';
import { SheetModal } from '../components/SheetModal';
import { ToastContainer } from '../components/Toast';
import { Customer360Content, Customer360Sheet } from '../features/home/Customer360Sheet';

export const CHECKLIST_SECTIONS: { id: SectionId; path: string; label: string }[] = [
  { id: 'details', path: '/sv/details', label: '1. Visit details' },
  { id: 'locations', path: '/sv/locations', label: '2. Locations' },
  { id: 'photos', path: '/sv/photos', label: '3. Photos & annotation' },
  { id: 'flq', path: '/sv/flq', label: '4. Forced Labour (FLQ)' },
  { id: 'queries', path: '/sv/queries', label: '5. Queries & covenants' },
  { id: 'recommend', path: '/sv/recommend', label: '6. Recommendation' },
  { id: 'review', path: '/sv/review', label: '7. Review & submit' },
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
  const { i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const highContrast = useVisitStore((s) => s.highContrast);
  const toggleHighContrast = useVisitStore((s) => s.toggleHighContrast);
  const forceOffline = useVisitStore((s) => s.forceOffline);
  const lastSavedAt = useVisitStore((s) => s.lastSavedAt);
  const setLastSavedAt = useVisitStore((s) => s.setLastSavedAt);
  const clearAllLocalData = useVisitStore((s) => s.clearAllLocalData);

  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [snapOpen, setSnapOpen] = useState(false);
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
    if (effectiveOnline && (draft?.submission?.status === 'QUEUED' || draft?.submission?.status === 'FAILED')) {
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
  const flq = draft ? flqResult(draft.flq) : { status: 'GREEN' as const, reasons: [] };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-bg text-ink">
      {/* Persistent Bank Internal · Confidential Strip */}
      <div className="bg-headerbar text-white px-4 py-1.5 text-12 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <Shield className="h-3.5 w-3.5 text-primary-soft shrink-0" aria-hidden="true" />
          <span>{theme.brand.confidentialLabel}</span>
        </div>
        {lastSavedAt && (
          <span className="text-[11px] text-white/80 tabular-nums">
            Saved ·{' '}
            {new Date(lastSavedAt).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 border-b border-line bg-headerbar text-white">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-2 px-4 sm:px-6">
          <Link
            to="/sv"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="inline-flex items-center rounded border border-dashed border-white/40 px-2 py-0.5 text-12 font-semibold text-white/90">
              {theme.brand.name}
            </span>
            <span className="text-14 sm:text-16 font-semibold tracking-tight">
              {theme.brand.portalTitle}
            </span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Offline / Online / Syncing pill */}
            <div
              role="status"
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-12 font-medium ${
                isSyncing
                  ? 'bg-primary text-white'
                  : effectiveOnline
                    ? 'bg-white/10 text-white'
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

            {context && (
              <button
                type="button"
                onClick={() => setSnapOpen(true)}
                aria-label="Open Customer 360 Snapshot"
                className="min-h-[48px] min-w-[48px] lg:hidden inline-flex items-center justify-center rounded-card text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Eye className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={highContrast}
              aria-label="Toggle high-contrast sunlight mode"
              title="High-contrast mode"
              className={`min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-card hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                highContrast ? 'bg-primary text-white' : 'text-white/90'
              }`}
            >
              <Sun className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="hidden sm:flex items-center gap-1 rounded-card border border-white/20 px-2 min-h-[40px]">
              <Globe className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
              <label htmlFor="sv-lang" className="sr-only">
                Language
              </label>
              <select
                id="sv-lang"
                value={i18n.language}
                onChange={(e) => i18n.changeLanguage(e.target.value)}
                className="bg-transparent text-12 font-medium text-white focus:outline-none cursor-pointer"
              >
                <option value="en" className="text-ink">
                  EN
                </option>
                <option value="ms" className="text-ink">
                  BM
                </option>
                <option value="zh" className="text-ink">
                  中文
                </option>
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6 ${
          stickyBar ? 'pb-28 sm:pb-8' : ''
        }`}
      >
        {showWorkspaceRails && context && draft ? (
          <div className="grid grid-cols-1 sm:grid-cols-[260px_1fr] lg:grid-cols-[260px_minmax(0,720px)_320px] gap-6 items-start justify-center">
            {/* Tablet & Desktop Left Checklist Rail */}
            <aside className="hidden sm:block sticky top-20 rounded-card border border-line bg-surface p-3.5 space-y-2">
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

            {/* Desktop Sticky Context Rail (>= 1024px) */}
            <aside className="hidden lg:block sticky top-20 space-y-4">
              <div className="rounded-card border border-line bg-surface p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-12 text-muted">Completion</p>
                  <p className="text-14 font-semibold text-ink">{context.appRef}</p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <Badge
                      tone={
                        flq.status === 'RED'
                          ? 'danger'
                          : flq.status === 'AMBER'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      FLQ: {flq.status}
                    </Badge>
                    <Badge tone="neutral">{formatRM(context.aip.amount)}</Badge>
                  </div>
                </div>
                <ProgressRing pct={completionPct} />
              </div>

              <div className="rounded-card border border-line bg-surface p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-12 font-semibold uppercase tracking-wide text-muted">
                  <FileCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Customer 360</span>
                </div>
                <Customer360Content context={context} />
              </div>
            </aside>
          </div>
        ) : (
          <div>{children}</div>
        )}
      </main>

      {stickyBar}

      {context && (
        <Customer360Sheet
          open={snapOpen}
          onClose={() => setSnapOpen(false)}
          context={context}
        />
      )}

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
