import { Building2 } from 'lucide-react';
import { useVisitStore } from '../../store/visitStore';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { MAX_LTV_PCT, PANEL_VALUERS, emptyValuation, valuationLtv } from '../../lib/valuation';
import type { PropertyInfo } from '../../types/sv';

const rm = (n: number) => `RM ${n.toLocaleString('en-MY')}`;
const money = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

/** Valuation of the premises being financed, captured during the visit. */
export function ValuationCard({ property }: { property: PropertyInfo }) {
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const setValuation = useVisitStore((s) => s.setValuation);
  if (!context || !draft) return null;
  const v = draft.valuation || emptyValuation();
  const ltv = valuationLtv(context.aip.amount, property, draft.valuation);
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

      <div data-testid="valuation-ltv" className={`rounded-lg px-4 py-3 text-14 ${over ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-900'}`}>
        LTV on lower of price and market value: <strong>{ltv !== undefined ? `${ltv}%` : '–'}</strong> (maximum {MAX_LTV_PCT}%)
        {gap !== undefined && <> · Market value {gap >= 0 ? `${gap}% above` : `${Math.abs(gap)}% below`} purchase price</>}
      </div>
    </section>
  );
}
