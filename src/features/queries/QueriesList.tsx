import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileSearch, Sparkles } from 'lucide-react';
import { formatDisplayDate, formatRM } from '../../lib/format';
import { flqResult } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StickyBar } from '../../components/StickyBar';

export function QueriesList() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const upsertQueryResponse = useVisitStore((s) => s.upsertQueryResponse);
  const upsertCovenantResponse = useVisitStore((s) => s.upsertCovenantResponse);
  const setObservations = useVisitStore((s) => s.setObservations);

  if (!context || !draft) return null;

  const flq = flqResult(draft.flq);
  const smartSuggestions: string[] = [
    'Verify supporting invoices and director resolution for flagged related-party transfers prior to drawdown.',
    'Schedule quarterly post-disbursement bank statement check to confirm cashflow retention.',
    ...(flq.status !== 'GREEN'
      ? ['Require documented corrective action plan for labour compliance within 30 days.']
      : []),
    ...(draft.locations.some((l) => l.ownership === 'RENTED')
      ? ['Obtain stamped tenancy renewal letter covering the financing period.']
      : []),
  ];

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/flq')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button fullWidth onClick={() => navigate('/sv/recommend')}>
            Next: Recommendation
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-22 font-semibold text-ink">
            5. Bank statement queries &amp; covenants
          </h1>
          <p className="text-14 text-muted mt-0.5">
            Verify Perfios / FCU flagged transactions and check existing facility covenants.
          </p>
        </div>

        {/* Perfios Queries */}
        <section className="space-y-3">
          <h2 className="text-16 font-semibold text-ink flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Perfios / FCU queries ({context.perfios.queries.length})</span>
          </h2>

          {context.perfios.queries.length === 0 ? (
            <div className="rounded-card border border-line bg-surface p-5 text-14 text-muted">
              No bank statement queries flagged for this application.
            </div>
          ) : (
            context.perfios.queries.map((q) => {
              const resp = draft.queries.find((r) => r.id === q.id) || {
                id: q.id,
                explanation: '',
                assessment: '',
                evidenceIds: [],
              };
              return (
                <div
                  key={q.id}
                  className="rounded-card border border-line bg-surface p-5 space-y-4"
                >
                  <div className="rounded-xl bg-bg p-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-14 font-semibold text-ink">{q.description}</span>
                      <Badge tone="warning" className="tabular-nums">
                        {formatRM(q.amount)}
                      </Badge>
                    </div>
                    <p className="text-12 text-muted">
                      {formatDisplayDate(q.date)} · Flag: {q.flagReason}
                    </p>
                  </div>

                  <Field id={`qry-exp-${q.id}`} label="Customer's explanation" required>
                    <textarea
                      id={`qry-exp-${q.id}`}
                      rows={2}
                      value={resp.explanation}
                      onChange={(e) =>
                        upsertQueryResponse({ ...resp, explanation: e.target.value })
                      }
                      placeholder="Record the director's explanation and supporting context..."
                      className={inputBaseClass}
                    />
                  </Field>

                  <div className="space-y-1.5">
                    <span className="text-14 font-medium text-ink block">RM assessment *</span>
                    <SegmentedControl
                      label={`Assessment for ${q.id}`}
                      value={resp.assessment || undefined}
                      options={[
                        { value: 'SATISFACTORY', label: 'Satisfactory' },
                        { value: 'NOT_SATISFACTORY', label: 'Not satisfactory' },
                        { value: 'CREDIT_REVIEW', label: 'Needs credit review' },
                      ]}
                      onChange={(assessment) =>
                        upsertQueryResponse({ ...resp, assessment })
                      }
                    />
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Covenants (ETB only) */}
        {context.covenants && context.covenants.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-16 font-semibold text-ink">
              Existing covenant compliance ({context.covenants.length})
            </h2>
            {context.covenants.map((cov) => {
              const resp = draft.covenants.find((c) => c.id === cov.id) || {
                id: cov.id,
                status: '',
                remarks: '',
              };
              return (
                <div
                  key={cov.id}
                  className="rounded-card border border-line bg-surface p-5 space-y-3"
                >
                  <div>
                    <p className="text-14 font-semibold text-ink">{cov.text}</p>
                    {cov.lastTested && (
                      <p className="text-12 text-muted">
                        Last tested: {formatDisplayDate(cov.lastTested)}
                      </p>
                    )}
                  </div>

                  <SegmentedControl
                    label={`Covenant ${cov.id}`}
                    value={resp.status || undefined}
                    options={[
                      { value: 'COMPLIED', label: 'Complied' },
                      { value: 'NOT_COMPLIED', label: 'Not complied' },
                      { value: 'NOT_DUE', label: 'Not yet due' },
                    ]}
                    onChange={(status) => upsertCovenantResponse({ ...resp, status })}
                  />

                  <Field
                    id={`cov-rem-${cov.id}`}
                    label={
                      resp.status === 'NOT_COMPLIED'
                        ? 'Justification required'
                        : 'Remarks (optional)'
                    }
                    required={resp.status === 'NOT_COMPLIED'}
                  >
                    <input
                      id={`cov-rem-${cov.id}`}
                      type="text"
                      value={resp.remarks || ''}
                      onChange={(e) =>
                        upsertCovenantResponse({ ...resp, remarks: e.target.value })
                      }
                      className={inputBaseClass}
                    />
                  </Field>
                </div>
              );
            })}
          </section>
        )}

        {/* Additional Observations + Smart Assist */}
        <section className="rounded-card border border-line bg-surface p-5 space-y-4">
          <Field
            id="obs-text"
            label="Additional observations (site risks, mitigants & red flags)"
          >
            <textarea
              id="obs-text"
              rows={4}
              value={draft.observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Summarise key site risks, operational strengths, and suggested mitigants..."
              className={inputBaseClass}
            />
          </Field>

          <div className="rounded-xl border border-primary/25 bg-primary-soft/45 p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-12 font-semibold text-primary uppercase tracking-wide">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Smart assist — suggested mitigants (tap to insert)</span>
            </div>
            <div className="flex flex-col gap-2">
              {smartSuggestions.slice(0, 4).map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setObservations(
                      draft.observations ? `${draft.observations}\n• ${s}` : `• ${s}`
                    )
                  }
                  className="text-left rounded-lg border border-primary/20 bg-surface px-3 py-2 text-12 text-ink hover:border-primary"
                >
                  + {s}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="hidden sm:flex justify-between">
          <Button variant="outline" onClick={() => navigate('/sv/flq')}>
            Back
          </Button>
          <Button onClick={() => navigate('/sv/recommend')}>
            Next: Recommendation <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
