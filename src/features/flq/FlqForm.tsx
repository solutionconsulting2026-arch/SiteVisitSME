import { useNavigate } from 'react-router-dom';
import { AlertOctagon, ArrowLeft, ArrowRight, ShieldAlert } from 'lucide-react';
import { SOURCE_COUNTRIES } from '../../mocks/fixtures';
import { FLQ_ITEMS, flqResult } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ChipSelect } from '../../components/ChipSelect';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StickyBar } from '../../components/StickyBar';

export function FlqForm() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const updateFlq = useVisitStore((s) => s.updateFlq);
  const setFlqAnswer = useVisitStore((s) => s.setFlqAnswer);

  if (!context || !draft) return null;

  const { flq } = draft;
  const result = flqResult(flq);
  const noForeignWorkers = (flq.foreignWorkers || 0) === 0;

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/photos')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button fullWidth onClick={() => navigate('/sv/queries')}>
            Next: Queries &amp; covenants
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        {/* Live FLQ Result Banner */}
        <section className="rounded-card border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-22 font-semibold text-ink">
              4. Forced Labour Questionnaire (FLQ)
            </h1>
            <p className="text-14 text-muted mt-0.5">
              Based on ILO forced labour indicators. Result updates live.
            </p>
          </div>
          <Badge
            tone={
              result.status === 'RED'
                ? 'danger'
                : result.status === 'AMBER'
                  ? 'warning'
                  : 'success'
            }
            className="text-14 px-3.5 py-1"
          >
            FLQ Result: {result.status}
          </Badge>
        </section>

        {/* Workforce Header */}
        <section className="rounded-card border border-line bg-surface p-5 space-y-4">
          <h2 className="text-16 font-semibold text-ink">Workforce profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="flq-total" label="Total workers" required>
              <input
                id="flq-total"
                type="number"
                inputMode="numeric"
                min={0}
                value={flq.totalWorkers}
                onChange={(e) =>
                  updateFlq({ totalWorkers: Math.max(0, Number(e.target.value) || 0) })
                }
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
            <Field
              id="flq-foreign"
              label="Number of foreign workers"
              hint="If > 0, Workers' area photo becomes mandatory"
              required
            >
              <input
                id="flq-foreign"
                type="number"
                inputMode="numeric"
                min={0}
                value={flq.foreignWorkers}
                onChange={(e) =>
                  updateFlq({ foreignWorkers: Math.max(0, Number(e.target.value) || 0) })
                }
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
          </div>

          {!noForeignWorkers && (
            <div className="space-y-2">
              <span className="text-14 font-medium text-ink block">Source countries</span>
              <ChipSelect
                label="Source countries"
                options={SOURCE_COUNTRIES}
                selected={flq.countries}
                onChange={(countries) => updateFlq({ countries })}
              />
            </div>
          )}

          <div className="space-y-3 border-t border-line pt-3">
            <label className="inline-flex min-h-[48px] items-center gap-2.5 text-14 font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={flq.recruitmentThroughAgent}
                onChange={(e) => updateFlq({ recruitmentThroughAgent: e.target.checked })}
                className="h-5 w-5 rounded border-line text-primary"
              />
              <span>Recruitment conducted through an external agent</span>
            </label>
            {flq.recruitmentThroughAgent && (
              <Field id="flq-agent" label="Recruitment agent name" required>
                <input
                  id="flq-agent"
                  type="text"
                  value={flq.agent || ''}
                  onChange={(e) => updateFlq({ agent: e.target.value })}
                  placeholder="Enter agency name"
                  className={inputBaseClass}
                />
              </Field>
            )}
          </div>
        </section>

        {/* Red Flag Escalation Box */}
        {result.status === 'RED' && (
          <section
            role="alert"
            className="rounded-card border-2 border-danger bg-danger-soft/60 p-5 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="h-5 w-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-16 font-bold text-danger">
                  Red Flag Triggered — Escalation Required
                </h2>
                <ul className="mt-1 text-12 text-ink list-disc pl-4 space-y-0.5">
                  {result.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>

            <Field id="flq-escalation" label="Mandatory escalation note" required>
              <textarea
                id="flq-escalation"
                rows={3}
                value={flq.escalation || ''}
                onChange={(e) => updateFlq({ escalation: e.target.value })}
                placeholder="Document findings, immediate risk, and customer response..."
                className={inputBaseClass}
              />
            </Field>

            <label className="inline-flex min-h-[48px] items-center gap-2.5 text-14 font-semibold text-danger cursor-pointer">
              <input
                type="checkbox"
                checked={!!flq.notifyCompliance}
                onChange={(e) => updateFlq({ notifyCompliance: e.target.checked })}
                className="h-5 w-5 rounded border-danger text-danger"
              />
              <span>Notify Compliance &amp; ESG Risk Team on submission</span>
            </label>
          </section>
        )}

        {/* 10 ILO Indicators */}
        <section className="space-y-3">
          {FLQ_ITEMS.map((item) => {
            const ans = flq.answers[item.id] || {};
            const options: { value: 'YES' | 'NO' | 'UNABLE' | 'NA'; label: string }[] = [
              { value: 'YES', label: 'Yes' },
              { value: 'NO', label: 'No' },
              { value: 'UNABLE', label: 'Unable to verify' },
              ...(item.foreignOptional && noForeignWorkers
                ? [{ value: 'NA' as const, label: 'N/A' }]
                : []),
            ];

            return (
              <div
                key={item.id}
                className="rounded-card border border-line bg-surface p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-14 sm:text-16 font-medium text-ink">
                    <span className="font-bold text-primary mr-1.5">{item.num}.</span>
                    {item.label}
                  </p>
                  {item.redFlagOnNo && (
                    <Badge tone="neutral" className="shrink-0">
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      Critical
                    </Badge>
                  )}
                </div>

                <SegmentedControl
                  label={`FLQ item ${item.num}`}
                  value={ans.value}
                  options={options}
                  onChange={(value) => setFlqAnswer(item.id, { ...ans, value })}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    aria-label={`Notes for item ${item.num}`}
                    value={ans.note || ''}
                    onChange={(e) => setFlqAnswer(item.id, { ...ans, note: e.target.value })}
                    placeholder="Observation notes (optional)"
                    className={inputBaseClass}
                  />

                  {draft.photos.length > 0 && (
                    <select
                      aria-label={`Link evidence photo for item ${item.num}`}
                      value={ans.photoIds?.[0] || ''}
                      onChange={(e) =>
                        setFlqAnswer(item.id, {
                          ...ans,
                          photoIds: e.target.value ? [e.target.value] : [],
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="">Link evidence photo (optional)</option>
                      {draft.photos.map((p, idx) => (
                        <option key={p.id} value={p.id}>
                          Photo #{idx + 1} ({p.category})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        <div className="hidden sm:flex justify-between">
          <Button variant="outline" onClick={() => navigate('/sv/photos')}>
            Back
          </Button>
          <Button onClick={() => navigate('/sv/queries')}>
            Next: Queries &amp; covenants <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
