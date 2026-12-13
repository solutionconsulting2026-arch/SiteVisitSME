import { useNavigate } from 'react-router-dom';
import { AlertOctagon, ArrowLeft, ArrowRight } from 'lucide-react';
import { FLQ_ITEMS, flqResult } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StickyBar } from '../../components/StickyBar';

const OPTIONS: { value: 'YES' | 'NO' | 'NA'; label: string }[] = [
  { value: 'YES', label: 'Yes' },
  { value: 'NO', label: 'No' },
  { value: 'NA', label: 'N/A' },
];

export function FlqForm() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const updateFlq = useVisitStore((s) => s.updateFlq);
  const setFlqAnswer = useVisitStore((s) => s.setFlqAnswer);

  if (!context || !draft) return null;
  const { flq } = draft;
  const result = flqResult(flq);
  const answered = FLQ_ITEMS.filter((i) => !!flq.answers[i.id]?.value).length;

  const nav = (
    <>
      <Button variant="outline" onClick={() => navigate('/sv/photos')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </Button>
      <Button fullWidth onClick={() => navigate('/sv/queries')}>
        Next: Queries &amp; covenants
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </>
  );

  return (
    <AppShell stickyBar={<StickyBar>{nav}</StickyBar>}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-22 font-semibold text-ink">3. Forced Labour Questionnaire</h1>
            <p className="text-14 text-muted mt-0.5">
              {answered} of {FLQ_ITEMS.length} answered · reflected in CREST Site Inspection Report
            </p>
          </div>
          {answered > 0 && (
            <Badge
              tone={result.status === 'RED' ? 'danger' : result.status === 'AMBER' ? 'warning' : 'success'}
              className="text-14 px-3 py-1"
            >
              FLQ: {result.status}
            </Badge>
          )}
        </div>

        <section className="rounded-card border border-line bg-surface divide-y divide-line">
          {FLQ_ITEMS.map((item) => {
            const ans = flq.answers[item.id] || {};
            return (
              <div key={item.id} className="p-4 sm:p-5 space-y-2.5">
                <p className="text-14 sm:text-16 font-medium text-ink">
                  <span className="font-bold text-primary mr-1.5">{item.num}.</span>
                  {item.label}
                </p>
                <SegmentedControl
                  label={`FLQ item ${item.num}`}
                  value={ans.value === 'UNABLE' ? undefined : ans.value}
                  options={OPTIONS}
                  onChange={(value) => setFlqAnswer(item.id, { ...ans, value })}
                />
                {ans.value === 'NO' && (
                  <input
                    type="text"
                    aria-label={`Notes for item ${item.num}`}
                    value={ans.note || ''}
                    onChange={(e) => setFlqAnswer(item.id, { ...ans, note: e.target.value })}
                    placeholder="What was observed?"
                    className={inputBaseClass}
                  />
                )}
              </div>
            );
          })}
        </section>

        {result.status === 'RED' && (
          <section role="alert" className="rounded-card border-2 border-danger bg-danger-soft/60 p-5 space-y-3">
            <div className="flex items-center gap-2 text-16 font-bold text-danger">
              <AlertOctagon className="h-5 w-5 shrink-0" aria-hidden="true" />
              Red flag: escalation required
            </div>
            <Field id="flq-escalation" label="Escalation note" required>
              <textarea
                id="flq-escalation"
                rows={3}
                value={flq.escalation || ''}
                onChange={(e) => updateFlq({ escalation: e.target.value })}
                placeholder="Findings, immediate risk and customer response..."
                className={inputBaseClass}
              />
            </Field>
          </section>
        )}

        <div className="hidden sm:flex justify-between gap-3">{nav}</div>
      </div>
    </AppShell>
  );
}
