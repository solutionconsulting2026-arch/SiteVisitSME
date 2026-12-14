import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { captureCurrentGeo } from '../../lib/geo';
import type { GeoStamp, PhotoAiCheck } from '../../types/sv';
import { VERDICT_LABEL } from '../ai/AiBits';

interface Shot {
  url: string;
  ai?: PhotoAiCheck;
  busy: boolean;
}

interface CameraCaptureProps {
  title: string;
  /** Saves the capture and returns its AI check (shown live in the viewfinder). */
  onCapture: (file: File, geo?: GeoStamp) => Promise<PhotoAiCheck | undefined>;
  onClose: () => void;
}

const VERDICT_STYLE: Record<PhotoAiCheck['verdict'], string> = {
  PASS: 'bg-success text-white',
  REVIEW: 'bg-warning text-white',
  RETAKE: 'bg-danger text-white',
};

/**
 * Full-screen in-app camera: rear camera, tap to shoot, each shot is checked by AI
 * straight away so the RM can retake on the spot. Falls back to the phone's camera
 * app when the browser cannot open the camera.
 */
export function CameraCapture({ title, onCapture, onClose }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const geoRef = useRef<GeoStamp | undefined>(undefined);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);

  useEffect(() => {
    captureCurrentGeo().then((g) => (geoRef.current = g.denied ? undefined : g));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setError(null);
        setReady(true);
      } catch {
        if (!cancelled) setError('Camera is not available in this browser or permission was denied.');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFile = async (file: File) => {
    const url = URL.createObjectURL(file);
    setShots((s) => [...s, { url, busy: true }]);
    const geo = geoRef.current ? { ...geoRef.current, at: new Date().toISOString() } : undefined;
    const ai = await onCapture(file, geo).catch(() => undefined);
    setShots((s) => s.map((x) => (x.url === url ? { ...x, ai, busy: false } : x)));
    captureCurrentGeo().then((g) => {
      if (!g.denied) geoRef.current = g;
    });
  };

  const shoot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 120);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        handleFile(new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
      },
      'image/jpeg',
      0.9
    );
  };

  const last = shots[shots.length - 1];

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-label={`Camera: ${title}`}>
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="h-11 w-11 inline-flex items-center justify-center rounded-full bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 text-center">
          <p className="text-12 uppercase tracking-wide text-white/60">Capturing</p>
          <p className="text-14 font-semibold truncate">{title}</p>
        </div>
        <button
          type="button"
          onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
          aria-label="Switch camera"
          className="h-11 w-11 inline-flex items-center justify-center rounded-full bg-white/10"
        >
          <RefreshCw className="h-5 w-5" />
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        {!error && (
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
        )}
        {!error && !ready && (
          <div className="absolute inset-0 flex items-center justify-center text-14 text-white/70">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Opening camera…
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <Camera className="h-10 w-10 text-white/60" />
            <p className="text-14 text-white/80 max-w-xs">{error}</p>
            <label className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-6 text-14 font-semibold text-black cursor-pointer">
              <Camera className="h-4 w-4" /> Open phone camera
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
        {flash && <div className="absolute inset-0 bg-white/80" />}

        {last && (
          <div className="absolute inset-x-3 bottom-3 flex justify-center" aria-live="polite">
            <div className="flex max-w-md items-start gap-2 rounded-2xl bg-black/75 px-3.5 py-2.5 text-12 backdrop-blur">
              {last.busy || !last.ai ? (
                <>
                  <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-white/80" />
                  <span>AI is checking the photo…</span>
                </>
              ) : (
                <>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${VERDICT_STYLE[last.ai.verdict]}`}>
                    {VERDICT_LABEL[last.ai.verdict]} · {last.ai.score}
                  </span>
                  <span className="leading-snug">{last.ai.summary}</span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-6 pt-4 pb-[max(20px,env(safe-area-inset-bottom))]">
        <div className="relative h-14 w-14">
          {last && (
            <>
              <img src={last.url} alt="Last capture" className="h-14 w-14 rounded-xl object-cover border-2 border-white/70" />
              <span className="absolute -top-2 -right-2 min-w-[22px] h-[22px] rounded-full bg-primary px-1 text-[11px] font-bold leading-[22px] text-center">
                {shots.length}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={shoot}
          disabled={!ready || !!error}
          aria-label="Take photo"
          data-testid="shutter"
          className="h-[76px] w-[76px] rounded-full border-4 border-white p-1 disabled:opacity-40"
        >
          <span className="block h-full w-full rounded-full bg-white active:scale-90 transition-transform" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-14 min-w-[56px] inline-flex items-center justify-center gap-1 rounded-full bg-white/15 px-4 text-14 font-semibold"
        >
          <Check className="h-4 w-4" /> Done
        </button>
      </div>
    </div>
  );
}
