export type GeoStamp = {
  at: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  denied?: boolean;
};

export interface Staff {
  id: string;
  name: string;
  role: string;
}

export interface CustomerRep {
  id: string;
  name: string;
  designation: string;
  nricLast4: string;
  contact: string;
}

export type PhotoCategory =
  | 'EXTERIOR'
  | 'INTERIOR'
  | 'STOCK'
  | 'MACHINERY'
  | 'WORKERS'
  | 'OTHER';

export interface PhotoPin {
  n: number;
  x: number;
  y: number;
  note: string;
}

export interface SiteVisitPhoto {
  id: string;
  locationId: string;
  category: PhotoCategory;
  blobKey: string;
  annotatedBlobKey?: string;
  takenAt: string;
  geo?: GeoStamp;
  pins: PhotoPin[];
  overrideReason?: string;
  watermarkText?: string;
  /** On-device AI validation of the capture (quality, scene, location, duplicates). */
  ai?: PhotoAiCheck;
}

export type AiCheckStatus = 'ok' | 'warn' | 'fail';

export interface PhotoAiCheck {
  analysedAt: string;
  score: number;
  verdict: 'PASS' | 'REVIEW' | 'RETAKE';
  summary: string;
  checks: { id: string; label: string; status: AiCheckStatus; detail: string }[];
  /** dHash of the image, used to spot near-duplicates. */
  hash: string;
  /** RM's response to a flagged photo on the AI review screen. */
  rmNote?: string;
}

export interface AiVisitReview {
  generatedAt: string;
  score: number;
  rating: 'SATISFACTORY' | 'SATISFACTORY_WITH_OBSERVATIONS' | 'NEEDS_ATTENTION';
  headline: string;
  summary: string;
  strengths: string[];
  concerns: string[];
  recommendations: string[];
  photoStats: { total: number; pass: number; review: number; retake: number };
}

export type FlqItemId =
  | 'flq_1'
  | 'flq_2'
  | 'flq_3'
  | 'flq_4'
  | 'flq_5'
  | 'flq_6'
  | 'flq_7'
  | 'flq_8'
  | 'flq_9'
  | 'flq_10';

export interface FlqAnswer {
  value?: 'YES' | 'NO' | 'UNABLE' | 'NA';
  note?: string;
  photoIds?: string[];
}

export interface SiteVisitLocation {
  id: string;
  address: string;
  source: 'REGISTERED' | 'OPERATING' | 'NEW';
  types: string[];
  ownership: 'OWNED' | 'RENTED' | 'FAMILY' | 'OTHER';
  landlord?: string;
  tenancyExpiry?: string;
  condition: 'GOOD' | 'FAIR' | 'POOR';
  conditionNotes?: string;
  signage: boolean;
  licence: boolean;
  stock: 'HIGH' | 'ADEQUATE' | 'LOW' | 'NONE';
  geo?: GeoStamp;
  distanceM?: number;
  distanceReason?: string;
}

export interface QueryResponse {
  id: string;
  explanation: string;
  assessment: 'SATISFACTORY' | 'NOT_SATISFACTORY' | 'CREDIT_REVIEW' | '';
  evidenceIds?: string[];
}

export interface CovenantResponse {
  id: string;
  status: 'COMPLIED' | 'NOT_COMPLIED' | 'NOT_DUE' | '';
  remarks?: string;
}

export interface SiteVisitDraft {
  visitId: string;
  appRef: string;
  rmId: string;
  startedAt?: string;
  checkIn?: GeoStamp;
  checkOut?: GeoStamp;
  details: {
    date: string;
    time: string;
    type: 'SCHEDULED' | 'UNSCHEDULED';
    attendees: Staff[];
    customerReps: CustomerRep[];
    natureOfBusiness: string;
    operatingAsDeclared: 'YES' | 'NO' | 'PARTIAL';
    explanation?: string;
    activities: string[];
    hours?: number;
    daysPerWeek?: number;
    employeesObserved?: number;
  };
  locations: SiteVisitLocation[];
  photos: SiteVisitPhoto[];
  /** Comment on a photo category (applet) per location, keyed `${locationId}:${category}`. */
  photoComments?: Record<string, string>;
  flq: {
    totalWorkers: number;
    foreignWorkers: number;
    countries: string[];
    recruitmentThroughAgent: boolean;
    agent?: string;
    answers: Record<FlqItemId, FlqAnswer>;
    escalation?: string;
    notifyCompliance?: boolean;
  };
  queries: QueryResponse[];
  covenants: CovenantResponse[];
  /** Valuation of the premises, for property financing. */
  valuation?: PropertyValuation;
  observations: string;
  /** Overall AI review of the visit, generated on the AI review screen. */
  aiReview?: AiVisitReview;
  recommendation: {
    decision: 'PROCEED' | 'PROCEED_CONDITIONS' | 'DO_NOT_PROCEED';
    conditions: string[];
    risk: 'LOW' | 'MEDIUM' | 'HIGH';
    riskOverrideReason?: string;
    summary: string;
  };
  signatures: {
    rm?: string;
    customer?: { name: string; image: string };
  };
  submission?: {
    status: 'QUEUED' | 'UPLOADING' | 'SUBMITTED' | 'FAILED';
    progress: number;
    reportId?: string;
    submittedAt?: string;
    error?: string;
  };
}

export interface SiteVisitContext {
  appRef: string;
  companyName: string;
  brn: string;
  product: string;
  concept: 'CONVENTIONAL' | 'ISLAMIC';
  financingPurpose: string;
  /** Premises being financed (SME Property Financing); the visit then includes a valuation. */
  property?: PropertyInfo;
  customerType: 'ETB' | 'NTB';
  aip: {
    amount: number;
    tenureMonths: number;
    ratePct: number;
    validUntil: string;
  };
  declared: {
    employees: number;
    registeredAddress: string;
    operatingAddress: string;
    turnover: number;
    msic?: string;
  };
  directors: {
    id: string;
    name: string;
    nricLast4: string;
    role: string;
    sharePct: number;
  }[];
  perfios: {
    dsr: number;
    dscr: number;
    avgEod: number;
    queries: {
      id: string;
      date: string;
      description: string;
      amount: number;
      flagReason: string;
    }[];
  };
  covenants?: {
    id: string;
    text: string;
    lastTested?: string;
  }[];
  customer360?: {
    since: string;
    groupExposure: number;
    groupLimit: number;
    facilities: {
      name: string;
      limit: number;
      outstanding: number;
      conduct: string;
    }[];
  };
  rm: {
    id: string;
    name: string;
  };
  visitId: string;
}

export interface SiteVisitSubmission {
  draft: SiteVisitDraft;
  photoIds: string[];
  reportId: string;
  derived: {
    flqResult: 'GREEN' | 'AMBER' | 'RED';
    suggestedRisk: 'LOW' | 'MEDIUM' | 'HIGH';
    finalRisk: 'LOW' | 'MEDIUM' | 'HIGH';
    completionPct: number;
    durationMin: number;
  };
  crestMapping: {
    siteInspection: Record<string, string>;
  };
}

export type SectionId =
  | 'details'
  | 'locations'
  | 'photos'
  | 'flq'
  | 'queries'
  | 'ai'
  | 'recommend'
  | 'review';

export type SectionStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE' | 'HAS_ISSUES';

export interface PropertyInfo {
  type: string;
  address: string;
  purchasePrice: number;
  titleType: string;
  tenure: 'Freehold' | 'Leasehold';
  builtUpSqft?: number;
  /** Panel valuer's report already received for this property, shown for the RM to approve or change. */
  valuationReport?: ValuationReport;
}

export interface ValuationReport {
  ref: string;
  valuer: string;
  reportDate: string;
  inspectionDate: string;
  marketValue: number;
  forcedSaleValue: number;
  insuranceValue?: number;
  condition: 'GOOD' | 'FAIR' | 'POOR';
  occupancy: 'OWNER_OCCUPIED' | 'TENANTED' | 'VACANT';
  titleNo: string;
  encumbrances: string;
  remarks: string;
}

export interface PropertyValuation {
  valuer: string;
  inspectionDate: string;
  marketValue: number;
  forcedSaleValue: number;
  condition: '' | 'GOOD' | 'FAIR' | 'POOR';
  occupancy: '' | 'OWNER_OCCUPIED' | 'TENANTED' | 'VACANT';
  titleVerified: boolean;
  remarks: string;
  /** REPORT = the valuer's report approved as is; CHANGED = the RM edited its values. */
  source?: 'REPORT' | 'CHANGED';
}
