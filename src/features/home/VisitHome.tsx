import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  MapPin,
  Play,
} from 'lucide-react';
import { captureCurrentGeo } from '../../lib/geo';
import { formatDisplayDateTime, formatRM } from '../../lib/format';
import { overallCompletionPct, sectionStatus } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell, CHECKLIST_SECTIONS } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ProgressRing } from '../../components/ProgressRing';
import { StickyBar } from '../../components/StickyBar';
import { Customer360Content } from './Customer360Sheet';

export function VisitHome() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const startVisit = useVisitStore((s) => s.startVisit);
  const addToast = useVisitStore((s) => s.addToast);

  const [starting, setStarting] = useState(false);
  const [snapExpanded, setSnapExpanded] = useState(false);

  if (!context || !draft) return null;

  const pct = overallCompletionPct(draft, context);

  const handleStartOrContinue = async () => {
    if (!draft.startedAt) {
      setStarting(true);
      const geo = await captureCurrentGeo();
      startVisit(geo);
      setStarting(false);
      addToast({
        title: 'Visit checked in',
        message: geo.denied
          ? 'Location permission denied — check-in time recorded.'
          : `GPS recorded (${geo.lat?.toFixed(4)}, ${geo.lng?.toFixed(4)})`,
        tone: geo.denied ? 'warning' : 'success',
      });
    }
    navigate('/sv/details');
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button fullWidth size="lg" loading={starting} onClick={handleStartOrContinue}>
            {draft.startedAt ? (
              <>
                Continue visit <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                Start visit
              </>
            )}
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        {/* Application Header Card */}
        <section className="rounded-card border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary" className="tabular-nums">
                  {context.appRef}
                </Badge>
                <Badge tone={context.customerType === 'ETB' ? 'success' : 'neutral'}>
                  {context.customerType}
                </Badge>
                <Badge tone="warning">Pending Site Visit</Badge>
              </div>
              <h1 className="text-22 sm:text-28 font-bold text-ink">{context.companyName}</h1>
              <p className="text-14 text-muted">
                {context.product} ·{' '}
                <strong className="text-ink tabular-nums">
                  {formatRM(context.aip.amount)}
                </strong>{' '}
                / {context.aip.tenureMonths} months · RM: {context.rm.name}
              </p>
            </div>
            <div className="sm:hidden">
              <ProgressRing pct={pct} />
            </div>
          </div>

          {/* Check-in Stamp */}
          {draft.checkIn ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-bg px-3.5 py-2.5 text-12 text-muted">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                <Clock className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                Checked in: {formatDisplayDateTime(draft.checkIn.at)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {draft.checkIn.denied
                  ? 'GPS permission denied (fallback recorded)'
                  : `${draft.checkIn.lat?.toFixed(4)}, ${draft.checkIn.lng?.toFixed(4)}`}
              </span>
            </div>
          ) : (
            <div className="hidden sm:flex justify-end">
              <Button size="lg" loading={starting} onClick={handleStartOrContinue}>
                <Play className="h-4 w-4" aria-hidden="true" />
                Start visit (records check-in)
              </Button>
            </div>
          )}
        </section>

        {/* Collapsible Customer 360 Snapshot (for mobile/tablet; desktop has sticky rail too) */}
        <section className="lg:hidden rounded-card border border-line bg-surface overflow-hidden">
          <button
            type="button"
            aria-expanded={snapExpanded}
            onClick={() => setSnapExpanded((v) => !v)}
            className="w-full min-h-[48px] flex items-center justify-between px-5 py-3 text-left hover:bg-bg/60"
          >
            <span className="text-14 font-semibold text-ink">Customer 360 snapshot</span>
            {snapExpanded ? (
              <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
            )}
          </button>
          {snapExpanded && (
            <div className="border-t border-line p-4">
              <Customer360Content context={context} />
            </div>
          )}
        </section>

        {/* 7-tile Visit Checklist */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-16 font-semibold text-ink">Visit checklist</h2>
            <span className="text-12 font-semibold text-primary tabular-nums">
              {pct}% complete
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {CHECKLIST_SECTIONS.map((sec) => {
              const st = sectionStatus(sec.id, draft, context);
              const badgeTone =
                st === 'DONE'
                  ? 'success'
                  : st === 'HAS_ISSUES'
                    ? 'danger'
                    : st === 'IN_PROGRESS'
                      ? 'warning'
                      : 'neutral';
              const badgeText =
                st === 'DONE'
                  ? 'Done'
                  : st === 'HAS_ISSUES'
                    ? 'Has issues'
                    : st === 'IN_PROGRESS'
                      ? 'In progress'
                      : 'Not started';

              return (
                <Link
                  key={sec.id}
                  to={sec.path}
                  className="flex min-h-[56px] items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {st === 'DONE' ? (
                      <CheckCircle2
                        className="h-5 w-5 text-success shrink-0 animate-tick"
                        aria-hidden="true"
                      />
                    ) : st === 'HAS_ISSUES' ? (
                      <AlertTriangle
                        className="h-5 w-5 text-danger shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className={`h-3 w-3 rounded-full shrink-0 ${
                          st === 'IN_PROGRESS' ? 'bg-warning' : 'bg-line'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-14 sm:text-16 font-medium text-ink truncate">
                      {sec.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={badgeTone}>{badgeText}</Badge>
                    <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
