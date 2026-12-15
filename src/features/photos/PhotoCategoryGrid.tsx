import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { blobToDataUrl, processCapturedPhoto } from '../../lib/image';
import { PHOTO_CATEGORY_LABELS } from '../../lib/svRules';
import { deletePhotoBlob, loadPhotoBlob, savePhotoBlob } from '../../store/blobStore';
import { useVisitStore } from '../../store/visitStore';
import type { PhotoCategory, PhotoPin, SiteVisitPhoto } from '../../types/sv';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field, inputBaseClass } from '../../components/Field';
import { SheetModal } from '../../components/SheetModal';
import { StickyBar } from '../../components/StickyBar';
import { AnnotationEditor } from './AnnotationEditor';
import { analysePhoto } from '../../lib/aiVision';
import { AiChecksList, AiVerdictBadge } from '../ai/AiBits';
import { useAiAnalysis } from '../ai/useAiAnalysis';
import type { PhotoAiCheck } from '../../types/sv';

const CATEGORIES: PhotoCategory[] = ['EXTERIOR', 'INTERIOR', 'STOCK', 'OTHER'];

function PhotoThumbnail({
  photo,
  onAnnotate,
  onMenu,
}: {
  photo: SiteVisitPhoto;
  onAnnotate: () => void;
  onMenu: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const key = photo.annotatedBlobKey || photo.blobKey;
    loadPhotoBlob(key).then(async (blob) => {
      if (!blob || !active) return;
      const url = await blobToDataUrl(blob);
      if (active) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [photo.blobKey, photo.annotatedBlobKey]);

  return (
    <div className="relative rounded-card border border-line bg-bg overflow-hidden">
      <button
        type="button"
        onClick={onAnnotate}
        className="block w-full aspect-[4/3] bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {src ? (
          <img src={src} alt="Site visit capture" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-12 text-muted">
            Loading...
          </div>
        )}
      </button>
      <div className="absolute left-1.5 top-1.5 pointer-events-none">
        <AiVerdictBadge ai={photo.ai} />
      </div>

      <div className="flex items-center justify-between gap-1 bg-surface px-2.5 py-1.5 border-t border-line">
        <span className="text-[11px] font-medium text-muted truncate">
          {photo.pins.length > 0 ? `${photo.pins.length} pin(s)` : 'Tap to annotate'}
        </span>
        <button
          type="button"
          onClick={onMenu}
          aria-label="Photo options"
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-ink"
        >
          <MoreVertical className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PhotoCategoryGrid() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const addPhoto = useVisitStore((s) => s.addPhoto);
  const updatePhoto = useVisitStore((s) => s.updatePhoto);
  const removePhoto = useVisitStore((s) => s.removePhoto);
  const setPhotoComment = useVisitStore((s) => s.setPhotoComment);
  const addToast = useVisitStore((s) => s.addToast);

  const [selectedLocId, setSelectedLocId] = useState<string>(draft?.locations[0]?.id || '');
  const [editingPhoto, setEditingPhoto] = useState<SiteVisitPhoto | null>(null);
  const [menuPhoto, setMenuPhoto] = useState<SiteVisitPhoto | null>(null);
  const [staleFileQueue, setStaleFileQueue] = useState<{
    file: File;
    category: PhotoCategory;
    takenAt: string;
    processed: Awaited<ReturnType<typeof processCapturedPhoto>>;
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [uploadingCat, setUploadingCat] = useState<PhotoCategory | null>(null);
  /** Photos just uploaded whose AI check found issues, shown straight away. */
  const [aiRemarkIds, setAiRemarkIds] = useState<string[]>([]);
  useAiAnalysis();

  if (!context || !draft) return null;

  const activeLocation =
    draft.locations.find((l) => l.id === selectedLocId) || draft.locations[0];

  if (!activeLocation) {
    return (
      <AppShell>
        <div className="rounded-card border border-line bg-surface p-6 text-center space-y-3">
          <p className="text-16 font-semibold text-ink">Add a location first</p>
          <p className="text-14 text-muted">
            Photos are organised per visited location.
          </p>
          <Button onClick={() => navigate('/sv/locations')}>Go to Locations</Button>
        </div>
      </AppShell>
    );
  }

  const locPhotos = draft.photos.filter((p) => p.locationId === activeLocation.id);

  const saveProcessed = async (
    category: PhotoCategory,
    res: Awaited<ReturnType<typeof processCapturedPhoto>>,
    reason?: string
  ): Promise<{ id: string; ai?: PhotoAiCheck }> => {
    const id = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const blobKey = `photo-${id}`;
    await savePhotoBlob(blobKey, res.watermarkedBlob);
    await savePhotoBlob(`orig-${blobKey}`, res.originalBlob);

    const base = { id, category, takenAt: res.takenAt, geo: res.exifGeo, overrideReason: reason };
    const current = useVisitStore.getState().draft;
    const ai = await analysePhoto(res.originalBlob, base, {
      location: activeLocation,
      checkInAt: current?.checkIn?.at,
      others: (current?.photos || []).filter((p) => p.ai),
    }).catch(() => undefined);

    addPhoto({ ...base, locationId: activeLocation.id, blobKey, pins: [], ai });
    if (ai && (ai.verdict !== 'PASS' || ai.checks.some((c) => c.status !== 'ok'))) {
      setAiRemarkIds((prev) => [...prev, id]);
    }
    return { id, ai };
  };

  /** Upload from the device: file picker on web, camera or gallery on mobile. */
  const handleUpload = async (category: PhotoCategory, files: FileList | null) => {
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;
    setUploadingCat(category);
    try {
      for (const file of list) {
        const processed = await processCapturedPhoto(file, {
          appRef: context.appRef,
          rmId: context.rm.id,
          checkInAt: draft.checkIn?.at,
          fallbackGeo: activeLocation.geo || draft.checkIn,
        });
        if (processed.olderThan24h) {
          // One older photo at a time goes through the reason prompt.
          setStaleFileQueue({ file, category, takenAt: processed.takenAt, processed });
          break;
        }
        await saveProcessed(category, processed);
      }
    } finally {
      setUploadingCat(null);
    }
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/locations')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button fullWidth onClick={() => navigate('/sv/flq')}>
            Next: FLQ
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-22 font-semibold text-ink">2. Site photos</h1>
          <p className="text-14 text-muted">
            Upload photos for each location (at least 1 per location). AI checks each photo for
            quality, scene and location as it uploads. Tap a photo to annotate it.
          </p>
        </div>

        {/* Location tabs */}
        <div className="flex flex-wrap gap-2">
          {draft.locations.map((loc, idx) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => setSelectedLocId(loc.id)}
              className={`min-h-[48px] rounded-card border px-4 text-14 font-medium ${
                activeLocation.id === loc.id
                  ? 'border-primary bg-primary text-white'
                  : 'border-line bg-surface text-ink hover:bg-bg'
              }`}
            >
              Location {idx + 1}
            </button>
          ))}
        </div>

        {/* Category Sections */}
        <div className="space-y-4">
          {CATEGORIES.map((cat) => {
            const catPhotos = locPhotos.filter((p) => p.category === cat);
            const commentKey = `${activeLocation.id}:${cat}`;
            const comment = draft.photoComments?.[commentKey] || '';

            return (
              <section
                key={cat}
                className="rounded-card border border-line bg-surface p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-16 font-semibold text-ink">
                    {PHOTO_CATEGORY_LABELS[cat]}
                  </h2>
                  <Badge tone={catPhotos.length > 0 ? 'success' : 'neutral'}>
                    {catPhotos.length} photo{catPhotos.length === 1 ? '' : 's'}
                  </Badge>
                </div>

                {/* Grid: 2 cols mobile, 4 cols desktop */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {catPhotos.map((ph) => (
                    <PhotoThumbnail
                      key={ph.id}
                      photo={ph}
                      onAnnotate={() => setEditingPhoto(ph)}
                      onMenu={() => setMenuPhoto(ph)}
                    />
                  ))}

                  <label
                    data-testid={`upload-photo-${cat}`}
                    className="min-h-[120px] flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-primary/40 bg-primary-soft/40 p-3 text-center hover:border-primary cursor-pointer focus-within:ring-2 focus-within:ring-primary"
                  >
                    <ImagePlus className="h-7 w-7 text-primary" aria-hidden="true" />
                    <span className="text-12 font-semibold text-primary">
                      {uploadingCat === cat ? 'Uploading…' : 'Upload photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingCat !== null}
                      aria-label={`Upload photo: ${PHOTO_CATEGORY_LABELS[cat]}`}
                      className="sr-only"
                      onChange={(e) => {
                        const files = e.target.files;
                        void handleUpload(cat, files).finally(() => {
                          e.target.value = '';
                        });
                      }}
                    />
                  </label>
                </div>

                {(catPhotos.length > 0 || comment) && (
                  <input
                    type="text"
                    aria-label={`Comment for ${PHOTO_CATEGORY_LABELS[cat]}`}
                    value={comment}
                    onChange={(e) => setPhotoComment(commentKey, e.target.value)}
                    placeholder="Comment on this category (optional)"
                    className={inputBaseClass}
                  />
                )}
              </section>
            );
          })}
        </div>

        <div className="hidden sm:flex justify-between">
          <Button variant="outline" onClick={() => navigate('/sv/locations')}>
            Back
          </Button>
          <Button onClick={() => navigate('/sv/flq')}>
            Next: Forced Labour (FLQ) <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>


      {/* AI remarks straight after upload */}
      <SheetModal
        open={aiRemarkIds.length > 0 && !editingPhoto}
        onClose={() => setAiRemarkIds([])}
        title="AI remarks on your upload"
        description="Issues found as soon as the photo was uploaded. Annotate it, replace it, or keep it."
      >
        <div className="space-y-3" data-testid="ai-upload-remarks">
          {aiRemarkIds.map((pid) => {
            const ph = draft.photos.find((p) => p.id === pid);
            if (!ph?.ai) return null;
            return (
              <div key={pid} className="rounded-xl border border-line p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-14 font-semibold text-ink">{PHOTO_CATEGORY_LABELS[ph.category]}</span>
                  <AiVerdictBadge ai={ph.ai} />
                </div>
                <p className="text-12 text-ink">{ph.ai.summary}</p>
                <AiChecksList ai={ph.ai} compact />
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => {
                      setAiRemarkIds((prev) => prev.filter((x) => x !== pid));
                      setEditingPhoto(ph);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Annotate
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await deletePhotoBlob(ph.blobKey).catch(() => {});
                      await deletePhotoBlob(`orig-${ph.blobKey}`).catch(() => {});
                      removePhoto(ph.id);
                      setAiRemarkIds((prev) => prev.filter((x) => x !== pid));
                    }}
                  >
                    Remove &amp; re-upload
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAiRemarkIds((prev) => prev.filter((x) => x !== pid))}
                  >
                    Keep
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </SheetModal>

      {/* Annotation Editor */}
      {editingPhoto && (
        <AnnotationEditor
          photo={editingPhoto}
          onClose={() => setEditingPhoto(null)}
          onSaved={(annotatedBlobKey, pins: PhotoPin[]) => {
            updatePhoto(editingPhoto.id, { annotatedBlobKey, pins });
            setEditingPhoto(null);
            addToast({ title: 'Annotated copy saved', tone: 'success' });
          }}
        />
      )}

      {/* Photo Options Menu */}
      <SheetModal
        open={!!menuPhoto}
        onClose={() => setMenuPhoto(null)}
        title="Photo actions"
      >
        {menuPhoto && (
          <div className="space-y-2.5">
            {menuPhoto.ai && (
              <div className="rounded-card border border-line bg-bg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-12 font-semibold text-ink">AI validation</span>
                  <AiVerdictBadge ai={menuPhoto.ai} />
                </div>
                <AiChecksList ai={menuPhoto.ai} />
              </div>
            )}
            <Button
              fullWidth
              variant="outline"
              onClick={() => {
                setEditingPhoto(menuPhoto);
                setMenuPhoto(null);
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Annotate photo
            </Button>

            <Field id="move-cat" label="Move to category">
              <select
                id="move-cat"
                value={menuPhoto.category}
                onChange={(e) => {
                  updatePhoto(menuPhoto.id, { category: e.target.value as PhotoCategory });
                  setMenuPhoto(null);
                }}
                className={inputBaseClass}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {PHOTO_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </Field>

            <Button
              fullWidth
              variant="danger"
              onClick={async () => {
                await deletePhotoBlob(menuPhoto.blobKey).catch(() => {});
                if (menuPhoto.annotatedBlobKey) {
                  await deletePhotoBlob(menuPhoto.annotatedBlobKey).catch(() => {});
                }
                removePhoto(menuPhoto.id);
                setMenuPhoto(null);
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete photo
            </Button>
          </div>
        )}
      </SheetModal>

      {/* Stale > 24h EXIF Override Modal */}
      <SheetModal
        open={!!staleFileQueue}
        onClose={() => {
          setStaleFileQueue(null);
          setOverrideReason('');
        }}
        title="Photo older than 24 hours"
        description="EXIF metadata shows this photo was taken more than 24 hours before check-in."
      >
        <div className="space-y-4">
          <Field
            id="stale-reason"
            label="Reason to accept older photo (or cancel to reject)"
            required
          >
            <input
              id="stale-reason"
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="e.g. Camera clock reset; captured during today's visit"
              className={inputBaseClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setStaleFileQueue(null);
                setOverrideReason('');
              }}
            >
              Reject photo
            </Button>
            <Button
              disabled={!overrideReason.trim()}
              onClick={async () => {
                if (!staleFileQueue) return;
                await saveProcessed(
                  staleFileQueue.category,
                  staleFileQueue.processed,
                  overrideReason.trim()
                );
                setStaleFileQueue(null);
                setOverrideReason('');
              }}
            >
              Accept with reason
            </Button>
          </div>
        </div>
      </SheetModal>
    </AppShell>
  );
}
