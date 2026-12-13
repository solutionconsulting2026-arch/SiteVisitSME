import type {
  SiteVisitContext,
  SiteVisitDraft,
  SiteVisitSubmission,
} from '../types/sv';

const DEFAULT_API_BASE =
  import.meta.env.BASE_URL && import.meta.env.BASE_URL !== '/'
    ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}/api`
    : '/api';
const API_BASE = import.meta.env.VITE_API_BASE || DEFAULT_API_BASE;

export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      data.code || 'UNKNOWN_ERROR',
      data.message || 'Request failed. Please try again.',
      res.status
    );
  }
  return data as T;
}

export const svApi = {
  createSession(token: string) {
    return requestJson<{
      sessionId: string;
      otpRequestId: string;
      rm: { id: string; name: string; mobileMasked: string };
    }>('/sv/session', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  verifySession(sessionId: string, staffId: string, otp: string) {
    return requestJson<{ authToken: string; context: SiteVisitContext }>('/sv/session/verify', {
      method: 'POST',
      body: JSON.stringify({ sessionId, staffId, otp }),
    });
  },

  getContext(appRef: string) {
    return requestJson<SiteVisitContext>(`/sv/context/${encodeURIComponent(appRef)}`);
  },

  saveDraft(visitId: string, draft: SiteVisitDraft) {
    return requestJson<{ savedAt: string }>(`/sv/visits/${encodeURIComponent(visitId)}/draft`, {
      method: 'PUT',
      body: JSON.stringify(draft),
    });
  },

  uploadPhoto(visitId: string, file: Blob, meta: Record<string, unknown>) {
    const fd = new FormData();
    fd.append('file', file, `${String(meta.id || 'photo')}.jpg`);
    fd.append('meta', JSON.stringify(meta));
    return requestJson<{ photoId: string; url: string }>(
      `/sv/visits/${encodeURIComponent(visitId)}/photos`,
      {
        method: 'POST',
        body: fd,
      }
    );
  },

  uploadReport(visitId: string, pdfBlob: Blob) {
    const fd = new FormData();
    fd.append('pdf', pdfBlob, `site-visit-report-${visitId}.pdf`);
    return requestJson<{ reportId: string }>(
      `/sv/visits/${encodeURIComponent(visitId)}/report`,
      {
        method: 'POST',
        body: fd,
      }
    );
  },

  submitVisit(visitId: string, submission: SiteVisitSubmission) {
    return requestJson<{
      reportId: string;
      appStage: string;
      siteVisitStatus: string;
      crestSync: string;
    }>(`/sv/visits/${encodeURIComponent(visitId)}/submit`, {
      method: 'POST',
      body: JSON.stringify(submission),
    });
  },

  reverseGeocode(lat: number, lng: number) {
    return requestJson<{ address: string }>(`/geo/reverse?lat=${lat}&lng=${lng}`);
  },

  forwardGeocode(address: string) {
    return requestJson<{ lat: number; lng: number }>(
      `/geo/forward?address=${encodeURIComponent(address)}`
    );
  },
};
