import { useEffect, useRef, useState } from 'react';
import { analysePhoto } from '../../lib/aiVision';
import { loadPhotoBlob } from '../../store/blobStore';
import { useVisitStore } from '../../store/visitStore';

/**
 * Runs AI validation on every photo of the visit that has not been analysed yet
 * (new captures, demo data, photos restored from an older session).
 * Returns the number of photos still being analysed.
 */
export function useAiAnalysis(): number {
  const photos = useVisitStore((s) => s.draft?.photos || []);
  const pending = photos.filter((p) => !p.ai).length;
  const running = useRef(false);
  const [, force] = useState(0);

  useEffect(() => {
    if (running.current || pending === 0) return;
    running.current = true;
    (async () => {
      try {
        for (;;) {
          const st = useVisitStore.getState();
          const draft = st.draft;
          const next = draft?.photos.find((p) => !p.ai);
          if (!draft || !next) break;
          const blob =
            (await loadPhotoBlob(`orig-${next.blobKey}`).catch(() => null)) ||
            (await loadPhotoBlob(next.blobKey).catch(() => null));
          if (!blob) {
            st.updatePhoto(next.id, {
              ai: {
                analysedAt: new Date().toISOString(),
                score: 0,
                verdict: 'RETAKE',
                summary: 'Retake recommended: the image could not be read on this device.',
                checks: [{ id: 'read', label: 'Image', status: 'fail', detail: 'Image file missing.' }],
                hash: '',
              },
            });
            continue;
          }
          const ai = await analysePhoto(blob, next, {
            location: draft.locations.find((l) => l.id === next.locationId),
            checkInAt: draft.checkIn?.at,
            others: draft.photos.filter((p) => p.ai),
          });
          useVisitStore.getState().updatePhoto(next.id, { ai });
        }
      } finally {
        running.current = false;
        force((n) => n + 1);
      }
    })();
  }, [pending]);

  return pending;
}
