import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { generateVisitReview } from '../../lib/aiVision';
import { blobToDataUrl } from '../../lib/image';
import { PHOTO_CATEGORY_LABELS } from '../../lib/svRules';
import { loadPhotoBlob } from '../../store/blobStore';
import { useVisitStore } from '../../store/visitStore';
import type { AiVisitReview, SiteVisitPhoto } from '../../types/sv';
import { AppShell } from '../../app/AppShell';
import { Badge, type BadgeTone } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ProgressRing } from '../../components/ProgressRing';
import { StickyBar } from '../../components/StickyBar';
import { inputBaseClass } from '../../components/Field';
import { AiChecksList, AiVerdictBadge } from './AiBits';
import { useAiAnalysis } from './useAiAnalysis';

const RATING: Record<AiVisitReview['rating'], { label: string; tone: BadgeTone }> = {
  SATISFACTORY: { label: 'Satisfactory', tone: 'success' },
  SATISFACTORY_WITH_OBSERVATIONS: { label: 'Satisfactory with observations', tone: 'warning' },
  NEEDS_ATTENTION: { label: 'Needs attention', tone: 'danger' },
};

const STEPS = [
  'Reading AI checks on every photo',
  'Checking photo coverage per location',
  'Cross-checking business details, FLQ and queries',
  'Writing the visit assessment',
];

function Thumb({ photo }: { photo: SiteVisitPhoto }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    loadPhotoBlob(photo.annotatedBlobKey || photo.blobKey).then(async (b) => {
      if (b && on) setSrc(await blobToDataUrl(b));
    });
    return () => {
      on = false;
    };
  }, [photo.blobKey, photo.annotatedBlobKey]);
  return src ? (
    <img src={src} alt="" className="h-20 w-24 sm:h-24 sm:w-32 shrink-0 rounded-lg object-cover border border-line" />
  ) : (
    <div className="h-20 w-24 sm:h-24 sm:w-32 shrink-0 rounded-lg bg-bg border border-line" />
  );
}

function PhotoComment({ photo, index }: { photo: SiteVisitPhoto; index: number }) {
  const navigate = useNavigate();
  const updatePhoto = useVisitStore((s) => s.updatePhoto);
  const [showAll, setShowAll] = useState(false);
  const ai = photo.ai;
  const flagged = ai && ai.verdict !== 'PASS';

  return (
    <li
      data-testid="ai-photo"
      className={`rounded-card border bg-surface p-3 sm:p-4 space-y-3 ${
        ai?.verdict === 'RETAKE' ? 'border-danger/40' : ai?.verdict === 'REVIEW' ? 'border-warning/40' : 'border-line'
      }`}
    >
      <div className="flex gap-3">
        <Thumb photo={photo} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-14 font-semibold text-ink">Photo {index}</span>
            <AiVerdictBadge ai={ai} />
          </div>
          <p className="text-12 text-muted">{PHOTO_CATEGORY_LABELS[photo.category]}</p>
          <p className="text-14 text-ink leading-snug">{ai ? ai.summary : 'AI is checking this photo…'}</p>
        </div>
      </div>

      {ai && (
        <>
          <AiChecksList ai={ai} compact={!showAll} />
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-12 font-semibold text-primary hover:underline"
          >
            {showAll ? 'Show issues only' : `Show all ${ai.checks.length} checks`}
          </button>
        </>
      )}

      {flagged && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={ai.rmNote || ''}
            onChange={(e) => updatePhoto(photo.id, { ai: { ...ai, rmNote: e.target.value } })}
            placeholder={ai.verdict === 'RETAKE' ? 'Explain why this photo is kept (required)' : 'RM comment (optional)'}
            aria-label={`RM comment on photo ${index}`}
            className={`${inputBaseClass} flex-1`}
          />
          <Button variant="outline" onClick={() => navigate('/sv/photos')}>
            <Camera className="h-4 w-4" aria-hidden="true" /> Re-upload
          </Button>
        </div>
      )}
    </li>
  );
}

export function AiReview() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const setAiReview = useVisitStore((s) => s.setAiReview);
  const pending = useAiAnalysis();
  const [step, setStep] = useState<number | null>(null);

  if (!context || !draft) return null;

  const photos = draft.photos;
  const counts = {
    pass: photos.filter((p) => p.ai?.verdict === 'PASS').length,
    review: photos.filter((p) => p.ai?.verdict === 'REVIEW').length,
    retake: photos.filter((p) => p.ai?.verdict === 'RETAKE').length,
  };
  const review = draft.aiReview;
  const stale = !!review && review.photoStats.total !== photos.length;

  const generate = async () => {
    for (let i = 0; i < STEPS.length; i++) {
      setStep(i);
      await new Promise((r) => setTimeout(r, 550));
    }
    const st = useVisitStore.getState();
    if (st.draft && st.context) setAiReview(generateVisitReview(st.draft, st.context));
    setStep(null);
  };

  const nav = (
    <>
      <Button variant="outline" onClick={() => navigate('/sv/queries')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </Button>
      <Button fullWidth onClick={() => navigate('/sv/review')}>
        Next: Review &amp; submit
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </>
  );

  return (
    <AppShell stickyBar={<StickyBar>{nav}</StickyBar>}>
      <div className="space-y-5">
        <div>
          <h1 className="text-22 font-semibold text-ink flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            5. AI review
          </h1>
          <p className="text-14 text-muted mt-0.5">
            Review the AI comments on each photo, respond to anything flagged, then generate the AI
            assessment of the visit.
          </p>
        </div>

        {/* Photo stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Photos checked', value: `${photos.length - pending}/${photos.length}`, cls: 'text-ink' },
            { label: 'Pass', value: counts.pass, cls: 'text-success' },
            { label: 'Observations', value: counts.review, cls: 'text-warning' },
            { label: 'Retake', value: counts.retake, cls: 'text-danger' },
          ].map((t) => (
            <div key={t.label} className="rounded-card border border-line bg-surface px-4 py-3">
              <p className="text-12 text-muted">{t.label}</p>
              <p className={`text-22 font-bold tabular-nums ${t.cls}`}>{t.value}</p>
            </div>
          ))}
        </div>

        {/* Photo-by-photo comments */}
        <section className="space-y-3">
          <h2 className="text-16 font-semibold text-ink">AI comments on photos</h2>
          {photos.length === 0 && (
            <div className="rounded-card border border-line bg-surface p-5 text-center space-y-3">
              <p className="text-14 text-muted">No photos captured yet.</p>
              <Button onClick={() => navigate('/sv/photos')}>
                <Camera className="h-4 w-4" aria-hidden="true" /> Upload photos
              </Button>
            </div>
          )}
          {draft.locations.map((loc, li) => {
            const locPhotos = photos.filter((p) => p.locationId === loc.id);
            if (!locPhotos.length) return null;
            return (
              <div key={loc.id} className="space-y-2">
                <p className="text-12 font-semibold uppercase tracking-wide text-muted">
                  Location {li + 1} · {loc.address || 'No address'}
                </p>
                <ul className="space-y-2.5">
                  {locPhotos.map((p) => (
                    <PhotoComment key={p.id} photo={p} index={photos.indexOf(p) + 1} />
                  ))}
                </ul>
              </div>
            );
          })}
        </section>

        {/* Visit assessment */}
        <section className="rounded-card border border-primary/30 bg-surface p-4 sm:p-5 space-y-4" data-testid="ai-visit-review">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-16 font-semibold text-ink flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              AI assessment of the visit
            </h2>
            {review && step === null && (
              <Button variant="outline" size="sm" onClick={generate} disabled={pending > 0}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Regenerate
              </Button>
            )}
          </div>

          {step !== null && (
            <ol className="space-y-2" aria-live="polite">
              {STEPS.map((s, i) => (
                <li key={s} className={`flex items-center gap-2 text-14 ${i > step ? 'text-muted/60' : 'text-ink'}`}>
                  {i < step ? (
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                  ) : i === step ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-line" />
                  )}
                  {s}
                </li>
              ))}
            </ol>
          )}

          {!review && step === null && (
            <div className="space-y-3">
              <p className="text-14 text-muted">
                The AI reads every photo check together with the locations, FLQ, queries and covenants,
                and writes an overall assessment for credit.
              </p>
              <Button onClick={generate} disabled={pending > 0 || photos.length === 0} data-testid="generate-ai-review">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {pending > 0 ? `Checking ${pending} photo(s)…` : 'Generate AI review'}
              </Button>
            </div>
          )}

          {review && step === null && (
            <div className="space-y-4">
              {stale && (
                <div className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-12 font-semibold text-warning">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Photos changed since this review. Regenerate it.
                </div>
              )}
              <div className="flex items-center gap-4">
                <div className="relative">
                  <ProgressRing pct={review.score} size={72} label={String(review.score)} />
                </div>
                <div className="min-w-0 space-y-1">
                  <Badge tone={RATING[review.rating].tone}>{RATING[review.rating].label}</Badge>
                  <p className="text-16 font-semibold text-ink leading-snug">{review.headline}</p>
                  <p className="text-12 text-muted">Score {review.score}/100</p>
                </div>
              </div>
              <p className="text-14 text-ink leading-relaxed">{review.summary}</p>

              <div className="grid gap-3 lg:grid-cols-3">
                {[
                  { title: 'Strengths', items: review.strengths, icon: <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" /> },
                  { title: 'Concerns', items: review.concerns, icon: <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" /> },
                  { title: 'Recommended actions', items: review.recommendations, icon: <ChevronRight className="h-4 w-4 text-primary shrink-0 mt-0.5" /> },
                ].map((col) => (
                  <div key={col.title} className="rounded-lg bg-bg p-3 space-y-2">
                    <p className="text-12 font-semibold uppercase tracking-wide text-muted">{col.title}</p>
                    {col.items.length ? (
                      <ul className="space-y-1.5">
                        {col.items.map((t) => (
                          <li key={t} className="flex items-start gap-2 text-14 text-ink leading-snug">
                            {col.icon}
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-14 text-muted">None</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
