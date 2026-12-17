import type { PropertyInfo, PropertyValuation } from '../types/sv';

/** Maximum margin of financing on business premises. */
export const MAX_LTV_PCT = 90;

export const PANEL_VALUERS = [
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

/** LTV on the lower of purchase price and market value, one decimal. */
export function valuationLtv(amount: number, property: PropertyInfo, v?: PropertyValuation) {
  const base = Math.min(property.purchasePrice || Infinity, v?.marketValue || Infinity);
  return Number.isFinite(base) && base > 0 ? Math.round((amount / base) * 1000) / 10 : undefined;
}

/** Missing or inconsistent valuation entries, as messages. */
export function valuationErrors(v?: PropertyValuation): string[] {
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
