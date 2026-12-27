/**
 * CRMNEXT lead link for the site visit.
 *
 * The application sends the RM a link such as https://<host>/?leadid=8990 after CDE approval.
 * On submit, every visit photo (and the PDF report) is uploaded to that lead's documents (DMS),
 * then one saveObject Update sets StatusCode 101853 (Site Visit Completed) and writes the forced labour answers (flq_1..flq_10 -> Lea_ex11_9..18),
 * the DMS file IDs (photo_<CATEGORY>_<n>, report).
 * The server function (api/crm/[action].ts) logs in to CRMNEXT before every call.
 */
import type { SiteVisitPhoto } from '../types/sv';

const LEAD_KEY = 'sv-crm-leadid';
const SYNC_PREFIX = 'sv-crm-sync:';
const CRM_LEAD_ENDPOINT = import.meta.env.VITE_CRM_LEAD_ENDPOINT || '/api/crm/lead';
const CRM_DOC_ENDPOINT = import.meta.env.VITE_CRM_DOC_ENDPOINT || '/api/crm/document';
const MAX_IMAGE_DIM = 1600;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export interface CrmSyncState {
  leadId: string;
  /** Keys of documents already uploaded, so a retry never uploads twice. */
  uploaded: string[];
  /** DMS file IDs by field key (photo_EXTERIOR_1, report, ...), kept for a retried update. */
  fileIds?: Record<string, number | string>;
  statusUpdated: boolean;
  /** Status the CRM reports the lead reached after the update. */
  statusReached?: string;
  lastError?: string;
  updatedAt?: string;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage full or blocked: the sync still runs, it just can't resume */
  }
}

/**
 * Reads ?leadid= (any case) from the current URL and remembers it.
 * Returns true when the link names a different lead than the one stored,
 * which means a new site visit should start from a clean state.
 */
export function captureLeadIdFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  let value = '';
  for (const source of [params, hash]) {
    for (const [k, v] of source) {
      // Accept leadid, leadId, lead_id, lead and the common typo leaid.
      if (/^(lea?d?_?id|lead)$/i.test(k) && v.trim()) value = v.trim();
    }
  }
  if (!/^\d+$/.test(value)) return false;
  const previous = safeGet(LEAD_KEY);
  safeSet(LEAD_KEY, value);
  return previous !== null && previous !== value;
}

export function getLeadId(): string | undefined {
  const v = safeGet(LEAD_KEY);
  return v && /^\d+$/.test(v) ? v : undefined;
}

export function getCrmSync(leadId = getLeadId()): CrmSyncState | undefined {
  if (!leadId) return undefined;
  try {
    const raw = safeGet(SYNC_PREFIX + leadId);
    if (raw) return JSON.parse(raw) as CrmSyncState;
  } catch {
    /* corrupt entry: start over */
  }
  return { leadId, uploaded: [], statusUpdated: false };
}

function saveSync(state: CrmSyncState) {
  safeSet(SYNC_PREFIX + state.leadId, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }));
}

async function downscale(blob: Blob): Promise<Blob> {
  if (!blob.type.startsWith('image/') || blob.type === 'image/svg+xml') return blob;
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && blob.size <= MAX_UPLOAD_BYTES && blob.type === 'image/jpeg') return blob;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    return out || blob;
  } catch (err) {
    console.warn('[crm] image compression failed, sending original:', err);
    return blob;
  }
}

/** A failure the CRM will repeat on every retry (bad request, rejected record, file too large). */
export class CrmRejectedError extends Error {}

function crmFailure(status: number, message: string) {
  return status >= 400 && status < 500 ? new CrmRejectedError(message) : new Error(message);
}

async function uploadDocument(leadId: string, blob: Blob, fileName: string) {
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error(`${fileName} is ${(blob.size / 1048576).toFixed(1)} MB; the upload limit is 4 MB`);
  }
  const fd = new FormData();
  fd.append('leadId', leadId);
  fd.append('file', blob, fileName);
  const res = await fetch(CRM_DOC_ENDPOINT, { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw crmFailure(res.status, data.message || `CRM document upload HTTP ${res.status}`);
  return data as { fileId?: number | string };
}

async function updateLeadStatus(leadId: string, fields: Record<string, string | number>) {
  const res = await fetch(CRM_LEAD_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'update', leadId, fields }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw crmFailure(res.status, data.message || `CRM status update HTTP ${res.status}`);
  return data as { statusCode?: string; statusReached?: string; statusMatched?: boolean };
}

const CATEGORY_LABEL = (c: string) =>
  c
    .toLowerCase()
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');

export interface CrmUploadItem {
  key: string;
  /** Update field key that receives this file's DMS file ID, e.g. photo_EXTERIOR_1. */
  field?: string;
  fileName: string;
  load: () => Promise<Blob | undefined>;
}

export function photoUploadItems(
  photos: SiteVisitPhoto[],
  appRef: string,
  loadBlob: (photo: SiteVisitPhoto) => Promise<Blob | undefined>
): CrmUploadItem[] {
  const seen: Record<string, number> = {};
  return photos.map((ph, i) => ({
    key: `photo:${ph.id}`,
    field: `photo_${ph.category}_${(seen[ph.category] = (seen[ph.category] || 0) + 1)}`,
    fileName: `SiteVisit_${appRef}_${String(i + 1).padStart(2, '0')}_${CATEGORY_LABEL(ph.category)}.jpg`,
    load: async () => {
      const blob = await loadBlob(ph);
      return blob ? downscale(blob) : undefined;
    },
  }));
}

/** Forced labour answers as the CRM fields hold them. */
const FLQ_VALUE: Record<string, string> = { YES: 'Yes', NO: 'No', UNABLE: 'Unable to verify', NA: 'N/A' };

/** flq_1..flq_10 -> "Yes" / "No" / "Unable to verify" / "N/A" for the lead update. */
export function flqFields(answers: Record<string, { value?: string } | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, a] of Object.entries(answers || {})) if (a?.value && FLQ_VALUE[a.value]) out[id] = FLQ_VALUE[a.value];
  return out;
}

/**
 * Uploads every item not yet uploaded for this lead, then sends one update with the fields
 * and the DMS file IDs, which also advances the lead status.
 * Throws on the first failure; progress is kept, so the retry continues where it stopped.
 */
export async function syncSiteVisitToCrm(
  items: CrmUploadItem[],
  onProgress?: (done: number, total: number) => void,
  fields: Record<string, string | number> = {}
): Promise<CrmSyncState | undefined> {
  const leadId = getLeadId();
  if (!leadId) return undefined;
  const state = getCrmSync(leadId)!;
  state.fileIds = state.fileIds || {};
  const total = items.length + 1;
  let done = 0;

  try {
    for (const item of items) {
      if (!state.uploaded.includes(item.key)) {
        const blob = await item.load();
        if (blob) {
          const { fileId } = await uploadDocument(leadId, blob, item.fileName);
          if (item.field && fileId !== undefined && fileId !== null && fileId !== '') state.fileIds[item.field] = fileId;
          console.log('[crm] uploaded', item.fileName, 'to lead', leadId);
        }
        state.uploaded.push(item.key);
        saveSync(state);
      }
      onProgress?.(++done, total);
    }
    if (!state.statusUpdated) {
      const res = await updateLeadStatus(leadId, { ...fields, ...state.fileIds });
      state.statusUpdated = true;
      state.statusReached = res.statusReached || res.statusCode || 'Site Visit Completed';
      console.log('[crm] lead', leadId, 'status now', state.statusReached);
    }
    state.lastError = undefined;
    saveSync(state);
    onProgress?.(total, total);
    return state;
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : String(err);
    saveSync(state);
    const msg = `CRM lead ${leadId}: ${state.lastError}`;
    throw err instanceof CrmRejectedError ? new CrmRejectedError(msg) : new Error(msg);
  }
}
