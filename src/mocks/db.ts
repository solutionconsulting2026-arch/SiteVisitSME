import type { SiteVisitDraft, SiteVisitSubmission } from '../types/sv';

export interface MockSvDatabase {
  sessions: Record<string, { token: string; appRef: string; rmId: string; otpRequestId: string }>;
  drafts: Record<string, SiteVisitDraft>;
  uploadedPhotos: Record<string, { photoId: string; url: string }>;
  reports: Record<string, { reportId: string; sizeBytes: number }>;
  submissions: Record<string, SiteVisitSubmission>;
  forceOffline: boolean;
}

const db: MockSvDatabase = {
  sessions: {},
  drafts: {},
  uploadedPhotos: {},
  reports: {},
  submissions: {},
  forceOffline: false,
};

export function getSvDb(): MockSvDatabase {
  return db;
}
