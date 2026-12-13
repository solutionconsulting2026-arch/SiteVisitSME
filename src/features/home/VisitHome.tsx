import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, Play } from 'lucide-react';
import { captureCurrentGeo } from '../../lib/geo';
import { formatRM } from '../../lib/format';
import { getLeadId } from '../../lib/crmLead';
import { overallCompletionPct, sectionStatus } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell, CHECKLIST_SECTIONS } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { StickyBar } from '../../components/StickyBar';

const STATUS_TEXT = {
  DONE: ['success', 'Done'],
  HAS_ISSUES: ['danger', 'Has issues'],
  IN_PROGRESS: ['warning', 'In progress'],
  NOT_STARTED: ['neutral', 'Not started'],
} as const;

export function VisitHome() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const startVisit = useVisitStore((s) => s.startVisit);
  const [starting, setStarting] = useState(false);

  if (!context || !draft) return null;
  const pct = overallCompletionPct(draft, context);
  const leadId = getLeadId();

  const startOrContinue = async () => {
    if (!draft.startedAt) {
      setStarting(true);
      startVisit(await captureCurrentGeo());
      setStarting(false);
    }
    navigate('/sv/locations');
  };

  const cta = (
    <Button fullWidth size="lg" loading={starting} onClick={startOrContinue}>
      {draft.startedAt ? (
        <>
          Continue visit <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </>
      ) : (
        <>
          <Play className="h-4 w-4" aria-hidden="true" />
          Start site visit
        </>
      )}
    </Button>
  );

  return (
    <AppShell stickyBar={<StickyBar>{cta}</StickyBar>}>
      <div className="space-y-5">
        <section className="rounded-card border border-line bg-surface p-5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary" className="tabular-nums">
              {context.appRef}
            </Badge>
            {leadId && <Badge tone="neutral">CRM lead #{leadId}</Badge>}
            <Badge tone="warning">Pending site visit</Badge>
          </div>
          <h1 className="text-22 sm:text-28 font-bold text-ink">{context.companyName}</h1>
          <p className="text-14 text-muted">
            {context.product} ·{' '}
            <strong className="text-ink tabular-nums">{formatRM(context.aip.amount)}</strong> /{' '}
            {context.aip.tenureMonths} months · {context.customerType}
          </p>
          <p className="text-14 text-muted">{context.declared.operatingAddress}</p>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-16 font-semibold text-ink">Site visit steps</h2>
            <span className="text-12 font-semibold text-primary tabular-nums">{pct}% complete</span>
          </div>
          <div className="rounded-card border border-line bg-surface divide-y divide-line">
            {CHECKLIST_SECTIONS.map((sec) => {
              const st = sectionStatus(sec.id, draft, context);
              const [tone, text] = STATUS_TEXT[st];
              return (
                <Link
                  key={sec.id}
                  to={sec.path}
                  className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 hover:bg-bg/60"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    {st === 'DONE' ? (
                      <CheckCircle2 className="h-5 w-5 text-success shrink-0" aria-hidden="true" />
                    ) : st === 'HAS_ISSUES' ? (
                      <AlertTriangle className="h-5 w-5 text-danger shrink-0" aria-hidden="true" />
                    ) : (
                      <span
                        className={`h-3 w-3 rounded-full shrink-0 ${st === 'IN_PROGRESS' ? 'bg-warning' : 'bg-line'}`}
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-14 sm:text-16 font-medium text-ink truncate">{sec.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <Badge tone={tone}>{text}</Badge>
                    <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <div className="hidden sm:block max-w-xs">{cta}</div>
      </div>
    </AppShell>
  );
}
