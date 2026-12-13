import { http, HttpResponse, delay } from 'msw';
import type { SiteVisitDraft, SiteVisitSubmission } from '../types/sv';
import { getSvDb } from './db';
import { CONTEXT_FIXTURES, STAFF_DIRECTORY, TOKEN_TO_APP_REF } from './fixtures';

const DEMO_OTP = '123456';
const API_PREFIX =
  import.meta.env.BASE_URL && import.meta.env.BASE_URL !== '/'
    ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}/api`
    : '/api';
const apiPath = (path: string) => `${API_PREFIX}${path}`;

async function realisticDelay() {
  if (typeof window !== 'undefined' && (window as any).__MSW_FAST__) {
    await delay(30);
    return;
  }
  if (import.meta.env.MODE === 'test') {
    await delay(10);
    return;
  }
  const ms = 600 + Math.floor(Math.random() * 1200);
  await delay(ms);
}

function errorJson(status: number, code: string, message: string) {
  return HttpResponse.json({ code, message }, { status });
}

export const handlers = [
  // POST /api/sv/session
  http.post(apiPath('/sv/session'), async ({ request }) => {
    await realisticDelay();
    const body = (await request.json()) as { token?: string };
    const token = (body.token || '').trim();

    if (!token) {
      return errorJson(400, 'TOKEN_MISSING', 'No site visit token was provided in the link.');
    }
    if (token === 'demo-expired') {
      return errorJson(
        410,
        'TOKEN_EXPIRED',
        'This site visit link has expired (72-hour validity exceeded).'
      );
    }
    if (token === 'demo-used') {
      return errorJson(
        409,
        'TOKEN_USED',
        'This single-use site visit link has already been used.'
      );
    }

    const appRef = TOKEN_TO_APP_REF[token];
    if (!appRef || !CONTEXT_FIXTURES[appRef]) {
      return errorJson(
        404,
        'TOKEN_INVALID',
        'This site visit link is invalid or could not be matched to an application.'
      );
    }

    const context = CONTEXT_FIXTURES[appRef];
    const sessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const otpRequestId = `otp-${Date.now()}`;

    const db = getSvDb();
    db.sessions[sessionId] = {
      token,
      appRef,
      rmId: context.rm.id,
      otpRequestId,
    };

    return HttpResponse.json({
      sessionId,
      otpRequestId,
      rm: {
        id: context.rm.id,
        name: context.rm.name,
        mobileMasked: '+60 12-••• 4410',
      },
    });
  }),

  // POST /api/sv/session/verify
  http.post(apiPath('/sv/session/verify'), async ({ request }) => {
    await realisticDelay();
    const body = (await request.json()) as {
      sessionId: string;
      staffId: string;
      otp: string;
    };

    const db = getSvDb();
    const sess = db.sessions[body.sessionId];
    if (!sess) {
      return errorJson(401, 'SESSION_EXPIRED', 'Session expired. Reopen the CRM link.');
    }

    const staffNorm = body.staffId.trim().toUpperCase();
    const validStaff = STAFF_DIRECTORY.some((s) => s.id.toUpperCase() === staffNorm);
    if (!validStaff && staffNorm !== sess.rmId.toUpperCase()) {
      return errorJson(
        403,
        'STAFF_MISMATCH',
        `Staff ID "${body.staffId}" is not authorised for this visit (expected ${sess.rmId}).`
      );
    }

    if (body.otp !== DEMO_OTP) {
      return errorJson(400, 'OTP_INVALID', 'Verification code does not match.');
    }

    const context = CONTEXT_FIXTURES[sess.appRef];
    return HttpResponse.json({
      authToken: `sv-auth-${Date.now()}`,
      context,
    });
  }),

  // GET /api/sv/context/:appRef
  http.get(apiPath('/sv/context/:appRef'), async ({ params }) => {
    await delay(150);
    const appRef = String(params.appRef).toUpperCase();
    const ctx = CONTEXT_FIXTURES[appRef];
    if (!ctx) {
      return errorJson(404, 'CONTEXT_NOT_FOUND', `No site visit context for ${appRef}.`);
    }
    return HttpResponse.json(ctx);
  }),

  // PUT /api/sv/visits/:visitId/draft
  http.put(apiPath('/sv/visits/:visitId/draft'), async ({ params, request }) => {
    const db = getSvDb();
    if (db.forceOffline) {
      return HttpResponse.error();
    }
    await delay(120);
    const visitId = String(params.visitId);
    const draft = (await request.json()) as SiteVisitDraft;
    db.drafts[visitId] = draft;
    return HttpResponse.json({ savedAt: new Date().toISOString() });
  }),

  // POST /api/sv/visits/:visitId/photos
  http.post(apiPath('/sv/visits/:visitId/photos'), async ({ request }) => {
    const db = getSvDb();
    if (db.forceOffline) {
      return HttpResponse.error();
    }
    await delay(220);
    const fd = await request.formData();
    const metaRaw = fd.get('meta');
    let id = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (typeof metaRaw === 'string') {
      try {
        const meta = JSON.parse(metaRaw);
        if (meta.id) id = meta.id;
      } catch {
        // ignore
      }
    }
    const url = `/mock-uploads/${id}.jpg`;
    db.uploadedPhotos[id] = { photoId: id, url };
    return HttpResponse.json({ photoId: id, url });
  }),

  // POST /api/sv/visits/:visitId/report
  http.post(apiPath('/sv/visits/:visitId/report'), async ({ request }) => {
    const db = getSvDb();
    if (db.forceOffline) {
      return HttpResponse.error();
    }
    await delay(300);
    const fd = await request.formData();
    const pdf = fd.get('pdf') as File | null;
    const reportId = `SVR-2026-${String(Math.floor(10000 + Math.random() * 89999))}`;
    db.reports[reportId] = { reportId, sizeBytes: pdf?.size || 250000 };
    return HttpResponse.json({ reportId });
  }),

  // POST /api/sv/visits/:visitId/submit
  http.post(apiPath('/sv/visits/:visitId/submit'), async ({ params, request }) => {
    const db = getSvDb();
    if (db.forceOffline) {
      return HttpResponse.error();
    }
    await realisticDelay();
    const visitId = String(params.visitId);
    const payload = (await request.json()) as SiteVisitSubmission;
    db.submissions[visitId] = payload;
    return HttpResponse.json({
      reportId: payload.reportId,
      appStage: 'PENDING_SITE_VISIT',
      siteVisitStatus: 'SUBMITTED',
      crestSync: 'QUEUED',
    });
  }),

  // GET /api/geo/reverse
  http.get(apiPath('/geo/reverse'), async ({ request }) => {
    await delay(150);
    const url = new URL(request.url);
    const lat = Number(url.searchParams.get('lat') || '3.1512');
    const lng = Number(url.searchParams.get('lng') || '101.5881');
    return HttpResponse.json({
      address: `Lot 8, Jalan Teknologi 2/1, Kota Damansara, 47810 Petaling Jaya, Selangor (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    });
  }),

  // GET /api/geo/forward
  http.get(apiPath('/geo/forward'), async ({ request }) => {
    await delay(150);
    const url = new URL(request.url);
    const address = (url.searchParams.get('address') || '').toLowerCase();
    if (address.includes('teknologi 3/5') || address.includes('vortex')) {
      return HttpResponse.json({ lat: 3.1564, lng: 101.5792 });
    }
    return HttpResponse.json({ lat: 3.1512, lng: 101.5881 });
  }),
];
