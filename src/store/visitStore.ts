import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import { decryptPayload, encryptPayload } from '../lib/crypto';
import type {
  CovenantResponse,
  FlqAnswer,
  FlqItemId,
  GeoStamp,
  QueryResponse,
  SiteVisitContext,
  SiteVisitDraft,
  SiteVisitLocation,
  SiteVisitPhoto,
  PropertyValuation,
} from '../types/sv';
import { emptyValuation } from '../lib/valuation';
import { clearAllPhotoBlobs } from './blobStore';

const CRYPTO_KEY_HINT = 'sv-session-aes-gcm-v1';

const idbEncryptedStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const raw = await get<string>(name);
    if (!raw) return null;
    return decryptPayload(raw, CRYPTO_KEY_HINT);
  },
  setItem: async (name: string, value: string): Promise<void> => {
    const encrypted = await encryptPayload(value, CRYPTO_KEY_HINT);
    await set(name, encrypted);
  },
  removeItem: async (name: string): Promise<void> => {
    await del(name);
  },
};

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
}

function emptyFlqAnswers(): Record<FlqItemId, FlqAnswer> {
  return {
    flq_1: {},
    flq_2: {},
    flq_3: {},
    flq_4: {},
    flq_5: {},
    flq_6: {},
    flq_7: {},
    flq_8: {},
    flq_9: {},
    flq_10: {},
  };
}

export function createDraftFromContext(ctx: SiteVisitContext): SiteVisitDraft {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  return {
    visitId: ctx.visitId,
    appRef: ctx.appRef,
    rmId: ctx.rm.id,
    details: {
      date: today,
      time: `${hh}:${mm}`,
      type: 'SCHEDULED',
      attendees: [{ id: ctx.rm.id, name: ctx.rm.name, role: 'Relationship Manager' }],
      customerReps: [],
      natureOfBusiness: '',
      operatingAsDeclared: 'YES',
      explanation: '',
      activities: [],
      hours: 9,
      daysPerWeek: 6,
      employeesObserved: ctx.declared.employees,
    },
    locations: [],
    photos: [],
    flq: {
      totalWorkers: ctx.declared.employees,
      foreignWorkers: 0,
      countries: [],
      recruitmentThroughAgent: false,
      agent: '',
      answers: emptyFlqAnswers(),
      escalation: '',
      notifyCompliance: false,
    },
    queries: ctx.perfios.queries.map(
      (q): QueryResponse => ({
        id: q.id,
        explanation: '',
        assessment: '',
        evidenceIds: [],
      })
    ),
    covenants: (ctx.covenants || []).map(
      (c): CovenantResponse => ({
        id: c.id,
        status: '',
        remarks: '',
      })
    ),
    observations: '',
    recommendation: {
      decision: 'PROCEED',
      conditions: [],
      risk: 'LOW',
      riskOverrideReason: '',
      summary: '',
    },
    signatures: {},
  };
}

interface VisitStoreState {
  _hasHydrated: boolean;
  setHasHydrated: (val: boolean) => void;
  authToken?: string;
  context: SiteVisitContext | null;
  draft: SiteVisitDraft | null;
  highContrast: boolean;
  forceOffline: boolean;
  lastSavedAt?: string;
  submissionSuccess?: {
    reportId: string;
    submittedAt: string;
    appRef: string;
    companyName: string;
  };
  toasts: ToastItem[];
  setSession: (authToken: string, context: SiteVisitContext) => void;
  startVisit: (geo: GeoStamp) => void;
  updateDetails: (partial: Partial<SiteVisitDraft['details']>) => void;
  upsertLocation: (loc: SiteVisitLocation) => void;
  removeLocation: (id: string) => void;
  addPhoto: (photo: SiteVisitPhoto) => void;
  updatePhoto: (id: string, partial: Partial<SiteVisitPhoto>) => void;
  removePhoto: (id: string) => void;
  setPhotoComment: (key: string, comment: string) => void;
  updateFlq: (partial: Partial<SiteVisitDraft['flq']>) => void;
  setFlqAnswer: (id: FlqItemId, answer: FlqAnswer) => void;
  upsertQueryResponse: (resp: QueryResponse) => void;
  upsertCovenantResponse: (resp: CovenantResponse) => void;
  setValuation: (patch: Partial<PropertyValuation>) => void;
  setObservations: (observations: string) => void;
  setAiReview: (review: SiteVisitDraft['aiReview']) => void;
  updateRecommendation: (partial: Partial<SiteVisitDraft['recommendation']>) => void;
  setSignatures: (partial: Partial<SiteVisitDraft['signatures']>) => void;
  setCheckOut: (geo: GeoStamp) => void;
  setSubmission: (sub: SiteVisitDraft['submission']) => void;
  setLastSavedAt: (iso: string) => void;
  toggleHighContrast: () => void;
  setForceOffline: (offline: boolean) => void;
  replaceDraft: (draft: SiteVisitDraft) => void;
  markSubmissionComplete: (reportId: string) => Promise<void>;
  clearAllLocalData: () => Promise<void>;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

export const useVisitStore = create<VisitStoreState>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      setHasHydrated: (val) => set({ _hasHydrated: val }),
      context: null,
      draft: null,
      highContrast: false,
      forceOffline: false,
      toasts: [],

      setSession: (authToken, context) => {
        const existing = get().draft;
        const reuseExisting =
          existing &&
          existing.visitId === context.visitId &&
          existing.appRef === context.appRef;
        set({
          authToken,
          context,
          draft: reuseExisting ? existing : createDraftFromContext(context),
          submissionSuccess: undefined,
        });
      },

      startVisit: (geo) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              startedAt: state.draft.startedAt || geo.at,
              checkIn: state.draft.checkIn || geo,
            },
          };
        }),

      updateDetails: (partial) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              details: { ...state.draft.details, ...partial },
            },
          };
        }),

      upsertLocation: (loc) =>
        set((state) => {
          if (!state.draft) return state;
          const exists = state.draft.locations.some((l) => l.id === loc.id);
          const locations = exists
            ? state.draft.locations.map((l) => (l.id === loc.id ? loc : l))
            : [...state.draft.locations, loc];
          return { draft: { ...state.draft, locations } };
        }),

      removeLocation: (id) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              locations: state.draft.locations.filter((l) => l.id !== id),
              photos: state.draft.photos.filter((p) => p.locationId !== id),
            },
          };
        }),

      addPhoto: (photo) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              photos: [...state.draft.photos, photo],
            },
          };
        }),

      updatePhoto: (id, partial) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              photos: state.draft.photos.map((p) =>
                p.id === id ? { ...p, ...partial } : p
              ),
            },
          };
        }),

      removePhoto: (id) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              photos: state.draft.photos.filter((p) => p.id !== id),
            },
          };
        }),

      setPhotoComment: (key, comment) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              photoComments: { ...(state.draft.photoComments || {}), [key]: comment },
            },
          };
        }),

      setAiReview: (review) =>
        set((state) => (state.draft ? { draft: { ...state.draft, aiReview: review } } : state)),

      updateFlq: (partial) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              flq: { ...state.draft.flq, ...partial },
            },
          };
        }),

      setFlqAnswer: (id, answer) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              flq: {
                ...state.draft.flq,
                answers: {
                  ...state.draft.flq.answers,
                  [id]: answer,
                },
              },
            },
          };
        }),

      upsertQueryResponse: (resp) =>
        set((state) => {
          if (!state.draft) return state;
          const exists = state.draft.queries.some((q) => q.id === resp.id);
          const queries = exists
            ? state.draft.queries.map((q) => (q.id === resp.id ? resp : q))
            : [...state.draft.queries, resp];
          return { draft: { ...state.draft, queries } };
        }),

      setValuation: (patch) =>
        set((state) => {
          if (!state.draft) return state;
          return { draft: { ...state.draft, valuation: { ...emptyValuation(), ...state.draft.valuation, ...patch } } };
        }),

      upsertCovenantResponse: (resp) =>
        set((state) => {
          if (!state.draft) return state;
          const exists = state.draft.covenants.some((c) => c.id === resp.id);
          const covenants = exists
            ? state.draft.covenants.map((c) => (c.id === resp.id ? resp : c))
            : [...state.draft.covenants, resp];
          return { draft: { ...state.draft, covenants } };
        }),

      setObservations: (observations) =>
        set((state) => {
          if (!state.draft) return state;
          return { draft: { ...state.draft, observations } };
        }),

      updateRecommendation: (partial) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              recommendation: { ...state.draft.recommendation, ...partial },
            },
          };
        }),

      setSignatures: (partial) =>
        set((state) => {
          if (!state.draft) return state;
          return {
            draft: {
              ...state.draft,
              signatures: { ...state.draft.signatures, ...partial },
            },
          };
        }),

      setCheckOut: (geo) =>
        set((state) => {
          if (!state.draft) return state;
          return { draft: { ...state.draft, checkOut: geo } };
        }),

      setSubmission: (submission) =>
        set((state) => {
          if (!state.draft) return state;
          return { draft: { ...state.draft, submission } };
        }),

      setLastSavedAt: (lastSavedAt) => set({ lastSavedAt }),

      toggleHighContrast: () =>
        set((state) => {
          const next = !state.highContrast;
          if (typeof document !== 'undefined') {
            document.documentElement.dataset.contrast = next ? 'high' : 'normal';
          }
          return { highContrast: next };
        }),

      setForceOffline: (forceOffline) => set({ forceOffline }),

      replaceDraft: (draft) => set({ draft }),

      markSubmissionComplete: async (reportId) => {
        const ctx = get().context;
        await clearAllPhotoBlobs();
        set({
          submissionSuccess: {
            reportId,
            submittedAt: new Date().toISOString(),
            appRef: ctx?.appRef || '',
            companyName: ctx?.companyName || '',
          },
          draft: null,
          lastSavedAt: undefined,
        });
      },

      clearAllLocalData: async () => {
        await clearAllPhotoBlobs();
        set({
          authToken: undefined,
          context: null,
          draft: null,
          lastSavedAt: undefined,
          submissionSuccess: undefined,
        });
      },

      addToast: (toast) =>
        set((state) => ({
          toasts: [
            ...state.toasts,
            {
              ...toast,
              id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            },
          ],
        })),

      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),
    }),
    {
      name: 'sme-site-visit-v1',
      storage: createJSONStorage(() => idbEncryptedStorage),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        authToken: state.authToken,
        context: state.context,
        draft: state.draft,
        highContrast: state.highContrast,
        lastSavedAt: state.lastSavedAt,
        submissionSuccess: state.submissionSuccess,
      }),
    }
  )
);
