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
  STOCK: 'Stock / inventory',
  MACHINERY: 'Machinery / equipment',
  WORKERS: "Workers' area / accommodation",
  OTHER: 'Other',
};

export function photoMinimums(
  location: SiteVisitLocation,
  context: Pick<SiteVisitContext, 'financingPurpose'>,
  flq: Pick<SiteVisitDraft['flq'], 'foreignWorkers'>
): Record<PhotoCategory, number> {
  const isEquipment = /equipment|machinery/i.test(context.financingPurpose || '');
  return {
    EXTERIOR: 2,
    INTERIOR: 2,
    STOCK: location.stock !== 'NONE' ? 1 : 0,
    MACHINERY: isEquipment ? 1 : 0,
    WORKERS: (flq.foreignWorkers || 0) > 0 ? 1 : 0,
    OTHER: 0,
  };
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

export function validateSection(
  sectionId: SectionId,
  data: SiteVisitDraft,
  context: SiteVisitContext
): ValidationErrorItem[] {
  const errors: ValidationErrorItem[] = [];

  if (sectionId === 'details') {
    if (!data.details.date) {
      errors.push({ sectionId: 'details', fieldPath: 'date', message: 'Enter visit date' });
    } else {
      const visitDt = new Date(data.details.date);
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      const validUntil = new Date(context.aip.validUntil);
      if (visitDt > today) {
        errors.push({
          sectionId: 'details',
          fieldPath: 'date',
          message: 'Visit date cannot be in the future',
        });
      }
      if (!Number.isNaN(validUntil.getTime()) && visitDt > validUntil) {
        errors.push({
          sectionId: 'details',
          fieldPath: 'date',
          message: 'Visit date must fall within AIP validity period',
        });
      }
    }

    if (!data.details.time) {
      errors.push({ sectionId: 'details', fieldPath: 'time', message: 'Enter visit time' });
    }
    if (data.details.customerReps.length < 1) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'customerReps',
        message: 'Add at least 1 customer representative met',
      });
    }
    const nobLen = (data.details.natureOfBusiness || '').trim().length;
    if (nobLen < 30 || nobLen > 1000) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'natureOfBusiness',
        message: 'Nature of business description must be 30–1000 characters',
      });
    }
    if (
      data.details.operatingAsDeclared !== 'YES' &&
      !(data.details.explanation || '').trim()
    ) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'explanation',
        message: 'Explain why business is not operating fully as declared',
      });
    }
    if (data.details.activities.length < 1) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'activities',
        message: 'Select at least 1 business activity observed',
      });
    }
    if (!data.details.hours || data.details.hours <= 0) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'hours',
        message: 'Enter operating hours per day',
      });
    }
    if (!data.details.daysPerWeek || data.details.daysPerWeek < 1 || data.details.daysPerWeek > 7) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'daysPerWeek',
        message: 'Enter operating days per week (1–7)',
      });
    }
    if (data.details.employeesObserved === undefined || data.details.employeesObserved < 0) {
      errors.push({
        sectionId: 'details',
        fieldPath: 'employeesObserved',
        message: 'Enter employees observed on site',
      });
    }
  }

  if (sectionId === 'locations') {
    if (data.locations.length < 1) {
      errors.push({
        sectionId: 'locations',
        fieldPath: 'locations',
        message: 'Add at least 1 premise location',
      });
    }
    data.locations.forEach((loc, idx) => {
      const label = `Location ${idx + 1}`;
      if (!loc.address.trim()) {
        errors.push({
          sectionId: 'locations',
          fieldPath: `locations.${idx}.address`,
          message: `Enter address for ${label}`,
        });
      }
      if (loc.types.length === 0) {
        errors.push({
          sectionId: 'locations',
          fieldPath: `locations.${idx}.types`,
          message: `Select at least 1 location type for ${label}`,
        });
      }
      if (loc.ownership === 'RENTED') {
        if (!loc.landlord?.trim()) {
          errors.push({
            sectionId: 'locations',
            fieldPath: `locations.${idx}.landlord`,
            message: `Enter landlord name for rented ${label}`,
          });
        }
        if (!loc.tenancyExpiry) {
          errors.push({
            sectionId: 'locations',
            fieldPath: `locations.${idx}.tenancyExpiry`,
            message: `Enter tenancy expiry date for rented ${label}`,
          });
        }
      }
      if (loc.distanceM !== undefined && loc.distanceM > 500 && !loc.distanceReason?.trim()) {
        errors.push({
          sectionId: 'locations',
          fieldPath: `locations.${idx}.distanceReason`,
          message: `Provide a reason why ${label} GPS check-in is ${loc.distanceM} m away`,
        });
      }
    });
  }

  if (sectionId === 'photos') {
    if (data.locations.length === 0) {
      errors.push({
        sectionId: 'photos',
        fieldPath: 'photos',
        message: 'Add at least 1 location before capturing photos',
      });
    }
    data.locations.forEach((loc, idx) => {
      const mins = photoMinimums(loc, context, data.flq);
      const locPhotos = data.photos.filter((p) => p.locationId === loc.id);
      (Object.keys(mins) as PhotoCategory[]).forEach((cat) => {
        const min = mins[cat];
        if (min > 0) {
          const count = locPhotos.filter((p) => p.category === cat).length;
          if (count < min) {
            const needed = min - count;
            errors.push({
              sectionId: 'photos',
              fieldPath: `photos.${loc.id}.${cat}`,
              message: `Add ${needed} more ${PHOTO_CATEGORY_LABELS[cat].toLowerCase()} photo${needed > 1 ? 's' : ''} for Location ${idx + 1}`,
            });
          }
        }
      });
    });
    data.photos.forEach((p, idx) => {
      const hasBlankPin = p.pins.some((pin) => !pin.note.trim());
      if (hasBlankPin) {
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
      const ans = data.flq.answers?.[item.id]?.value;
      if (!ans) {
        errors.push({
          sectionId: 'flq',
          fieldPath: `flq.answers.${item.id}`,
          message: `Answer FLQ item ${item.num}`,
        });
      } else if (ans === 'NA' && !(item.foreignOptional && data.flq.foreignWorkers === 0)) {
        errors.push({
          sectionId: 'flq',
          fieldPath: `flq.answers.${item.id}`,
          message: `FLQ item ${item.num} cannot be N/A when foreign workers are present`,
        });
      }
    }
    if (data.flq.recruitmentThroughAgent && !data.flq.agent?.trim()) {
      errors.push({
        sectionId: 'flq',
        fieldPath: 'flq.agent',
        message: 'Enter recruitment agent name',
      });
    }
    const res = flqResult(data.flq);
    if (res.status === 'RED' && !data.flq.escalation?.trim()) {
      errors.push({
        sectionId: 'flq',
        fieldPath: 'flq.escalation',
        message: 'FLQ is Red: escalation note is mandatory',
      });
    }
  }

  if (sectionId === 'queries') {
    context.perfios.queries.forEach((q, idx) => {
      const resp = data.queries.find((r) => r.id === q.id);
      if (!resp || !resp.explanation.trim() || !resp.assessment) {
        errors.push({
          sectionId: 'queries',
          fieldPath: `queries.${idx}`,
          message: `Record customer explanation and RM assessment for query ${idx + 1}`,
        });
      }
    });
    (context.covenants || []).forEach((cov, idx) => {
      const resp = data.covenants.find((c) => c.id === cov.id);
      if (!resp || !resp.status) {
        errors.push({
          sectionId: 'queries',
          fieldPath: `covenants.${idx}`,
          message: `Record compliance status for covenant ${idx + 1}`,
        });
      } else if (resp.status === 'NOT_COMPLIED' && !resp.remarks?.trim()) {
        errors.push({
          sectionId: 'queries',
          fieldPath: `covenants.${idx}.remarks`,
          message: `Provide justification for non-complied covenant ${idx + 1}`,
        });
      }
    });
  }

  if (sectionId === 'recommend') {
    if (
      data.recommendation.decision === 'PROCEED_CONDITIONS' &&
      data.recommendation.conditions.filter((c) => c.trim()).length === 0
    ) {
      errors.push({
        sectionId: 'recommend',
        fieldPath: 'recommendation.conditions',
        message: 'Add at least 1 condition for "Proceed with conditions"',
      });
    }
    const sug = suggestedRisk(data);
    if (
      data.recommendation.risk !== sug.risk &&
      !data.recommendation.riskOverrideReason?.trim()
    ) {
      errors.push({
        sectionId: 'recommend',
        fieldPath: 'recommendation.riskOverrideReason',
        message: 'Provide a reason for overriding the suggested risk rating',
      });
    }
    const sumLen = (data.recommendation.summary || '').trim().length;
    if (sumLen < 50 || sumLen > 1500) {
      errors.push({
        sectionId: 'recommend',
        fieldPath: 'recommendation.summary',
        message: 'Recommendation summary must be 50–1500 characters',
      });
    }
  }

  if (sectionId === 'review') {
    if (!data.signatures.rm) {
      errors.push({
        sectionId: 'review',
        fieldPath: 'signatures.rm',
        message: 'RM signature is required before submission',
      });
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

  if (sectionId === 'details') {
    const touched =
      data.details.customerReps.length > 0 ||
      data.details.natureOfBusiness.trim().length > 0 ||
      data.details.activities.length > 0;
    if (!touched) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }

  if (sectionId === 'locations') {
    if (data.locations.length === 0) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }

  if (sectionId === 'photos') {
    if (data.photos.length === 0) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }

  if (sectionId === 'flq') {
    const answeredCount = Object.values(data.flq.answers || {}).filter((a) => !!a?.value).length;
    if (answeredCount === 0) return 'NOT_STARTED';
    const res = flqResult(data.flq);
    if (res.status === 'RED' && errors.length === 0) return 'HAS_ISSUES';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }

  if (sectionId === 'queries') {
    const hasItems = context.perfios.queries.length > 0 || (context.covenants?.length || 0) > 0;
    if (!hasItems && !data.observations.trim()) return 'DONE';
    const anyAnswered =
      data.queries.some((q) => !!q.explanation.trim() || !!q.assessment) ||
      data.covenants.some((c) => !!c.status);
    if (!anyAnswered && hasItems) return 'NOT_STARTED';
    const hasIssues =
      data.queries.some((q) => q.assessment === 'NOT_SATISFACTORY') ||
      data.covenants.some((c) => c.status === 'NOT_COMPLIED');
    if (errors.length === 0) return hasIssues ? 'HAS_ISSUES' : 'DONE';
    return 'IN_PROGRESS';
  }

  if (sectionId === 'recommend') {
    const touched =
      data.recommendation.summary.trim().length > 0 ||
      data.recommendation.conditions.length > 0;
    if (!touched) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }

  if (sectionId === 'review') {
    if (!data.signatures.rm && !data.checkOut) return 'NOT_STARTED';
    return errors.length === 0 ? 'DONE' : 'IN_PROGRESS';
  }

  return 'NOT_STARTED';
}

export function overallCompletionPct(
  data: SiteVisitDraft,
  context: SiteVisitContext
): number {
  const sections: SectionId[] = [
    'details',
    'locations',
    'photos',
    'flq',
    'queries',
    'recommend',
    'review',
  ];
  const doneCount = sections.filter((id) => {
    const st = sectionStatus(id, data, context);
    return st === 'DONE' || st === 'HAS_ISSUES';
  }).length;
  return Math.round((doneCount / sections.length) * 100);
}

export function canSubmit(
  data: SiteVisitDraft,
  context: SiteVisitContext
): { ok: boolean; errors: ValidationErrorItem[] } {
  const sections: SectionId[] = [
    'details',
    'locations',
    'photos',
    'flq',
    'queries',
    'recommend',
    'review',
  ];
  const allErrors = sections.flatMap((id) => validateSection(id, data, context));
  return {
    ok: allErrors.length === 0,
    errors: allErrors,
  };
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
