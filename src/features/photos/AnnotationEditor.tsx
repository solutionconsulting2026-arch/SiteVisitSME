import { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Image as KonvaImage, Arrow, Line, Rect, Text, Circle, Group } from 'react-konva';
import type Konva from 'konva';
import {
  ArrowUpRight,
  EyeOff,
  MapPin,
  Pencil,
  Redo2,
  Square,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { blobToDataUrl, loadImage } from '../../lib/image';
import { deletePhotoBlob, loadPhotoBlob, savePhotoBlob } from '../../store/blobStore';
import type { PhotoPin, SiteVisitPhoto } from '../../types/sv';
import { Button } from '../../components/Button';
import { useVisitStore } from '../../store/visitStore';
import { AiChecksList, AiVerdictBadge } from '../ai/AiBits';
import { inputBaseClass } from '../../components/Field';

type ToolType = 'PIN' | 'ARROW' | 'PEN' | 'RECT' | 'TEXT' | 'BLUR';

const COLORS = ['#E42313', '#0057A8', '#F5B700'];

type ShapeItem =
  | { id: string; type: 'PIN'; n: number; x: number; y: number; color: string }
  | { id: string; type: 'ARROW'; points: number[]; color: string }
  | { id: string; type: 'PEN'; points: number[]; color: string }
  | { id: string; type: 'RECT'; x: number; y: number; width: number; height: number; color: string }
  | { id: string; type: 'BLUR'; x: number; y: number; width: number; height: number }
  | { id: string; type: 'TEXT'; x: number; y: number; text: string; color: string };

interface AnnotationEditorProps {
  photo: SiteVisitPhoto;
  onClose: () => void;
  onSaved: (annotatedBlobKey: string, pins: PhotoPin[]) => void;
}

export function AnnotationEditor({ photo, onClose, onSaved }: AnnotationEditorProps) {
  const stageRef = useRef<Konva.Stage>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 360, height: 280 });
  const [tool, setTool] = useState<ToolType>('PIN');
  const [color, setColor] = useState(COLORS[0]);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const [shapes, setShapes] = useState<ShapeItem[]>(() =>
    photo.pins.map((p) => ({
      id: `pin-${p.n}`,
      type: 'PIN' as const,
      n: p.n,
      x: p.x,
      y: p.y,
      color: COLORS[0],
    }))
  );
  const [redoStack, setRedoStack] = useState<ShapeItem[][]>([]);
  const [pins, setPins] = useState<PhotoPin[]>(photo.pins);
  // AI remarks for this photo (live: analysis may finish while the editor is open).
  const ai = useVisitStore((s) => s.draft?.photos.find((p) => p.id === photo.id)?.ai) ?? photo.ai;
  const [pendingNote, setPendingNote] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [currentShapeId, setCurrentShapeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [textPrompt, setTextPrompt] = useState('');

  useEffect(() => {
    let active = true;
    loadPhotoBlob(photo.blobKey).then(async (blob) => {
      if (!blob || !active) return;
      const url = await blobToDataUrl(blob);
      const img = await loadImage(url);
      if (active) setBgImage(img);
    });
    return () => {
      active = false;
    };
  }, [photo.blobKey]);

  useEffect(() => {
    const updateSize = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setStageSize({
        width: Math.max(280, Math.floor(rect.width)),
        height: Math.max(240, Math.floor(rect.height)),
      });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const pushHistory = (nextShapes: ShapeItem[]) => {
    setRedoStack([]);
    setShapes(nextShapes);
  };

  const handleUndo = () => {
    if (shapes.length === 0) return;
    const removed = shapes[shapes.length - 1];
    setRedoStack((r) => [shapes, ...r]);
    const next = shapes.slice(0, -1);
    setShapes(next);
    if (removed.type === 'PIN') {
      setPins((prev) => prev.filter((p) => p.n !== removed.n));
    }
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setRedoStack(rest);
    setShapes(next);
    const restoredPins = next
      .filter((s): s is Extract<ShapeItem, { type: 'PIN' }> => s.type === 'PIN')
      .map((s) => {
        const existing = pins.find((p) => p.n === s.n);
        return existing || { n: s.n, x: s.x, y: s.y, note: '' };
      });
    setPins(restoredPins);
  };

  const getRelativePointer = () => {
    const stage = stageRef.current;
    if (!stage) return { x: 0, y: 0 };
    const pointer = stage.getPointerPosition();
    if (!pointer) return { x: 0, y: 0 };
    return {
      x: (pointer.x - pos.x) / scale,
      y: (pointer.y - pos.y) / scale,
    };
  };

  const handlePointerDown = () => {
    const pt = getRelativePointer();
    const id = `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    if (tool === 'PIN') {
      const nextNum =
        pins.reduce((max, p) => Math.max(max, p.n), 0) + 1;
      const newPin: PhotoPin = { n: nextNum, x: pt.x, y: pt.y, note: pendingNote || '' };
      setPendingNote(null);
      setPins((prev) => [...prev, newPin]);
      pushHistory([
        ...shapes,
        { id, type: 'PIN', n: nextNum, x: pt.x, y: pt.y, color },
      ]);
      return;
    }

    if (tool === 'TEXT') {
      const label = textPrompt.trim() || 'Note';
      pushHistory([
        ...shapes,
        { id, type: 'TEXT', x: pt.x, y: pt.y, text: label, color },
      ]);
      setTextPrompt('');
      return;
    }

    setDrawing(true);
    setCurrentShapeId(id);
    if (tool === 'PEN') {
      pushHistory([...shapes, { id, type: 'PEN', points: [pt.x, pt.y], color }]);
    } else if (tool === 'ARROW') {
      pushHistory([
        ...shapes,
        { id, type: 'ARROW', points: [pt.x, pt.y, pt.x + 1, pt.y + 1], color },
      ]);
    } else if (tool === 'RECT') {
      pushHistory([
        ...shapes,
        { id, type: 'RECT', x: pt.x, y: pt.y, width: 1, height: 1, color },
      ]);
    } else if (tool === 'BLUR') {
      pushHistory([
        ...shapes,
        { id, type: 'BLUR', x: pt.x, y: pt.y, width: 1, height: 1 },
      ]);
    }
  };

  const handlePointerMove = () => {
    if (!drawing || !currentShapeId) return;
    const pt = getRelativePointer();
    setShapes((prev) =>
      prev.map((sh) => {
        if (sh.id !== currentShapeId) return sh;
        if (sh.type === 'PEN') {
          return { ...sh, points: [...sh.points, pt.x, pt.y] };
        }
        if (sh.type === 'ARROW') {
          return { ...sh, points: [sh.points[0], sh.points[1], pt.x, pt.y] };
        }
        if (sh.type === 'RECT' || sh.type === 'BLUR') {
          return { ...sh, width: pt.x - sh.x, height: pt.y - sh.y };
        }
        return sh;
      })
    );
  };

  const handlePointerUp = () => {
    setDrawing(false);
    setCurrentShapeId(null);
  };

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const factor = e.evt.deltaY < 0 ? 1.1 : 0.9;
    setScale((s) => Math.min(3, Math.max(0.6, Number((s * factor).toFixed(2)))));
  };

  const handleSave = async () => {
    if (!stageRef.current) return;
    setSaving(true);
    try {
      // Reset zoom before export so full frame is captured
      const prevScale = scale;
      const prevPos = pos;
      setScale(1);
      setPos({ x: 0, y: 0 });
      await new Promise((r) => setTimeout(r, 30));

      const dataUrl = stageRef.current.toDataURL({
        mimeType: 'image/jpeg',
        quality: 0.85,
        pixelRatio: 2,
      });

      setScale(prevScale);
      setPos(prevPos);

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const annotatedKey = `ann-${photo.id}-${Date.now()}`;
      if (photo.annotatedBlobKey) {
        await deletePhotoBlob(photo.annotatedBlobKey).catch(() => {});
      }
      await savePhotoBlob(annotatedKey, blob);
      onSaved(annotatedKey, pins);
    } finally {
      setSaving(false);
    }
  };

  const imageFit = (() => {
    if (!bgImage) return { x: 0, y: 0, w: stageSize.width, h: stageSize.height };
    const ratio = Math.min(
      stageSize.width / (bgImage.width || stageSize.width),
      stageSize.height / (bgImage.height || stageSize.height)
    );
    const w = (bgImage.width || stageSize.width) * ratio;
    const h = (bgImage.height || stageSize.height) * ratio;
    return {
      x: (stageSize.width - w) / 2,
      y: (stageSize.height - h) / 2,
      w,
      h,
    };
  })();

  const tools: { id: ToolType; label: string; icon: typeof MapPin }[] = [
    { id: 'PIN', label: 'Pin', icon: MapPin },
    { id: 'ARROW', label: 'Arrow', icon: ArrowUpRight },
    { id: 'PEN', label: 'Pen', icon: Pencil },
    { id: 'RECT', label: 'Box', icon: Square },
    { id: 'TEXT', label: 'Text', icon: Type },
    { id: 'BLUR', label: 'Blur', icon: EyeOff },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Photo annotation editor"
    >
      <div className="flex h-[100dvh] sm:h-[90dvh] w-full sm:max-w-5xl flex-col bg-surface sm:rounded-card overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 bg-headerbar px-4 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/10"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-14 font-semibold">Annotate photo</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={shapes.length === 0}
              aria-label="Undo"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/10 disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              aria-label="Redo"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/10 disabled:opacity-40"
            >
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
              aria-label="Zoom out"
              className="min-h-[44px] min-w-[44px] hidden sm:inline-flex items-center justify-center rounded-lg hover:bg-white/10"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(3, Number((s + 0.2).toFixed(2))))}
              aria-label="Zoom in"
              className="min-h-[44px] min-w-[44px] hidden sm:inline-flex items-center justify-center rounded-lg hover:bg-white/10"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Save copy
            </Button>
          </div>
        </div>

        {/* Canvas + Pin notes layout */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div
            ref={containerRef}
            className="relative flex-1 min-h-[260px] bg-[#14151A] overflow-hidden touch-none"
          >
            <Stage
              ref={stageRef}
              width={stageSize.width}
              height={stageSize.height}
              scaleX={scale}
              scaleY={scale}
              x={pos.x}
              y={pos.y}
              onWheel={handleWheel}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
            >
              <Layer>
                {bgImage && (
                  <KonvaImage
                    image={bgImage}
                    x={imageFit.x}
                    y={imageFit.y}
                    width={imageFit.w}
                    height={imageFit.h}
                  />
                )}

                {shapes.map((sh) => {
                  if (sh.type === 'ARROW') {
                    return (
                      <Arrow
                        key={sh.id}
                        points={sh.points}
                        stroke={sh.color}
                        fill={sh.color}
                        strokeWidth={4}
                        pointerLength={10}
                        pointerWidth={10}
                      />
                    );
                  }
                  if (sh.type === 'PEN') {
                    return (
                      <Line
                        key={sh.id}
                        points={sh.points}
                        stroke={sh.color}
                        strokeWidth={3.5}
                        tension={0.4}
                        lineCap="round"
                      />
                    );
                  }
                  if (sh.type === 'RECT') {
                    return (
                      <Rect
                        key={sh.id}
                        x={sh.x}
                        y={sh.y}
                        width={sh.width}
                        height={sh.height}
                        stroke={sh.color}
                        strokeWidth={3}
                      />
                    );
                  }
                  if (sh.type === 'BLUR') {
                    return (
                      <Rect
                        key={sh.id}
                        x={sh.x}
                        y={sh.y}
                        width={sh.width}
                        height={sh.height}
                        fill="rgba(28, 29, 36, 0.9)"
                        cornerRadius={4}
                      />
                    );
                  }
                  if (sh.type === 'TEXT') {
                    return (
                      <Text
                        key={sh.id}
                        x={sh.x}
                        y={sh.y}
                        text={sh.text}
                        fontSize={16}
                        fontStyle="bold"
                        fill={sh.color}
                      />
                    );
                  }
                  if (sh.type === 'PIN') {
                    return (
                      <Group key={sh.id} x={sh.x} y={sh.y}>
                        <Circle radius={14} fill={sh.color} stroke="#FFFFFF" strokeWidth={2} />
                        <Text
                          text={String(sh.n)}
                          x={-14}
                          y={-7}
                          width={28}
                          align="center"
                          fontSize={13}
                          fontStyle="bold"
                          fill="#FFFFFF"
                        />
                      </Group>
                    );
                  }
                  return null;
                })}
              </Layer>
            </Stage>
          </div>

          {/* Pin Comments Sidebar / Bottom Section */}
          <div className="lg:w-80 border-t lg:border-t-0 lg:border-l border-line bg-surface p-4 overflow-y-auto max-h-64 lg:max-h-none space-y-3">
            {tool === 'TEXT' && (
              <input
                type="text"
                value={textPrompt}
                onChange={(e) => setTextPrompt(e.target.value)}
                placeholder="Type label text, then tap photo"
                className={inputBaseClass}
              />
            )}

            <div className="rounded-xl border border-line bg-bg/60 p-3 space-y-2" data-testid="ai-remarks">
              <div className="flex items-center justify-between gap-2">
                <p className="text-12 font-semibold uppercase tracking-wide text-muted">AI remarks</p>
                <AiVerdictBadge ai={ai} />
              </div>
              {ai ? (
                <>
                  <p className="text-12 text-ink leading-snug">{ai.summary}</p>
                  <AiChecksList ai={ai} />
                  {ai.checks.some((c) => c.status !== 'ok') && (
                    <div className="space-y-1.5 border-t border-line pt-2">
                      <p className="text-12 text-muted">Pin an issue on the photo:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {ai.checks
                          .filter((c) => c.status !== 'ok')
                          .map((c) => {
                            const note = `AI – ${c.label}: ${c.detail}`;
                            const active = pendingNote === note;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setPendingNote(active ? null : note);
                                  setTool('PIN');
                                }}
                                className={`rounded-full border px-2.5 py-1 text-12 font-medium ${
                                  active
                                    ? 'border-primary bg-primary text-white'
                                    : 'border-line bg-surface text-primary hover:border-primary'
                                }`}
                              >
                                + {c.label}
                              </button>
                            );
                          })}
                      </div>
                      {pendingNote && (
                        <p className="text-12 text-primary">Tap the photo to place this pin.</p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-12 text-muted">AI is checking this photo…</p>
              )}
            </div>

            <p className="text-12 font-semibold uppercase tracking-wide text-muted">
              Numbered Pin Notes ({pins.length})
            </p>
            {pins.length === 0 ? (
              <p className="text-12 text-muted">
                Select &quot;Pin&quot; and tap on the photo to drop a numbered marker and note.
              </p>
            ) : (
              <ul className="space-y-2">
                {pins.map((p) => (
                  <li key={p.n} className="flex items-start gap-2">
                    <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-12 font-bold text-white">
                      {p.n}
                    </span>
                    <input
                      type="text"
                      aria-label={`Comment for pin ${p.n}`}
                      value={p.note}
                      onChange={(e) =>
                        setPins((prev) =>
                          prev.map((item) =>
                            item.n === p.n ? { ...item, note: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Required note for this pin..."
                      className={inputBaseClass}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Bottom Toolbar */}
        <div className="border-t border-line bg-surface px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {tools.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`min-h-[48px] inline-flex flex-col items-center justify-center rounded-card px-3 text-[11px] font-medium ${
                    active
                      ? 'bg-primary text-white'
                      : 'text-ink hover:bg-bg'
                  }`}
                >
                  <Icon className="h-4 w-4 mb-0.5" aria-hidden="true" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pr-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Select colour ${c}`}
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`h-8 w-8 rounded-full border-2 ${
                  color === c ? 'border-ink scale-110' : 'border-white'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
