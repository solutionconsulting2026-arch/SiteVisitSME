import type { PropertyInfo, PropertyValuation, ValuationReport } from '../types/sv';

/** Maximum margin of financing on business premises. */
export const MAX_LTV_PCT = 90;

export const PANEL_VALUERS = [
  'ABC Valuers & Associates Sdn. Bhd.',
  'Henry Butcher Malaysia Sdn. Bhd.',
  'Knight Frank Malaysia Sdn. Bhd.',
  'Rahim & Co International Sdn. Bhd.',
  'CH Williams Talhar & Wong Sdn. Bhd.',
  'Savills (Malaysia) Sdn. Bhd.',
];

export function emptyValuation(): PropertyValuation {
  return {
    valuer: '',
    inspectionDate: new Date().toISOString().slice(0, 10),
    marketValue: 0,
    forcedSaleValue: 0,
    condition: '',
    occupancy: '',
    titleVerified: false,
    remarks: '',
  };
}

/** The valuer's report as a valuation entry: what the RM approves, or starts from when changing it. */
export function valuationFromReport(r: ValuationReport, source: 'REPORT' | 'CHANGED' = 'REPORT'): PropertyValuation {
  return {
    valuer: r.valuer,
    inspectionDate: r.inspectionDate,
    marketValue: r.marketValue,
    forcedSaleValue: r.forcedSaleValue,
    condition: r.condition,
    occupancy: r.occupancy,
    titleVerified: true,
    remarks: r.remarks,
    source,
  };
}

/** LTV on the lower of purchase price and market value, one decimal. */
export function valuationLtv(amount: number, property: PropertyInfo, v?: PropertyValuation) {
  const base = Math.min(property.purchasePrice || Infinity, v?.marketValue || Infinity);
  return Number.isFinite(base) && base > 0 ? Math.round((amount / base) * 1000) / 10 : undefined;
}

/** Missing or inconsistent valuation entries, as messages. */
export function valuationErrors(v?: PropertyValuation, report?: ValuationReport): string[] {
  if (!v && report) return ['Approve the valuation report or change its values'];
  const out: string[] = [];
  if (!v?.valuer) out.push('Select the panel valuer');
  if (!v?.marketValue) out.push('Enter the market value');
  if (!v?.forcedSaleValue) out.push('Enter the forced-sale value');
  else if (v.marketValue && v.forcedSaleValue > v.marketValue) out.push('Forced-sale value cannot exceed market value');
  if (!v?.condition) out.push('Rate the property condition');
  if (!v?.occupancy) out.push('Select the occupancy');
  return out;
}

export const CONDITION_LABEL = { GOOD: 'Good', FAIR: 'Fair', POOR: 'Poor', '': '–' } as const;
export const OCCUPANCY_LABEL = { OWNER_OCCUPIED: 'Owner-occupied', TENANTED: 'Tenanted', VACANT: 'Vacant', '': '–' } as const;
