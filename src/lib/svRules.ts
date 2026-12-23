import { valuationErrors } from './valuation';
import type {
  FlqItemId,
  PhotoCategory,
  SectionId,
  SectionStatus,
  SiteVisitContext,
  SiteVisitDraft,
  SiteVisitLocation,
} from '../types/sv';

export interface FlqItemDef {
  id: FlqItemId;
  num: number;
  label: string;
  redFlagOnNo: boolean;
  foreignOptional: boolean;
}

export const FLQ_ITEMS: FlqItemDef[] = [
  {
    id: 'flq_1',
    num: 1,
    label: 'Workers keep their own passports and identity documents',
    redFlagOnNo: true,
    foreignOptional: true,
  },
  {
    id: 'flq_2',
    num: 2,
    label: "Wages are paid in full, on time, into workers' own accounts (payroll evidence seen)",
    redFlagOnNo: false,
    foreignOptional: false,
  },
  {
    id: 'flq_3',
    num: 3,
    label: 'No recruitment fees or related costs are charged to workers',
    redFlagOnNo: true,
    foreignOptional: true,
  },
  {
    id: 'flq_4',
    num: 4,
    label: 'Working hours and overtime are within legal limits and voluntary',
    redFlagOnNo: false,
    foreignOptional: false,
  },
  {
    id: 'flq_5',
    num: 5,
    label: 'Workers can leave the premises and their employment freely',
    redFlagOnNo: true,
    foreignOptional: false,
  },
  {
    id: 'flq_6',
    num: 6,
    label: 'Accommodation meets minimum standards (Act 446)',
    redFlagOnNo: false,
    foreignOptional: true,
  },
  {
    id: 'flq_7',
    num: 7,
    label: 'No signs of threats, intimidation or physical restraint',
    redFlagOnNo: true,
    foreignOptional: false,
  },
  {
    id: 'flq_8',
    num: 8,
    label: 'No deductions that create debt bondage',
    redFlagOnNo: true,
    foreignOptional: false,
  },
  {
    id: 'flq_9',
    num: 9,
    label: 'Written employment contracts in a language the worker understands',
    redFlagOnNo: false,
    foreignOptional: false,
  },
  {
    id: 'flq_10',
    num: 10,
    label: 'No child labour observed',
    redFlagOnNo: true,
    foreignOptional: false,
  },
];

export const PHOTO_CATEGORY_LABELS: Record<PhotoCategory, string> = {
  EXTERIOR: 'Premises exterior & signage',
  INTERIOR: 'Interior / operations',
  STOCK: 'Stock, machinery & equipment',
  MACHINERY: 'Machinery / equipment',
  WORKERS: "Workers' area / accommodation",
  OTHER: 'Other (workers area, etc.)',
};

/** Suggested photos per location (shown as guidance; only 1 photo per location is mandatory). */
export function photoMinimums(
  _location: SiteVisitLocation,
  _context: Pick<SiteVisitContext, 'financingPurpose'>,
  _flq: Pick<SiteVisitDraft['flq'], 'foreignWorkers'>
): Record<PhotoCategory, number> {
  return { EXTERIOR: 1, INTERIOR: 1, STOCK: 0, MACHINERY: 0, WORKERS: 0, OTHER: 0 };
}

export function flqResult(flq: SiteVisitDraft['flq']): {
  status: 'GREEN' | 'AMBER' | 'RED';
  reasons: string[];
} {
  const redReasons: string[] = [];
  const amberReasons: string[] = [];
  let unableCount = 0;

  for (const item of FLQ_ITEMS) {
    const ans = flq.answers?.[item.id]?.value;
    if (ans === 'NO') {
      if (item.redFlagOnNo) {
        redReasons.push(`Red flag on item ${item.num}: ${item.label}`);
      } else {
        amberReasons.push(`Non-compliance on item ${item.num}: ${item.label}`);
      }
    } else if (ans === 'UNABLE') {
      unableCount += 1;
    }
  }

  if (redReasons.length > 0) {
    return { status: 'RED', reasons: redReasons };
  }
  if (amberReasons.length > 0 || unableCount >= 2) {
    if (unableCount >= 2) {
      amberReasons.push(`${unableCount} indicators marked "Unable to verify"`);
    }
    return { status: 'AMBER', reasons: amberReasons };
  }
  return { status: 'GREEN', reasons: ['All checked indicators satisfactory'] };
}

export function suggestedRisk(
  data: SiteVisitDraft
): { risk: 'LOW' | 'MEDIUM' | 'HIGH'; reasons: string[] } {
  const flq = flqResult(data.flq);
  const highReasons: string[] = [];
  const medReasons: string[] = [];

  if (flq.status === 'RED') {
    highReasons.push('Forced Labour Questionnaire returned a Red flag');
  }
  if (data.details.operatingAsDeclared !== 'YES') {
    highReasons.push(
      `Business operating status is "${data.details.operatingAsDeclared === 'NO' ? 'No' : 'Partially'}"`
    );
  }

  if (highReasons.length > 0) {
    return { risk: 'HIGH', reasons: highReasons };
  }

  if (flq.status === 'AMBER') {
    medReasons.push('Forced Labour Questionnaire returned Amber');
  }
  const hasBadQuery = data.queries.some((q) => q.assessment === 'NOT_SATISFACTORY');
  if (hasBadQuery) {
    medReasons.push('At least one bank-statement query marked Not satisfactory');
  }
  const hasBreachedCovenant = data.covenants.some((c) => c.status === 'NOT_COMPLIED');
  if (hasBreachedCovenant) {
    medReasons.push('At least one existing covenant marked Not complied');
  }

  if (medReasons.length > 0) {
    return { risk: 'MEDIUM', reasons: medReasons };
  }

  return { risk: 'LOW', reasons: ['No material site, FLQ, or query issues observed'] };
}

export function headcountVariance(
  observed: number | undefined,
  declared: number | undefined
): { exceeded: boolean; pct: number } {
  if (!observed || !declared || declared <= 0) {
    return { exceeded: false, pct: 0 };
  }
  const pct = Math.round(((observed - declared) / declared) * 100);
  return { exceeded: Math.abs(pct) > 30, pct };
}

export function isTenancyExpiringBeforeTenure(
  tenancyExpiry: string | undefined,
  visitDate: string | undefined,
  tenureMonths: number
): boolean {
  if (!tenancyExpiry || !tenureMonths) return false;
  const expiryDt = new Date(tenancyExpiry);
  const baseDt = visitDate ? new Date(visitDate) : new Date();
  if (Number.isNaN(expiryDt.getTime()) || Number.isNaN(baseDt.getTime())) return false;
  const tenureEnd = new Date(baseDt);
  tenureEnd.setMonth(tenureEnd.getMonth() + tenureMonths);
  return expiryDt < tenureEnd;
}

export interface ValidationErrorItem {
  sectionId: SectionId;
  fieldPath: string;
  message: string;
}

/** Sections of the site visit, as scoped by the RM Portal BRD (3.9.1 Site Visit, 3.10 Sales Queries). */
export const SV_SECTIONS: SectionId[] = ['locations', 'photos', 'flq', 'queries', 'ai', 'review'];

/** Nature of business from the company record (MSIC description, without the code). */
export function businessNature(context?: Pick<SiteVisitContext, 'declared'> | null): string {
  const msic = context?.declared?.msic || '';
  return msic.replace(/^\s*\d+\s*[—–-]\s*/, '').trim();
}

export function validateSection(
  sectionId: SectionId,
  data: SiteVisitDraft,
  context: SiteVisitContext
): ValidationErrorItem[] {
  const errors: ValidationErrorItem[] = [];

  if (sectionId === 'locations') {
    if (data.locations.length < 1) {
      errors.push({ sectionId: 'locations', fieldPath: 'locations', message: 'Add at least 1 site location' });
    }
    data.locations.forEach((loc, idx) => {
      if (!loc.address.trim()) {
        errors.push({
          sectionId: 'locations',
          fieldPath: `locations.${idx}.address`,
          message: `Enter address for Location ${idx + 1}`,
        });
      }
      if (loc.types.length === 0) {
        errors.push({
          sectionId: 'locations',
          fieldPath: `locations.${idx}.types`,
          message: `Select what Location ${idx + 1} is used for`,
        });
      }
    });
  }

  if (sectionId === 'photos') {
    data.locations.forEach((loc, idx) => {
      if (!data.photos.some((p) => p.locationId === loc.id)) {
        errors.push({
          sectionId: 'photos',
          fieldPath: `photos.${loc.id}`,
          message: `Add at least 1 photo for Location ${idx + 1}`,
        });
      }
    });
    data.photos.forEach((p, idx) => {
      if (p.pins.some((pin) => !pin.note.trim())) {
        errors.push({
          sectionId: 'photos',
          fieldPath: `photos.${p.id}.pins`,
          message: `Photo ${idx + 1} has an annotation pin without a comment`,
        });
      }
    });
  }

  if (sectionId === 'flq') {
    for (const item of FLQ_ITEMS) {
      if (!data.flq.answers?.[item.id]?.value) {
        errors.push({ sectionId: 'flq', fieldPath: `flq.answers.${item.id}`, message: `Answer FLQ question ${item.num}` });
      }
    }
    if (flqResult(data.flq).status === 'RED' && !data.flq.escalation?.trim()) {
      errors.push({ sectionId: 'flq', fieldPath: 'flq.escalation', message: 'FLQ is Red: add an escalation note' });
    }
  }

  if (sectionId === 'queries') {
    // Property financing: the valuation must be complete.
    if (context.property) {
      valuationErrors(data.valuation, context.property.valuationReport).forEach((message, idx) =>
        errors.push({ sectionId: 'queries', fieldPath: `valuation.${idx}`, message })
      );
    }
    // ETB covenants need a status.
    (context.covenants || []).forEach((cov, idx) => {
      const resp = data.covenants.find((c) => c.id === cov.id);
      if (!resp || !resp.status) {
        errors.push({
          sectionId: 'queries',
          fieldPath: `covenants.${idx}`,
          message: `Indicate whether covenant ${idx + 1} is complied`,
        });
      } else if (resp.status === 'NOT_COMPLIED' && !resp.remarks?.trim()) {
        errors.push({
          sectionId: 'queries',
          fieldPath: `covenants.${idx}.remarks`,
          message: `Add justification for non-complied covenant ${idx + 1}`,
        });
      }
    });
  }

  if (sectionId === 'ai') {
    data.photos.forEach((p, idx) => {
      if (p.ai?.verdict === 'RETAKE' && !p.ai.rmNote?.trim()) {
        errors.push({
          sectionId: 'ai',
          fieldPath: `photos.${p.id}.ai`,
          message: `Photo ${idx + 1} was flagged by AI: retake it or add a note`,
        });
      }
    });
    if (!data.aiReview) {
      errors.push({ sectionId: 'ai', fieldPath: 'aiReview', message: 'Generate the AI review of the visit' });
    } else if (data.aiReview.photoStats.total !== data.photos.length) {
      errors.push({ sectionId: 'ai', fieldPath: 'aiReview', message: 'Photos changed since the AI review: regenerate it' });
    }
  }

  return errors;
}

export function sectionStatus(
  sectionId: SectionId,
  data: SiteVisitDraft,
  context: SiteVisitContext
): SectionStatus {
  const errors = validateSection(sectionId, data, context);

  if (sectionId === 'locations') {
    if (data.locations.length === 0) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }
  if (sectionId === 'photos') {
    if (data.photos.length === 0) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }
  if (sectionId === 'flq') {
    const answered = Object.values(data.flq.answers || {}).filter((a) => !!a?.value).length;
    if (answered === 0) return 'NOT_STARTED';
    if (errors.length > 0) return 'IN_PROGRESS';
    return flqResult(data.flq).status === 'RED' ? 'HAS_ISSUES' : 'DONE';
  }
  if (sectionId === 'queries') {
    if (errors.length > 0) {
      return data.covenants.some((c) => !!c.status) || !!data.valuation ? 'IN_PROGRESS' : 'NOT_STARTED';
    }
    return data.covenants.some((c) => c.status === 'NOT_COMPLIED') ? 'HAS_ISSUES' : 'DONE';
  }
  if (sectionId === 'ai') {
    if (!data.aiReview) return 'NOT_STARTED';
    if (errors.length > 0) return 'IN_PROGRESS';
    return data.aiReview.rating === 'NEEDS_ATTENTION' ? 'HAS_ISSUES' : 'DONE';
  }
  if (sectionId === 'review') {
    return data.submission?.status === 'SUBMITTED' ? 'DONE' : 'NOT_STARTED';
  }
  return 'NOT_STARTED';
}

export function overallCompletionPct(data: SiteVisitDraft, context: SiteVisitContext): number {
  const sections = SV_SECTIONS.filter((id) => id !== 'review');
  const done = sections.filter((id) => {
    const st = sectionStatus(id, data, context);
    return st === 'DONE' || st === 'HAS_ISSUES';
  }).length;
  return Math.round((done / sections.length) * 100);
}

export function canSubmit(
  data: SiteVisitDraft,
  context: SiteVisitContext
): { ok: boolean; errors: ValidationErrorItem[] } {
  const errors = SV_SECTIONS.flatMap((id) => validateSection(id, data, context));
  return { ok: errors.length === 0, errors };
}

export function buildCrestMapping(
  data: SiteVisitDraft,
  context: SiteVisitContext
): Record<string, string> {
  const flq = flqResult(data.flq);
  const sug = suggestedRisk(data);
  const map: Record<string, string> = {
    APP_REF: context.appRef,
    VISIT_ID: data.visitId,
    VISIT_DATE: data.details.date,
    VISIT_TYPE: data.details.type,
    OPERATING_AS_DECLARED: data.details.operatingAsDeclared,
    EMPLOYEES_OBSERVED: String(data.details.employeesObserved ?? ''),
    FOREIGN_WORKERS: String(data.flq.foreignWorkers ?? 0),
    FLQ_RESULT: flq.status,
    FLQ_NOTIFY_COMPLIANCE: data.flq.notifyCompliance ? 'Y' : 'N',
    SUGGESTED_RISK: sug.risk,
    FINAL_RISK: data.recommendation.risk,
    RM_RECOMMENDATION: data.recommendation.decision,
    RM_ID: data.rmId,
  };

  FLQ_ITEMS.forEach((item) => {
    map[`FLQ_Q${item.num}`] = data.flq.answers?.[item.id]?.value || '';
  });

  return map;
}
