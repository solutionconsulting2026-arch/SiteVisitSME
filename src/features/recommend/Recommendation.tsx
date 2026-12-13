import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { suggestedRisk } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StickyBar } from '../../components/StickyBar';

export function Recommendation() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const updateRecommendation = useVisitStore((s) => s.updateRecommendation);

  const [newCondition, setNewCondition] = useState('');

  if (!context || !draft) return null;

  const { recommendation } = draft;
  const sug = suggestedRisk(draft);
  const isOverridden = recommendation.risk !== sug.risk;
  const sumLen = recommendation.summary.trim().length;

  const addCondition = () => {
    if (!newCondition.trim()) return;
    updateRecommendation({
      conditions: [...recommendation.conditions, newCondition.trim()],
    });
    setNewCondition('');
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/queries')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button fullWidth onClick={() => navigate('/sv/review')}>
            Next: Review &amp; submit
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        <div className="rounded-card border border-line bg-surface p-5 space-y-5">
          <div>
            <h1 className="text-22 font-semibold text-ink">6. Recommendation &amp; site risk</h1>
            <p className="text-14 text-muted mt-0.5">
              Provide your credit recommendation and confirm the overall site risk rating.
            </p>
          </div>

          <div className="space-y-2">
            <span className="text-14 font-medium text-ink block">RM recommendation *</span>
            <SegmentedControl
              label="RM recommendation"
              value={recommendation.decision}
              options={[
                { value: 'PROCEED', label: 'Proceed' },
                { value: 'PROCEED_CONDITIONS', label: 'Proceed w/ conditions' },
                { value: 'DO_NOT_PROCEED', label: 'Do not proceed' },
              ]}
              onChange={(decision) => updateRecommendation({ decision })}
            />
          </div>

          {recommendation.decision === 'PROCEED_CONDITIONS' && (
            <div className="space-y-3 rounded-xl bg-bg p-4">
              <span className="text-14 font-semibold text-ink block">
                Conditions precedent / covenants *
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="New condition"
                  value={newCondition}
                  onChange={(e) => setNewCondition(e.target.value)}
                  placeholder="e.g. Submit stamped tenancy renewal prior to disbursement"
                  className={inputBaseClass}
                />
                <Button size="sm" onClick={addCondition}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              {recommendation.conditions.length > 0 && (
                <ul className="space-y-2">
                  {recommendation.conditions.map((cond, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-14"
                    >
                      <span>{cond}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateRecommendation({
                            conditions: recommendation.conditions.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Remove condition"
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Overall Site Risk Rating */}
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-14 font-medium text-ink">Overall site risk rating *</span>
              <div className="flex items-center gap-2">
                <span className="text-12 text-muted">Auto-suggested:</span>
                <Badge
                  tone={
                    sug.risk === 'HIGH'
                      ? 'danger'
                      : sug.risk === 'MEDIUM'
                        ? 'warning'
                        : 'success'
                  }
                >
                  {sug.risk}
                </Badge>
              </div>
            </div>

            <p className="text-12 text-muted">{sug.reasons.join(' · ')}</p>

            <SegmentedControl
              label="Overall site risk rating"
              value={recommendation.risk}
              options={[
                { value: 'LOW', label: 'Low' },
                { value: 'MEDIUM', label: 'Medium' },
                { value: 'HIGH', label: 'High' },
              ]}
              onChange={(risk) => updateRecommendation({ risk })}
            />

            {isOverridden && (
              <Field
                id="risk-override"
                label={`Override reason (auto-suggested ${sug.risk}, selected ${recommendation.risk})`}
                required
              >
                <input
                  id="risk-override"
                  type="text"
                  value={recommendation.riskOverrideReason || ''}
                  onChange={(e) =>
                    updateRecommendation({ riskOverrideReason: e.target.value })
                  }
                  placeholder="Explain credit mitigants justifying this risk override..."
                  className={inputBaseClass}
                />
              </Field>
            )}
          </div>

          {/* Summary */}
          <div className="space-y-2 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <label htmlFor="rec-summary" className="text-14 font-medium text-ink">
                Recommendation summary *
              </label>
              <span
                className={`text-12 tabular-nums ${
                  sumLen >= 50 && sumLen <= 1500 ? 'text-success' : 'text-muted'
                }`}
              >
                {sumLen} / 1500 (min 50)
              </span>
            </div>
            <textarea
              id="rec-summary"
              rows={5}
              maxLength={1500}
              value={recommendation.summary}
              onChange={(e) => updateRecommendation({ summary: e.target.value })}
              placeholder="Provide a concise site visit conclusion for RMTL concurrence..."
              className={inputBaseClass}
            />
          </div>
        </div>

        <div className="hidden sm:flex justify-between">
          <Button variant="outline" onClick={() => navigate('/sv/queries')}>
            Back
          </Button>
          <Button onClick={() => navigate('/sv/review')}>
            Next: Review &amp; submit <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
