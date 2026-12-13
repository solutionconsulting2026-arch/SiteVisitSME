import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Mic, MicOff, Plus, Trash2, UserPlus } from 'lucide-react';
import { STAFF_DIRECTORY } from '../../mocks/fixtures';
import { headcountVariance } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ChipSelect } from '../../components/ChipSelect';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SheetModal } from '../../components/SheetModal';
import { StickyBar } from '../../components/StickyBar';

const ACTIVITIES = [
  'Manufacturing',
  'Warehousing',
  'Retail',
  'Office',
  'Logistics',
  'Services',
  'Agriculture',
  'Other',
];

export function VisitDetails() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const updateDetails = useVisitStore((s) => s.updateDetails);

  const [staffQuery, setStaffQuery] = useState('');
  const [repModalOpen, setRepModalOpen] = useState(false);
  const [repName, setRepName] = useState('');
  const [repDesig, setRepDesig] = useState('Director');
  const [repNric4, setRepNric4] = useState('');
  const [repContact, setRepContact] = useState('');
  const [listening, setListening] = useState(false);

  if (!context || !draft) return null;

  const { details } = draft;
  const nobCount = (details.natureOfBusiness || '').trim().length;
  const variance = headcountVariance(details.employeesObserved, context.declared.employees);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;

  const startVoiceToText = () => {
    if (!SpeechRecognitionCtor || listening) return;
    const rec = new SpeechRecognitionCtor();
    rec.lang = 'en-MY';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (evt: any) => {
      const transcript = evt.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        updateDetails({
          natureOfBusiness: `${details.natureOfBusiness} ${transcript}`.trim().slice(0, 1000),
        });
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const filteredStaff = STAFF_DIRECTORY.filter(
    (s) =>
      !details.attendees.some((a) => a.id === s.id) &&
      (s.name.toLowerCase().includes(staffQuery.toLowerCase()) ||
        s.id.toLowerCase().includes(staffQuery.toLowerCase()))
  );

  const addDirectorAsRep = (dirId: string) => {
    const dir = context.directors.find((d) => d.id === dirId);
    if (!dir || details.customerReps.some((r) => r.id === dir.id)) return;
    updateDetails({
      customerReps: [
        ...details.customerReps,
        {
          id: dir.id,
          name: dir.name,
          designation: dir.role,
          nricLast4: dir.nricLast4,
          contact: '+60 12-000 0000',
        },
      ],
    });
  };

  const handleAddCustomRep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repName.trim() || !repDesig.trim()) return;
    updateDetails({
      customerReps: [
        ...details.customerReps,
        {
          id: `rep-${Date.now()}`,
          name: repName.trim(),
          designation: repDesig.trim(),
          nricLast4: repNric4.replace(/\D/g, '').slice(0, 4) || '0000',
          contact: repContact.trim() || '-',
        },
      ],
    });
    setRepName('');
    setRepNric4('');
    setRepContact('');
    setRepModalOpen(false);
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button fullWidth onClick={() => navigate('/sv/locations')}>
            Next: Locations
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        <div className="rounded-card border border-line bg-surface p-5 space-y-5">
          <div>
            <h1 className="text-22 font-semibold text-ink">1. Visit details</h1>
            <p className="text-14 text-muted mt-0.5">
              Record who attended and what business operations were observed on site.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              id="sv-date"
              label="Visit date"
              hint={`Must be today or earlier and within AIP validity (${context.aip.validUntil})`}
              required
            >
              <input
                id="sv-date"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={details.date}
                onChange={(e) => updateDetails({ date: e.target.value })}
                className={inputBaseClass}
              />
            </Field>

            <Field id="sv-time" label="Visit time" required>
              <input
                id="sv-time"
                type="time"
                value={details.time}
                onChange={(e) => updateDetails({ time: e.target.value })}
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="space-y-1.5">
            <span className="text-14 font-medium text-ink block">Visit type *</span>
            <SegmentedControl
              label="Visit type"
              value={details.type}
              options={[
                { value: 'SCHEDULED', label: 'Scheduled' },
                { value: 'UNSCHEDULED', label: 'Unscheduled' },
              ]}
              onChange={(type) => updateDetails({ type })}
            />
          </div>

          {/* Bank attendees */}
          <div className="space-y-3 border-t border-line pt-4">
            <span className="text-14 font-medium text-ink block">Bank attendees</span>
            <div className="flex flex-wrap gap-2">
              {details.attendees.map((att) => (
                <Badge key={att.id} tone="primary" className="py-1 px-3">
                  <span>
                    {att.name} ({att.id})
                  </span>
                  {att.id !== context.rm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDetails({
                          attendees: details.attendees.filter((a) => a.id !== att.id),
                        })
                      }
                      aria-label={`Remove ${att.name}`}
                      className="ml-1 hover:text-danger"
                    >
                      ×
                    </button>
                  )}
                </Badge>
              ))}
            </div>
            <div className="space-y-2">
              <input
                type="text"
                aria-label="Search bank staff to add"
                value={staffQuery}
                onChange={(e) => setStaffQuery(e.target.value)}
                placeholder="Search colleague by name or staff ID..."
                className={inputBaseClass}
              />
              {staffQuery.trim() && filteredStaff.length > 0 && (
                <div className="rounded-card border border-line bg-bg p-2 space-y-1">
                  {filteredStaff.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        updateDetails({ attendees: [...details.attendees, s] });
                        setStaffQuery('');
                      }}
                      className="w-full min-h-[44px] flex items-center justify-between rounded-lg px-3 text-left text-14 hover:bg-surface"
                    >
                      <span className="font-medium text-ink">{s.name}</span>
                      <span className="text-12 text-muted">{s.role}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Customer representatives */}
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-14 font-medium text-ink block">
                  Customer representatives met *
                </span>
                <span className="text-12 text-muted">
                  Pick from application directors or add someone else met on site.
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={() => setRepModalOpen(true)}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add person
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {context.directors.map((d) => {
                const added = details.customerReps.some((r) => r.id === d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={added}
                    onClick={() => addDirectorAsRep(d.id)}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-full border px-3 text-12 font-medium ${
                      added
                        ? 'border-success/30 bg-success-soft text-success'
                        : 'border-line bg-bg text-ink hover:border-primary'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {d.name} ({d.role})
                    </span>
                  </button>
                );
              })}
            </div>

            {details.customerReps.length > 0 && (
              <ul className="space-y-2">
                {details.customerReps.map((rep) => (
                  <li
                    key={rep.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 text-14"
                  >
                    <div>
                      <p className="font-semibold text-ink">{rep.name}</p>
                      <p className="text-12 text-muted">
                        {rep.designation} · NRIC ••••{rep.nricLast4} · {rep.contact}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateDetails({
                          customerReps: details.customerReps.filter((r) => r.id !== rep.id),
                        })
                      }
                      aria-label={`Remove ${rep.name}`}
                      className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center text-muted hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Nature of business description */}
          <div className="space-y-2 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="nob-desc" className="text-14 font-medium text-ink">
                Nature of business description *
              </label>
              <div className="flex items-center gap-2">
                {SpeechRecognitionCtor && (
                  <Button variant="outline" size="sm" onClick={startVoiceToText}>
                    {listening ? (
                      <MicOff className="h-4 w-4 text-danger" aria-hidden="true" />
                    ) : (
                      <Mic className="h-4 w-4 text-primary" aria-hidden="true" />
                    )}
                    {listening ? 'Listening...' : 'Voice input'}
                  </Button>
                )}
                <span
                  className={`text-12 tabular-nums ${
                    nobCount >= 30 && nobCount <= 1000 ? 'text-success' : 'text-muted'
                  }`}
                >
                  {nobCount} / 1000 (min 30)
                </span>
              </div>
            </div>
            <textarea
              id="nob-desc"
              rows={4}
              maxLength={1000}
              value={details.natureOfBusiness}
              onChange={(e) => updateDetails({ natureOfBusiness: e.target.value })}
              placeholder="Describe the actual business activities, production lines, inventory flow, and operations seen..."
              className={inputBaseClass}
            />
          </div>

          {/* Operating as declared */}
          <div className="space-y-3 border-t border-line pt-4">
            <span className="text-14 font-medium text-ink block">
              Business operating as declared? *
            </span>
            <SegmentedControl
              label="Business operating as declared"
              value={details.operatingAsDeclared}
              options={[
                { value: 'YES', label: 'Yes' },
                { value: 'PARTIAL', label: 'Partially' },
                { value: 'NO', label: 'No' },
              ]}
              onChange={(operatingAsDeclared) => updateDetails({ operatingAsDeclared })}
            />
            {details.operatingAsDeclared !== 'YES' && (
              <Field id="op-explanation" label="Explanation required" required>
                <textarea
                  id="op-explanation"
                  rows={2}
                  value={details.explanation || ''}
                  onChange={(e) => updateDetails({ explanation: e.target.value })}
                  placeholder="Explain discrepancies between declared business and site observations"
                  className={inputBaseClass}
                />
              </Field>
            )}
          </div>

          {/* Activities */}
          <div className="space-y-2 border-t border-line pt-4">
            <span className="text-14 font-medium text-ink block">
              Business activity observed *
            </span>
            <ChipSelect
              label="Business activity observed"
              options={ACTIVITIES}
              selected={details.activities}
              onChange={(activities) => updateDetails({ activities })}
            />
          </div>

          {/* Hours, Days, Employees */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-line pt-4">
            <Field id="op-hours" label="Operating hours / day" required>
              <input
                id="op-hours"
                type="number"
                inputMode="numeric"
                min={1}
                max={24}
                value={details.hours ?? ''}
                onChange={(e) => updateDetails({ hours: Number(e.target.value) || 0 })}
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
            <Field id="op-days" label="Operating days / week" required>
              <input
                id="op-days"
                type="number"
                inputMode="numeric"
                min={1}
                max={7}
                value={details.daysPerWeek ?? ''}
                onChange={(e) => updateDetails({ daysPerWeek: Number(e.target.value) || 0 })}
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
            <Field
              id="emp-observed"
              label="Employees observed"
              hint={`Declared: ${context.declared.employees}`}
              required
            >
              <input
                id="emp-observed"
                type="number"
                inputMode="numeric"
                min={0}
                value={details.employeesObserved ?? ''}
                onChange={(e) =>
                  updateDetails({ employeesObserved: Number(e.target.value) || 0 })
                }
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
          </div>

          {variance.exceeded && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-card border border-warning/40 bg-warning-soft p-3.5 text-14 text-warning"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Headcount variance of <strong>{variance.pct > 0 ? `+${variance.pct}%` : `${variance.pct}%`}</strong> vs declared ({context.declared.employees} employees) exceeds ±30%. Please verify staffing levels.
              </span>
            </div>
          )}
        </div>

        <div className="hidden sm:flex justify-between">
          <Button variant="outline" onClick={() => navigate('/sv')}>
            Back to overview
          </Button>
          <Button onClick={() => navigate('/sv/locations')}>
            Next: Locations <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Add Custom Customer Rep Modal */}
      <SheetModal
        open={repModalOpen}
        onClose={() => setRepModalOpen(false)}
        title="Add customer representative"
      >
        <form onSubmit={handleAddCustomRep} className="space-y-4">
          <Field id="rep-name" label="Full name" required>
            <input
              id="rep-name"
              type="text"
              required
              value={repName}
              onChange={(e) => setRepName(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="rep-desig" label="Designation" required>
              <input
                id="rep-desig"
                type="text"
                required
                value={repDesig}
                onChange={(e) => setRepDesig(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field id="rep-nric4" label="NRIC last 4 digits">
              <input
                id="rep-nric4"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={repNric4}
                onChange={(e) => setRepNric4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
          </div>
          <Field id="rep-contact" label="Contact number">
            <input
              id="rep-contact"
              type="tel"
              value={repContact}
              onChange={(e) => setRepContact(e.target.value)}
              placeholder="+60 12-345 6789"
              className={inputBaseClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRepModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add person</Button>
          </div>
        </form>
      </SheetModal>
    </AppShell>
  );
}
