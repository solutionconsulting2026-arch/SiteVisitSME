import { describe, expect, it } from 'vitest';
import { gpsDistance, isWithin } from './geo';
import { generateVisitReview } from './aiVision';
import {
  buildCrestMapping,
  canSubmit,
  flqResult,
  headcountVariance,
  isTenancyExpiringBeforeTenure,
  businessNature,
  photoMinimums,
  validateSection,
  sectionStatus,
  suggestedRisk,
} from './svRules';
import { CONTEXT_FIXTURES } from '../mocks/fixtures';
import { createDraftFromContext } from '../store/visitStore';

describe('svRules & geo', () => {
  it('computes haversine GPS distance and 500m check', () => {
    const a = { lat: 3.1512, lng: 101.5881 };
    const b = { lat: 3.1515, lng: 101.5884 };
    expect(gpsDistance(a, b)).toBeLessThan(100);
    expect(isWithin(a, b, 500)).toBe(true);

    const far = { lat: 3.165, lng: 101.6 };
    expect(gpsDistance(a, far)).toBeGreaterThan(500);
    expect(isWithin(a, far, 500)).toBe(false);
  });

  it('validates the BRD-scoped sections and allows submit once complete', () => {
    const ctx = CONTEXT_FIXTURES['APP-2026-01801'];
    const draft = createDraftFromContext(ctx);
    expect(sectionStatus('locations', draft, ctx)).toBe('NOT_STARTED');
    expect(canSubmit(draft, ctx).ok).toBe(false);

    const loc = {
      id: 'loc-1',
      address: ctx.declared.operatingAddress,
      source: 'OPERATING' as const,
      types: ['Main operating office'],
      ownership: 'OTHER' as const,
      condition: 'GOOD' as const,
      signage: true,
      licence: true,
      stock: 'ADEQUATE' as const,
    };
    draft.details.natureOfBusiness = 'Organic food processing and packing for retail distribution.';
    draft.locations = [loc];
    expect(sectionStatus('locations', draft, ctx)).toBe('DONE');
    expect(sectionStatus('photos', draft, ctx)).toBe('NOT_STARTED');

    draft.photos = [
      { id: 'p1', locationId: 'loc-1', category: 'EXTERIOR', blobKey: 'k', takenAt: '2026-12-01T00:00:00Z', pins: [] },
    ];
    expect(sectionStatus('photos', draft, ctx)).toBe('DONE');
    expect(photoMinimums(loc, ctx, draft.flq).EXTERIOR).toBe(1);

    (['flq_1', 'flq_2', 'flq_3', 'flq_4', 'flq_5', 'flq_6', 'flq_7', 'flq_8', 'flq_9', 'flq_10'] as const).forEach(
      (k) => {
        draft.flq.answers[k] = { value: 'YES' };
      }
    );
    draft.covenants = (ctx.covenants || []).map((c) => ({ id: c.id, status: 'COMPLIED' as const, remarks: '' }));
    draft.valuation = {
      valuer: 'Knight Frank Malaysia Sdn. Bhd.',
      inspectionDate: '2026-12-17',
      marketValue: 1550000,
      forcedSaleValue: 1240000,
      condition: 'GOOD',
      occupancy: 'VACANT',
      titleVerified: true,
      remarks: '',
    };
    // The AI review must be generated
    expect(canSubmit(draft, ctx).errors.map((e) => e.sectionId)).toEqual(['ai']);
    draft.aiReview = generateVisitReview(draft, ctx);
    expect(canSubmit(draft, ctx)).toEqual({ ok: true, errors: [] });
    expect(sectionStatus('ai', draft, ctx)).not.toBe('NOT_STARTED');
  });

  it('scores FLQ Green / Amber / Red and auto-suggests site risk', () => {
    const ctx = CONTEXT_FIXTURES['APP-2026-01801'];
    const draft = createDraftFromContext(ctx);

    // Default all YES -> GREEN & LOW risk
    (['flq_1', 'flq_2', 'flq_3', 'flq_4', 'flq_5', 'flq_6', 'flq_7', 'flq_8', 'flq_9', 'flq_10'] as const).forEach(
      (k) => {
        draft.flq.answers[k] = { value: 'YES' };
      }
    );
    expect(flqResult(draft.flq).status).toBe('GREEN');
    expect(suggestedRisk(draft).risk).toBe('LOW');

    // 2 UNABLE -> AMBER -> MEDIUM risk
    draft.flq.answers.flq_2 = { value: 'UNABLE' };
    draft.flq.answers.flq_4 = { value: 'UNABLE' };
    expect(flqResult(draft.flq).status).toBe('AMBER');
    expect(suggestedRisk(draft).risk).toBe('MEDIUM');

    // NO on passports (flq_1) -> RED -> HIGH risk
    draft.flq.answers.flq_1 = { value: 'NO' };
    expect(flqResult(draft.flq).status).toBe('RED');
    expect(suggestedRisk(draft).risk).toBe('HIGH');
  });

  it('checks headcount variance, tenancy expiry, canSubmit & crestMapping', () => {
    expect(headcountVariance(60, 42)).toEqual({ exceeded: true, pct: 43 });
    expect(headcountVariance(45, 42)).toEqual({ exceeded: false, pct: 7 });
    expect(isTenancyExpiringBeforeTenure('2028-01-01', '2026-12-08', 60)).toBe(true);
    expect(isTenancyExpiringBeforeTenure('2035-01-01', '2026-12-08', 60)).toBe(false);

    const ctx = CONTEXT_FIXTURES['APP-2026-01801'];
    const draft = createDraftFromContext(ctx);

    const mapping = buildCrestMapping(draft, ctx);
    expect(mapping.APP_REF).toBe('APP-2026-01801');
  });

  it('takes nature of business from the company record and does not require it', () => {
    const ctx = CONTEXT_FIXTURES['APP-2026-01801'];
    expect(businessNature(ctx)).toBe('Engineering activities and related technical consultancy');
    const draft = createDraftFromContext(ctx);
    const errors = validateSection('locations', draft, ctx);
    expect(errors.some((e) => e.fieldPath === 'natureOfBusiness')).toBe(false);
  });
});

import { valuationErrors, valuationFromReport } from './valuation';

describe('valuation report', () => {
  it('asks the RM to approve or change the report, and an approved report is complete', () => {
    const report = CONTEXT_FIXTURES['APP-2026-01801'].property!.valuationReport!;
    expect(valuationErrors(undefined, report)).toEqual(['Approve the valuation report or change its values']);
    expect(valuationErrors(valuationFromReport(report), report)).toEqual([]);
  });
});
