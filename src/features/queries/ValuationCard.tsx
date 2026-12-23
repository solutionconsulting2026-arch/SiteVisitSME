import { Building2, CheckCircle2, Pencil, RotateCcw } from 'lucide-react';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { useVisitStore } from '../../store/visitStore';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { CONDITION_LABEL, MAX_LTV_PCT, OCCUPANCY_LABEL, PANEL_VALUERS, emptyValuation, valuationFromReport, valuationLtv } from '../../lib/valuation';
import type { PropertyInfo } from '../../types/sv';

const rm = (n: number) => `RM ${n.toLocaleString('en-MY')}`;
const money = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
const dmy = (iso: string) => iso.split('-').reverse().join('.');

/** Valuation of the premises being financed, captured during the visit. */
export function ValuationCard({ property }: { property: PropertyInfo }) {
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const setValuation = useVisitStore((s) => s.setValuation);
  if (!context || !draft) return null;
  const report = property.valuationReport;
  const v = draft.valuation || (report ? valuationFromReport(report) : emptyValuation());
  // With a valuer's report on file the RM approves it or changes it; the form shows only when changing.
  const editing = !report || draft.valuation?.source === 'CHANGED';
  const approved = !!report && draft.valuation?.source === 'REPORT';
  const ltv = valuationLtv(context.aip.amount, property, v);
  const over = ltv !== undefined && ltv > MAX_LTV_PCT;
  const gap = v.marketValue ? Math.round(((v.marketValue - property.purchasePrice) / property.purchasePrice) * 1000) / 10 : undefined;

  return (
    <section data-testid="valuation-card" className="rounded-card border border-line bg-surface p-5 space-y-4">
      <h2 className="flex items-center gap-2 text-16 font-semibold text-ink">
        <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
        Property valuation
      </h2>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 rounded-lg bg-canvas p-4 text-14">
        <div><dt className="text-muted">Property</dt><dd className="font-medium text-ink">{property.type}</dd></div>
        <div><dt className="text-muted">Title</dt><dd className="font-medium text-ink">{property.titleType} ({property.tenure})</dd></div>
        <div className="sm:col-span-2"><dt className="text-muted">Address</dt><dd className="font-medium text-ink">{property.address}</dd></div>
        <div><dt className="text-muted">Purchase price</dt><dd className="font-medium text-ink">{rm(property.purchasePrice)}</dd></div>
        <div><dt className="text-muted">Financing applied</dt><dd className="font-medium text-ink">{rm(context.aip.amount)}</dd></div>
      </dl>

      {report && (
        <div data-testid="valuation-report" className={`rounded-lg border p-4 space-y-3 ${approved ? 'border-success/40 bg-success-soft/40' : 'border-line'}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-14 font-semibold text-ink">Valuation report on file</p>
              <p className="text-12 text-muted">
                {report.valuer} · Ref. {report.ref} · inspected {dmy(report.inspectionDate)} · reported {dmy(report.reportDate)}
              </p>
            </div>
            {approved && (
              <Badge tone="success">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approved
              </Badge>
            )}
            {draft.valuation?.source === 'CHANGED' && <Badge tone="warning">Changed by RM</Badge>}
          </div>
          {!editing && (
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 text-14">
              <div><dt className="text-muted">Market value</dt><dd className="font-semibold text-ink">{rm(report.marketValue)}</dd></div>
              <div><dt className="text-muted">Forced-sale value</dt><dd className="font-semibold text-ink">{rm(report.forcedSaleValue)}</dd></div>
              <div><dt className="text-muted">Condition</dt><dd className="font-medium text-ink">{CONDITION_LABEL[report.condition]}</dd></div>
              <div><dt className="text-muted">Occupancy</dt><dd className="font-medium text-ink">{OCCUPANCY_LABEL[report.occupancy]}</dd></div>
              {report.insuranceValue ? <div><dt className="text-muted">Insurance value</dt><dd className="font-medium text-ink">{rm(report.insuranceValue)}</dd></div> : null}
              <div className="col-span-2 sm:col-span-3"><dt className="text-muted">Title</dt><dd className="font-medium text-ink">{report.titleNo}</dd></div>
              <div className="col-span-2 sm:col-span-4"><dt className="text-muted">Encumbrances</dt><dd className="font-medium text-ink">{report.encumbrances}</dd></div>
              <div className="col-span-2 sm:col-span-4"><dt className="text-muted">Valuer remarks</dt><dd className="text-ink">{report.remarks}</dd></div>
            </dl>
          )}
          <div className="flex flex-wrap gap-2">
            {!approved && (
              <Button size="sm" data-testid="valuation-approve" onClick={() => setValuation(valuationFromReport(report, 'REPORT'))}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {editing ? 'Use report values' : 'Approve valuation'}
              </Button>
            )}
            {editing ? null : (
              <Button size="sm" variant="outline" data-testid="valuation-change" onClick={() => setValuation(valuationFromReport(report, 'CHANGED'))}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Change
              </Button>
            )}
            {editing && draft.valuation?.source === 'CHANGED' && (
              <span className="inline-flex items-center gap-1 text-12 text-muted">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Edit the values below; the report values stay on file.
              </span>
            )}
          </div>
        </div>
      )}

      {editing && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="val-valuer" label="Panel valuer" required>
              <select id="val-valuer" value={v.valuer} onChange={(e) => setValuation({ valuer: e.target.value })} className={inputBaseClass}>
                <option value="">Select</option>
                {PANEL_VALUERS.map((p) => <option key={p}>{p}</option>)}
              </select>
            </Field>
            <Field id="val-date" label="Inspection date" required>
              <input id="val-date" type="date" value={v.inspectionDate} onChange={(e) => setValuation({ inspectionDate: e.target.value })} className={inputBaseClass} />
            </Field>
            <Field id="val-mv" label="Market value (RM)" required>
              <input id="val-mv" inputMode="numeric" value={v.marketValue ? v.marketValue.toLocaleString('en-MY') : ''} onChange={(e) => setValuation({ marketValue: money(e.target.value) })} className={inputBaseClass} />
            </Field>
            <Field id="val-fsv" label="Forced-sale value (RM)" required>
              <input id="val-fsv" inputMode="numeric" value={v.forcedSaleValue ? v.forcedSaleValue.toLocaleString('en-MY') : ''} onChange={(e) => setValuation({ forcedSaleValue: money(e.target.value) })} className={inputBaseClass} />
            </Field>
          </div>

          <p className="text-14 font-medium text-ink">Property condition</p>
          <SegmentedControl
            label="Property condition"
            value={v.condition || undefined}
            options={[{ value: 'GOOD', label: 'Good' }, { value: 'FAIR', label: 'Fair' }, { value: 'POOR', label: 'Poor' }]}
            onChange={(condition) => setValuation({ condition })}
          />
          <p className="text-14 font-medium text-ink">Occupancy</p>
          <SegmentedControl
            label="Occupancy"
            value={v.occupancy || undefined}
            options={[{ value: 'OWNER_OCCUPIED', label: 'Owner-occupied' }, { value: 'TENANTED', label: 'Tenanted' }, { value: 'VACANT', label: 'Vacant' }]}
            onChange={(occupancy) => setValuation({ occupancy })}
          />
          <label className="flex items-center gap-2 text-14 text-ink">
            <input type="checkbox" checked={v.titleVerified} onChange={(e) => setValuation({ titleVerified: e.target.checked })} />
            Title details match the land search (owner, lot number, encumbrances)
          </label>
          <textarea
            aria-label="Valuation remarks"
            rows={2}
            value={v.remarks}
            onChange={(e) => setValuation({ remarks: e.target.value })}
            placeholder="Remarks: access, zoning, defects, comparable transactions"
            className={inputBaseClass}
          />

        </>
      )}

      <div data-testid="valuation-ltv" className={`rounded-lg px-4 py-3 text-14 ${over ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-900'}`}>
        LTV on lower of price and market value: <strong>{ltv !== undefined ? `${ltv}%` : '–'}</strong> (maximum {MAX_LTV_PCT}%)
        {gap !== undefined && <> · Market value {gap >= 0 ? `${gap}% above` : `${Math.abs(gap)}% below`} purchase price</>}
      </div>
    </section>
  );
}
