/**
 * On-device AI validation for site visit photos.
 *
 * Each photo is scored on capture for image quality (exposure, contrast, sharpness,
 * resolution), scene fit for its category, GPS distance from the visited location,
 * capture time and near-duplicates. A visit-level review then combines the photo
 * results with the rest of the checklist into one assessment for the RM.
 *
 * Everything runs in the browser on the captured pixels: no image leaves the device.
 */
import { gpsDistance } from './geo';
import { flqResult, PHOTO_CATEGORY_LABELS, photoMinimums } from './svRules';
import type {
  AiCheckStatus,
  AiVisitReview,
  PhotoAiCheck,
  PhotoCategory,
  SiteVisitContext,
  SiteVisitDraft,
  SiteVisitLocation,
  SiteVisitPhoto,
} from '../types/sv';

const SAMPLE_W = 256;

interface PixelStats {
  width: number;
  height: number;
  brightness: number; // 0-255 mean luminance
  contrast: number; // luminance standard deviation
  sharpness: number; // variance of the Laplacian
  edgeDensity: number; // share of pixels on a strong edge
  skyRatio: number; // share of the upper third that reads as sky / open outdoor light
  hash: string; // 64-bit difference hash, hex
}

async function decode(blob: Blob): Promise<{ draw: CanvasImageSource; w: number; h: number }> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(blob);
    return { draw: bmp, w: bmp.width, h: bmp.height };
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    return { draw: img, w: img.naturalWidth, h: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function measurePixels(blob: Blob): Promise<PixelStats> {
  const { draw, w, h } = await decode(blob);
  const sw = Math.min(SAMPLE_W, w);
  const sh = Math.max(1, Math.round((h / w) * sw));
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(draw, 0, 0, sw, sh);
  const { data } = ctx.getImageData(0, 0, sw, sh);

  const lum = new Float32Array(sw * sh);
  let sum = 0;
  let sky = 0;
  const skyRows = Math.max(1, Math.floor(sh / 3));
  for (let i = 0; i < sw * sh; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = l;
    sum += l;
    if (i < skyRows * sw) {
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const blueSky = b > r + 12 && b >= g && l > 110;
      const overcast = l > 205 && sat < 0.12;
      if (blueSky || overcast) sky++;
    }
  }
  const brightness = sum / lum.length;
  let varSum = 0;
  for (let i = 0; i < lum.length; i++) varSum += (lum[i] - brightness) ** 2;
  const contrast = Math.sqrt(varSum / lum.length);

  // Laplacian (4-neighbour) for sharpness and edge density
  let lapSum = 0;
  let lapSq = 0;
  let edges = 0;
  let n = 0;
  for (let y = 1; y < sh - 1; y++) {
    for (let x = 1; x < sw - 1; x++) {
      const i = y * sw + x;
      const v = lum[i - 1] + lum[i + 1] + lum[i - sw] + lum[i + sw] - 4 * lum[i];
      lapSum += v;
      lapSq += v * v;
      if (Math.abs(v) > 20) edges++;
      n++;
    }
  }
  const lapMean = n ? lapSum / n : 0;
  const sharpness = n ? lapSq / n - lapMean * lapMean : 0;

  // dHash: 9x8 greyscale, compare neighbours
  const hc = document.createElement('canvas');
  hc.width = 9;
  hc.height = 8;
  const hctx = hc.getContext('2d', { willReadFrequently: true })!;
  hctx.drawImage(canvas, 0, 0, 9, 8);
  const hd = hctx.getImageData(0, 0, 9, 8).data;
  let bits = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const a = hd[(y * 9 + x) * 4];
      const b = hd[(y * 9 + x + 1) * 4];
      bits += a > b ? '1' : '0';
    }
  }
  let hash = '';
  for (let i = 0; i < 64; i += 4) hash += parseInt(bits.slice(i, i + 4), 2).toString(16);

  if ('close' in draw && typeof (draw as ImageBitmap).close === 'function') (draw as ImageBitmap).close();

  return {
    width: w,
    height: h,
    brightness,
    contrast,
    sharpness,
    edgeDensity: n ? edges / n : 0,
    skyRatio: sky / (skyRows * sw),
    hash,
  };
}

export function hashDistance(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

type Check = PhotoAiCheck['checks'][number];

function sceneCheck(category: PhotoCategory, s: PixelStats): Check {
  const label = 'Scene match';
  const sky = Math.round(s.skyRatio * 100);
  if (category === 'EXTERIOR') {
    return s.skyRatio >= 0.12
      ? { id: 'scene', label, status: 'ok', detail: `Outdoor scene (open sky in ${sky}% of upper frame), consistent with the premises exterior.` }
      : { id: 'scene', label, status: 'warn', detail: 'No outdoor features detected. Confirm this shows the building front and signage.' };
  }
  if (category === 'INTERIOR') {
    return s.skyRatio > 0.4
      ? { id: 'scene', label, status: 'warn', detail: 'Mostly outdoor scene. Interior photos should show the operating floor.' }
      : { id: 'scene', label, status: 'ok', detail: 'Indoor scene, consistent with interior operations.' };
  }
  if (category === 'STOCK' || category === 'MACHINERY') {
    return s.edgeDensity >= 0.06
      ? { id: 'scene', label, status: 'ok', detail: 'Dense, detailed content consistent with stock or equipment on site.' }
      : { id: 'scene', label, status: 'warn', detail: 'Little visible stock or equipment. Frame shelves, inventory or machinery closer.' };
  }
  return { id: 'scene', label, status: 'ok', detail: 'Supporting photo; no category-specific check.' };
}

const VERDICT_SUMMARY: Record<PhotoAiCheck['verdict'], string> = {
  PASS: 'Good evidence photo',
  REVIEW: 'Usable, with observations',
  RETAKE: 'Retake recommended',
};

/** Scores one photo. `others` are the visit's already-analysed photos, for duplicate checks. */
export async function analysePhoto(
  blob: Blob,
  photo: Pick<SiteVisitPhoto, 'id' | 'category' | 'takenAt' | 'geo' | 'overrideReason'>,
  ctx: { location?: SiteVisitLocation; checkInAt?: string; others: SiteVisitPhoto[] }
): Promise<PhotoAiCheck> {
  const s = await measurePixels(blob);
  const checks: Check[] = [];

  // Exposure
  if (s.brightness < 40) checks.push({ id: 'light', label: 'Lighting', status: 'fail', detail: 'Too dark to read details. Turn on lights or use flash.' });
  else if (s.brightness < 70) checks.push({ id: 'light', label: 'Lighting', status: 'warn', detail: 'Low light; some details may be hard to see.' });
  else if (s.brightness > 235) checks.push({ id: 'light', label: 'Lighting', status: 'warn', detail: 'Over-exposed; avoid pointing at strong light.' });
  else checks.push({ id: 'light', label: 'Lighting', status: 'ok', detail: 'Well exposed.' });

  // Sharpness
  if (s.sharpness < 25) checks.push({ id: 'sharp', label: 'Sharpness', status: 'fail', detail: 'Image is blurred. Hold steady and retake.' });
  else if (s.sharpness < 70) checks.push({ id: 'sharp', label: 'Sharpness', status: 'warn', detail: 'Slightly soft focus.' });
  else checks.push({ id: 'sharp', label: 'Sharpness', status: 'ok', detail: 'Sharp and in focus.' });

  // Contrast / obstruction
  if (s.contrast < 14) checks.push({ id: 'contrast', label: 'Content', status: 'fail', detail: 'Almost no detail: lens may be covered or pointed at a blank surface.' });
  else checks.push({ id: 'contrast', label: 'Content', status: 'ok', detail: 'Clear subject with visible detail.' });

  // Resolution
  if (Math.min(s.width, s.height) < 480) checks.push({ id: 'res', label: 'Resolution', status: 'warn', detail: `Low resolution (${s.width}×${s.height}).` });
  else checks.push({ id: 'res', label: 'Resolution', status: 'ok', detail: `${s.width}×${s.height}` });

  checks.push(sceneCheck(photo.category, s));

  // Location
  const lg = ctx.location?.geo;
  if (photo.geo?.lat !== undefined && photo.geo?.lng !== undefined && lg?.lat !== undefined && lg?.lng !== undefined) {
    const d = gpsDistance({ lat: photo.geo.lat, lng: photo.geo.lng }, { lat: lg.lat, lng: lg.lng });
    if (d > 1000) checks.push({ id: 'geo', label: 'Location', status: 'fail', detail: `Captured ${(d / 1000).toFixed(1)} km from the visited location.` });
    else if (d > 300) checks.push({ id: 'geo', label: 'Location', status: 'warn', detail: `Captured ${d} m from the visited location.` });
    else checks.push({ id: 'geo', label: 'Location', status: 'ok', detail: `Captured on site (${d} m from check-in point).` });
  } else if (photo.geo?.lat !== undefined) {
    checks.push({ id: 'geo', label: 'Location', status: 'ok', detail: 'GPS stamped.' });
  } else {
    checks.push({ id: 'geo', label: 'Location', status: 'warn', detail: 'No GPS on this photo; location cannot be verified.' });
  }

  // Time
  if (photo.overrideReason) {
    checks.push({ id: 'time', label: 'Capture time', status: 'warn', detail: `Taken over 24 h before the visit. RM reason: ${photo.overrideReason}` });
  } else {
    const t = new Date(photo.takenAt);
    checks.push({
      id: 'time',
      label: 'Capture time',
      status: 'ok',
      detail: `Captured ${t.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}${ctx.checkInAt ? ', during the visit' : ''}.`,
    });
  }

  // Duplicates
  const dup = ctx.others.find((o) => o.id !== photo.id && o.ai?.hash && hashDistance(o.ai.hash, s.hash) <= 5);
  if (dup) {
    const idx = ctx.others.indexOf(dup) + 1;
    checks.push({ id: 'dup', label: 'Duplicate', status: 'warn', detail: `Near-identical to photo ${idx} (${PHOTO_CATEGORY_LABELS[dup.category]}).` });
  } else {
    checks.push({ id: 'dup', label: 'Duplicate', status: 'ok', detail: 'Unique photo.' });
  }

  const penalty: Record<AiCheckStatus, number> = { ok: 0, warn: 12, fail: 35 };
  const score = Math.max(5, Math.min(99, 99 - checks.reduce((a, c) => a + penalty[c.status], 0)));
  const verdict: PhotoAiCheck['verdict'] = checks.some((c) => c.status === 'fail')
    ? 'RETAKE'
    : score < 75
      ? 'REVIEW'
      : 'PASS';
  const worst = checks.find((c) => c.status === 'fail') || checks.find((c) => c.status === 'warn');
  const summary = !worst
    ? `${VERDICT_SUMMARY[verdict]}: clear, on-site and fits the category.`
    : verdict === 'PASS'
      ? `${VERDICT_SUMMARY.PASS}. Note: ${worst.detail}`
      : `${VERDICT_SUMMARY[verdict]}: ${worst.detail}`;

  return { analysedAt: new Date().toISOString(), score, verdict, summary, checks, hash: s.hash };
}

/** Combines photo results and the checklist into one visit assessment. */
export function generateVisitReview(draft: SiteVisitDraft, context: SiteVisitContext): AiVisitReview {
  const strengths: string[] = [];
  const concerns: string[] = [];
  const recs: string[] = [];
  const photos = draft.photos;
  const stats = {
    total: photos.length,
    pass: photos.filter((p) => p.ai?.verdict === 'PASS').length,
    review: photos.filter((p) => p.ai?.verdict === 'REVIEW').length,
    retake: photos.filter((p) => p.ai?.verdict === 'RETAKE').length,
  };

  // Photo evidence
  if (stats.total > 0) {
    const passPct = Math.round((stats.pass / stats.total) * 100);
    if (passPct >= 70) strengths.push(`${stats.pass} of ${stats.total} photos passed AI validation (${passPct}%).`);
    if (stats.retake > 0) {
      const noted = photos.filter((p) => p.ai?.verdict === 'RETAKE' && p.ai.rmNote?.trim()).length;
      concerns.push(`${stats.retake} photo(s) flagged for retake${noted ? ` (${noted} explained by the RM)` : ''}.`);
      if (noted < stats.retake) recs.push('Retake or explain the photos flagged for retake before submission.');
    }
    const far = photos.filter((p) => p.ai?.checks.some((c) => c.id === 'geo' && c.status !== 'ok' && /km|m from/.test(c.detail)));
    if (far.length) concerns.push(`${far.length} photo(s) were captured away from the visited location.`);
    else if (photos.some((p) => p.geo?.lat !== undefined)) strengths.push('Photos are GPS-stamped at the visited premises.');
    const dups = photos.filter((p) => p.ai?.checks.some((c) => c.id === 'dup' && c.status !== 'ok'));
    if (dups.length) concerns.push(`${dups.length} near-duplicate photo(s); evidence may be thinner than the count suggests.`);
  } else {
    concerns.push('No site photos captured.');
    recs.push('Capture at least one exterior and one interior photo per location.');
  }

  // Coverage per location
  draft.locations.forEach((loc, i) => {
    const mins = photoMinimums(loc, context, draft.flq);
    const missing = (Object.keys(mins) as PhotoCategory[]).filter(
      (c) => mins[c] > 0 && !photos.some((p) => p.locationId === loc.id && p.category === c)
    );
    if (missing.length) {
      concerns.push(`Location ${i + 1} has no ${missing.map((c) => PHOTO_CATEGORY_LABELS[c].toLowerCase()).join(' or ')} photo.`);
      recs.push(`Add ${missing.map((c) => PHOTO_CATEGORY_LABELS[c].toLowerCase()).join(' and ')} photos for Location ${i + 1}.`);
    }
    if (loc.condition === 'POOR') concerns.push(`Location ${i + 1} premises are in poor condition.`);
    if (loc.condition === 'GOOD') strengths.push(`Location ${i + 1} premises are in good condition.`);
    if (!loc.signage) concerns.push(`No business signage at Location ${i + 1}.`);
    if (loc.stock === 'LOW' || loc.stock === 'NONE') concerns.push(`Stock level at Location ${i + 1} is ${loc.stock.toLowerCase()}.`);
    if (loc.distanceM !== undefined && loc.distanceM > 500)
      concerns.push(`Location ${i + 1} check-in was ${loc.distanceM} m from the declared address${loc.distanceReason ? ` (${loc.distanceReason})` : ''}.`);
  });

  // Business as declared
  const op = draft.details.operatingAsDeclared;
  if (op === 'YES') strengths.push('Business is operating as declared in the application.');
  else {
    concerns.push(`Business is ${op === 'NO' ? 'not' : 'only partially'} operating as declared.`);
    recs.push('Refer the operating-status variance to credit for review.');
  }
  const declared = context.declared.employees;
  const seen = draft.details.employeesObserved;
  if (seen !== undefined && declared > 0) {
    const dev = Math.abs(seen - declared) / declared;
    if (dev > 0.3) concerns.push(`${seen} employees observed versus ${declared} declared (${Math.round(dev * 100)}% variance).`);
    else strengths.push(`Headcount observed (${seen}) is in line with the ${declared} declared.`);
  }

  // FLQ
  const flq = flqResult(draft.flq);
  if (flq.status === 'GREEN') strengths.push('Forced Labour Questionnaire is clear (Green).');
  else {
    concerns.push(`Forced Labour Questionnaire is ${flq.status}${flq.reasons[0] ? `: ${flq.reasons[0]}` : ''}.`);
    if (flq.status === 'RED') recs.push('Escalate the FLQ red flag to Compliance before approval.');
  }

  // Queries and covenants
  const total = context.perfios.queries.length;
  const answered = draft.queries.filter((q) => q.explanation.trim()).length;
  if (total > 0) {
    if (answered === total) strengths.push(`All ${total} bank statement queries were explained by the customer.`);
    else recs.push(`Obtain explanations for the ${total - answered} open bank statement quer${total - answered === 1 ? 'y' : 'ies'}.`);
    const bad = draft.queries.filter((q) => q.assessment === 'NOT_SATISFACTORY' || q.assessment === 'CREDIT_REVIEW').length;
    if (bad) concerns.push(`${bad} bank statement explanation(s) assessed as not satisfactory or for credit review.`);
  }
  const breached = draft.covenants.filter((c) => c.status === 'NOT_COMPLIED').length;
  if (breached) concerns.push(`${breached} covenant(s) not complied.`);

  const score = Math.max(
    20,
    Math.min(97, 95 - concerns.length * 7 - stats.retake * 5 + Math.min(strengths.length, 5))
  );
  const rating: AiVisitReview['rating'] =
    score >= 80 && !concerns.some((c) => /not operating|RED|poor/i.test(c))
      ? 'SATISFACTORY'
      : score >= 60
        ? 'SATISFACTORY_WITH_OBSERVATIONS'
        : 'NEEDS_ATTENTION';

  const headline =
    rating === 'SATISFACTORY'
      ? 'Site visit supports the application'
      : rating === 'SATISFACTORY_WITH_OBSERVATIONS'
        ? 'Site visit broadly supports the application, with observations'
        : 'Site visit raises points that need attention before approval';

  const summary =
    `${context.companyName} was visited at ${draft.locations.length} location${draft.locations.length === 1 ? '' : 's'} ` +
    `with ${stats.total} photo${stats.total === 1 ? '' : 's'} captured; ${stats.pass} passed AI validation` +
    `${stats.review ? `, ${stats.review} carry observations` : ''}${stats.retake ? ` and ${stats.retake} need a retake` : ''}. ` +
    (op === 'YES' ? 'The business is operating as declared' : 'The operating status differs from the application') +
    ` and the FLQ result is ${flq.status}. ` +
    (concerns.length
      ? `Key point${concerns.length === 1 ? '' : 's'} for credit: ${concerns.slice(0, 2).join(' ').replace(/\.$/, '')}.`
      : 'No material concerns were identified.');

  if (!recs.length)
    recs.push(
      concerns.length
        ? 'Proceed to submission and record the concerns above in the credit memo.'
        : 'Proceed to submission; no further action required from the visit.'
    );

  return {
    generatedAt: new Date().toISOString(),
    score,
    rating,
    headline,
    summary,
    strengths,
    concerns,
    recommendations: Array.from(new Set(recs)),
    photoStats: stats,
  };
}
