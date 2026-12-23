import { useState } from 'react';
import { valuationFromReport } from '../../lib/valuation';
import { useNavigate } from 'react-router-dom';
import { SlidersHorizontal, Sparkles, WifiOff } from 'lucide-react';
import { getSvDb } from '../../mocks/db';
import { createSamplePhotoBlob } from '../../mocks/sample-photos/samplePhotos';
import { processCapturedPhoto } from '../../lib/image';
import { PHOTO_CATEGORY_LABELS, photoMinimums } from '../../lib/svRules';
import { savePhotoBlob } from '../../store/blobStore';
import { useVisitStore } from '../../store/visitStore';
import type { PhotoCategory, SiteVisitDraft, SiteVisitPhoto } from '../../types/sv';
import { Button } from '../../components/Button';
import { SheetModal } from '../../components/SheetModal';

export function DemoPanel() {
  const navigate = useNavigate();
  const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const forceOffline = useVisitStore((s) => s.forceOffline);
  const setForceOffline = useVisitStore((s) => s.setForceOffline);
  const replaceDraft = useVisitStore((s) => s.replaceDraft);
  const addToast = useVisitStore((s) => s.addToast);

  const [open, setOpen] = useState(false);
  const [filling, setFilling] = useState(false);

  if (!isDemoMode) return null;

  const handleToggleOffline = (next: boolean) => {
    setForceOffline(next);
    getSvDb().forceOffline = next;
    addToast({
      title: next ? 'Offline mode enabled' : 'Back online',
      message: next
        ? 'Submissions will queue locally until reconnected.'
        : 'Queued submissions will retry automatically.',
      tone: next ? 'warning' : 'success',
    });
  };

  const handleFillSampleData = async () => {
    if (!context || !draft) return;
    setFilling(true);
    try {
      const nowIso = new Date().toISOString();
      const locId = draft.locations[0]?.id || `loc-${Date.now()}`;
      const sampleLoc = {
        id: locId,
        address: context.declared.operatingAddress,
        source: 'OPERATING' as const,
        types: ['Main operating office', 'Warehouse'],
        ownership: 'RENTED' as const,
        landlord: 'Taman Maju Jaya Properties Sdn Bhd',
        tenancyExpiry: '2032-12-31',
        condition: 'GOOD' as const,
        signage: true,
        licence: true,
        stock: 'ADEQUATE' as const,
        geo: { at: nowIso, lat: 3.1512, lng: 101.5881, accuracyM: 12, denied: false },
        distanceM: 45,
      };

      const isVortex = context.appRef === 'APP-2026-01802';
      const flqState: SiteVisitDraft['flq'] = {
        totalWorkers: context.declared.employees,
        foreignWorkers: isVortex ? 20 : 6,
        countries: ['Indonesia', 'Nepal'],
        recruitmentThroughAgent: false,
        answers: {
          flq_1: { value: 'YES', note: 'Workers retain passports in personal lockers.' },
          flq_2: { value: 'YES', note: 'Verified November payroll bank transfer slips.' },
          flq_3: { value: 'YES' },
          flq_4: { value: 'YES' },
          flq_5: { value: 'YES' },
          flq_6: { value: 'YES' },
          flq_7: { value: 'YES' },
          flq_8: { value: 'YES' },
          flq_9: { value: 'YES' },
          flq_10: { value: 'YES' },
        },
      };

      const mins = photoMinimums(sampleLoc, context, flqState);
      const photos: SiteVisitPhoto[] = [];
      for (const cat of Object.keys(mins) as PhotoCategory[]) {
        const count = mins[cat];
        for (let i = 0; i < count; i++) {
          const blob = await createSamplePhotoBlob(
            `${PHOTO_CATEGORY_LABELS[cat]} #${i + 1}`,
            context.companyName
          );
          const file = new File([blob], `${cat.toLowerCase()}-${i + 1}.jpg`, {
            type: 'image/jpeg',
          });
          const processed = await processCapturedPhoto(file, {
            appRef: context.appRef,
            rmId: context.rm.id,
            checkInAt: nowIso,
            fallbackGeo: sampleLoc.geo,
          });
          const id = `ph-demo-${cat}-${i + 1}-${Date.now()}`;
          const blobKey = `photo-${id}`;
          await savePhotoBlob(blobKey, processed.watermarkedBlob);
          await savePhotoBlob(`orig-${blobKey}`, processed.originalBlob);
          photos.push({
            id,
            locationId: locId,
            category: cat,
            blobKey,
            takenAt: processed.takenAt,
            geo: processed.exifGeo,
            pins: [],
          });
        }
      }

      const nextDraft: SiteVisitDraft = {
        ...draft,
        startedAt: draft.startedAt || nowIso,
        checkIn: draft.checkIn || sampleLoc.geo,
        details: {
          ...draft.details,
          customerReps: [
            {
              id: context.directors[0]?.id || 'rep-1',
              name: context.directors[0]?.name || 'Managing Director',
              designation: context.directors[0]?.role || 'Managing Director',
              nricLast4: context.directors[0]?.nricLast4 || '5482',
              contact: '+60 12-345 6789',
            },
          ],
          natureOfBusiness:
            'Active processing, packing, and cold-storage distribution observed across two production shifts with full inventory turnover.',
          operatingAsDeclared: 'YES',
          activities: ['Warehousing', 'Logistics'],
          hours: 9,
          daysPerWeek: 6,
          employeesObserved: context.declared.employees,
        },
        locations: [sampleLoc],
        photos,
        photoComments: {
          [`${locId}:EXTERIOR`]: 'Company signage and entrance match the declared operating address.',
          [`${locId}:INTERIOR`]: 'Active processing and packing line; stock neatly organised.',
        },
        flq: flqState,
        queries: context.perfios.queries.map((q) => ({
          id: q.id,
          explanation:
            'Director confirmed payment was for bulk raw material supplier settlement; invoice sighted on site.',
          assessment: 'SATISFACTORY' as const,
        })),
        covenants: (context.covenants || []).map((c) => ({
          id: c.id,
          status: 'COMPLIED' as const,
          remarks: 'Verified during management discussion.',
        })),
        ...(context.property && {
          valuation: context.property.valuationReport ? valuationFromReport(context.property.valuationReport) : {
            valuer: 'Knight Frank Malaysia Sdn. Bhd.',
            inspectionDate: new Date().toISOString().slice(0, 10),
            marketValue: Math.round((context.property.purchasePrice * 1.033) / 10000) * 10000,
            forcedSaleValue: Math.round((context.property.purchasePrice * 0.83) / 10000) * 10000,
            condition: 'GOOD' as const,
            occupancy: 'VACANT' as const,
            titleVerified: true,
            remarks: 'Semi-detached factory in an established industrial park with good road access; no visible defects. Comparable sales RM 175–195 psf.',
          },
        }),
        observations:
          'Premises are clean, well-maintained, and operating at ~80% capacity with clear company signage.',
        recommendation: {
          decision: 'PROCEED',
          conditions: [],
          risk: 'LOW',
          summary:
            'Site visit confirms genuine ongoing business operations matching declared scale, sound stock levels, and satisfactory labour compliance.',
        },
      };

      replaceDraft(nextDraft);
      setOpen(false);
      addToast({
        title: 'Sample site visit filled',
        message: 'All sections filled. Review and submit when ready.',
        tone: 'success',
      });
    } finally {
      setFilling(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Site Visit Demo Panel"
        className="fixed bottom-24 sm:bottom-5 left-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full border border-primary/30 bg-surface px-4 text-14 font-semibold text-primary shadow-sm hover:bg-primary-soft"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        <span>Demo</span>
      </button>

      <SheetModal
        open={open}
        onClose={() => setOpen(false)}
        title="Demo control panel"
        description="Simulate field network conditions and populate sample visit data."
      >
        <div className="space-y-4">
          <div className="rounded-card border border-line p-4 space-y-2">
            <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[48px]">
              <div className="flex items-center gap-2.5">
                <WifiOff className="h-5 w-5 text-warning" aria-hidden="true" />
                <div>
                  <p className="text-14 font-semibold text-ink">Force offline</p>
                  <p className="text-12 text-muted">
                    Fail network requests to test the offline submission queue
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={forceOffline}
                onChange={(e) => handleToggleOffline(e.target.checked)}
                className="h-5 w-5 rounded border-line text-primary"
              />
            </label>
          </div>

          {context && draft && (
            <Button fullWidth loading={filling} onClick={handleFillSampleData}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Fill sample data (2-min demo)
            </Button>
          )}

          <div className="border-t border-line pt-3 space-y-2">
            <p className="text-12 font-semibold text-muted">Switch demo token:</p>
            <div className="flex flex-wrap gap-2">
              {['demo-nusantara', 'demo-vortex', 'demo-expired', 'demo-used'].map((tok) => (
                <Button
                  key={tok}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    navigate(`/sv/gate#t=${tok}`);
                  }}
                >
                  {tok}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </SheetModal>
    </>
  );
}
