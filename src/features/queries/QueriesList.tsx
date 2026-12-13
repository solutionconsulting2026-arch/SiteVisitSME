import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileSearch } from 'lucide-react';
import { formatDisplayDate, formatRM } from '../../lib/format';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StickyBar } from '../../components/StickyBar';

export function QueriesList() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const upsertQueryResponse = useVisitStore((s) => s.upsertQueryResponse);
  const upsertCovenantResponse = useVisitStore((s) => s.upsertCovenantResponse);

  if (!context || !draft) return null;
  const covenants = context.covenants || [];

  const nav = (
    <>
      <Button variant="outline" onClick={() => navigate('/sv/flq')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </Button>
      <Button fullWidth onClick={() => navigate('/sv/review')}>
        Next: Review &amp; submit
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </>
  );

  return (
    <AppShell stickyBar={<StickyBar>{nav}</StickyBar>}>
      <div className="space-y-5">
        <div>
          <h1 className="text-22 font-semibold text-ink">4. Bank statement queries &amp; covenants</h1>
          <p className="text-14 text-muted mt-0.5">
            Address transactions flagged in the Perfios analysis (optional)
            {covenants.length > 0 ? ' and confirm existing covenants' : ''}.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-16 font-semibold text-ink flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-primary" aria-hidden="true" />
            Bank statement queries ({context.perfios.queries.length})
          </h2>
          {context.perfios.queries.length === 0 ? (
            <div className="rounded-card border border-line bg-surface p-5 text-14 text-muted">
              No bank statement queries for this application.
            </div>
          ) : (
            context.perfios.queries.map((q) => {
              const resp = draft.queries.find((r) => r.id === q.id) || {
                id: q.id,
                explanation: '',
                assessment: '' as const,
                evidenceIds: [],
              };
              return (
                <div key={q.id} className="rounded-card border border-line bg-surface p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-14 font-semibold text-ink">{q.description}</p>
                      <p className="text-12 text-muted">
                        {formatDisplayDate(q.date)} · {q.flagReason}
                      </p>
                    </div>
                    <Badge tone="warning" className="tabular-nums">
                      {formatRM(q.amount)}
                    </Badge>
                  </div>
                  <textarea
                    aria-label={`Response to ${q.description}`}
                    rows={2}
                    value={resp.explanation}
                    onChange={(e) => upsertQueryResponse({ ...resp, explanation: e.target.value })}
                    placeholder="Customer's explanation / RM response"
                    className={inputBaseClass}
                  />
                </div>
              );
            })
          )}
        </section>

        {covenants.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-16 font-semibold text-ink">Existing covenants ({covenants.length})</h2>
            {covenants.map((cov) => {
              const resp = draft.covenants.find((c) => c.id === cov.id) || {
                id: cov.id,
                status: '' as const,
                remarks: '',
              };
              return (
                <div key={cov.id} className="rounded-card border border-line bg-surface p-5 space-y-3">
                  <p className="text-14 font-semibold text-ink">{cov.text}</p>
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
                  <input
                    type="text"
                    aria-label={`Comment for covenant ${cov.id}`}
                    value={resp.remarks || ''}
                    onChange={(e) => upsertCovenantResponse({ ...resp, remarks: e.target.value })}
                    placeholder={
                      resp.status === 'NOT_COMPLIED' ? 'Justification (required)' : 'Comment (optional)'
                    }
                    className={inputBaseClass}
                  />
                </div>
              );
            })}
          </section>
        )}

        <div className="hidden sm:flex justify-between gap-3">{nav}</div>
      </div>
    </AppShell>
  );
}
