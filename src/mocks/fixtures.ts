import type { SiteVisitContext, Staff } from '../types/sv';

export const STAFF_DIRECTORY: Staff[] = [
  { id: 'RM-1042', name: 'Imran Hakim', role: 'Relationship Manager (SME)' },
  { id: 'RM-1088', name: 'Nurul Huda Aziz', role: 'Senior RM (Commercial)' },
  { id: 'RM-1120', name: 'Kelvin Tan', role: 'Business Development Manager' },
  { id: 'OFF-2041', name: 'Faridah Ahmad', role: 'Credit Risk Officer (Accompanying)' },
  { id: 'OFF-2095', name: 'Jason Lim', role: 'SME Credit Analyst' },
];

export const SOURCE_COUNTRIES = [
  'Indonesia',
  'Bangladesh',
  'Nepal',
  'Myanmar',
  'India',
  'Vietnam',
  'Philippines',
  'Cambodia',
  'Sri Lanka',
];

export const CONTEXT_FIXTURES: Record<string, SiteVisitContext> = {
  'APP-2026-01801': {
    appRef: 'APP-2026-01801',
    companyName: 'MAJU JAYA ENGINEERING SDN. BHD',
    brn: '201901031904',
    product: 'SME Property Financing',
    concept: 'CONVENTIONAL',
    financingPurpose: 'Purchase of property: factory for the engineering workshop, to stop renting',
    property: {
      type: '1½-storey terraced factory (intermediate)',
      address: 'No. 12, Jalan Industri Bukit Jaya 3, Taman Perindustrian Bukit Jaya, 47160 Puchong, Selangor',
      purchasePrice: 1500000,
      titleType: 'H.S.(D) 45678 / PT 12034',
      tenure: 'Freehold',
      builtUpSqft: 2880,
      valuationReport: {
        ref: 'XYZ/VAL/SME/2026/12/0118',
        valuer: 'ABC Valuers & Associates Sdn. Bhd.',
        reportDate: '2026-12-22',
        inspectionDate: '2026-12-17',
        marketValue: 1550000,
        forcedSaleValue: 1240000,
        insuranceValue: 500000,
        condition: 'GOOD',
        occupancy: 'VACANT',
        titleNo: 'H.S.(D) 45678 / PT 12034, Mukim Petaling (freehold, industrial)',
        encumbrances: "Vendor's charge to Sample Finance Berhad, redeemed from the purchase price on completion",
        remarks:
          'Vendor-occupied; vacant possession on completion of the SPA. Comparison method RM 538 psf on 2,880 sq. ft. GFA; cost method RM 1,500,000 supports the value. Built 2012 (CCC), good condition.',
      },
    },
    customerType: 'ETB',
    aip: {
      amount: 1200000,
      tenureMonths: 180,
      ratePct: 4.65,
      validUntil: '2026-12-28',
    },
    declared: {
      employees: 42,
      registeredAddress:
        'No. 12, Jalan Maju Jaya, Taman Maju Jaya, 55100 Kuala Lumpur',
      operatingAddress:
        'No. 12, Jalan Maju Jaya, Taman Maju Jaya, 55100 Kuala Lumpur',
      turnover: 6850000,
      msic: '71102 — Engineering activities and related technical consultancy',
    },
    directors: [
      {
        id: 'dir-1',
        name: 'Siti Binti Kassim',
        nricLast4: '5482',
        role: 'Managing Director',
        sharePct: 60,
      },
      {
        id: 'dir-2',
        name: 'Lim Wei Jian',
        nricLast4: '5103',
        role: 'Director',
        sharePct: 30,
      },
      {
        id: 'dir-3',
        name: 'Muthu Kumar',
        nricLast4: '5319',
        role: 'Director',
        sharePct: 10,
      },
    ],
    perfios: {
      dsr: 46.0,
      dscr: 2.18,
      avgEod: 148500,
      queries: [
        {
          id: 'qry-1',
          date: '2026-10-14',
          description: 'IBG Transfer — Siti Kassim Holdings Sdn Bhd',
          amount: 20000,
          flagReason: 'Related-party transfer RM 20,000 to director-linked entity',
        },
      ],
    },
    covenants: [
      {
        id: 'cov-1',
        text: 'Maintain minimum DSCR of 1.25x throughout facility tenure',
        lastTested: '2026-06-30',
      },
      {
        id: 'cov-2',
        text: 'Submit audited financial statements within 6 months of FYE',
        lastTested: '2026-06-30',
      },
    ],
    customer360: {
      since: '2019',
      groupExposure: 2170000,
      groupLimit: 20000000,
      facilities: [
        {
          name: 'SME Working Capital Term Loan',
          limit: 1500000,
          outstanding: 920000,
          conduct: 'Prompt (0 months in arrears)',
        },
        {
          name: 'Trade / Overdraft Line',
          limit: 1500000,
          outstanding: 1250000,
          conduct: 'Prompt (Utilisation 83%)',
        },
      ],
    },
    rm: {
      id: 'RM-1042',
      name: 'Imran Hakim',
    },
    visitId: 'SV-2026-01801',
  },

  'APP-2026-01802': {
    appRef: 'APP-2026-01802',
    companyName: 'Vortex Logistics Sdn Bhd',
    brn: '202001045512',
    product: 'Term Loan – SME Online Financing',
    concept: 'CONVENTIONAL',
    financingPurpose: 'Purchase of equipment (cold-chain fleet & automated forklift)',
    customerType: 'NTB',
    aip: {
      amount: 200000,
      tenureMonths: 36,
      ratePct: 5.5,
      validUntil: '2026-12-28',
    },
    declared: {
      employees: 58,
      registeredAddress:
        'Lot 18, Jalan Teknologi 3/5, Taman Sains Selangor, 47810 Petaling Jaya, Selangor',
      operatingAddress:
        'Lot 18, Jalan Teknologi 3/5, Taman Sains Selangor, 47810 Petaling Jaya, Selangor',
      turnover: 4200000,
      msic: '49230 — Freight transport by road',
    },
    directors: [
      {
        id: 'dir-1',
        name: 'Ahmad Faris bin Zulkifli',
        nricLast4: '5291',
        role: 'Managing Director',
        sharePct: 70,
      },
      {
        id: 'dir-2',
        name: 'Tan Mei Ling',
        nricLast4: '5824',
        role: 'Director',
        sharePct: 30,
      },
    ],
    perfios: {
      dsr: 38.5,
      dscr: 1.94,
      avgEod: 92400,
      queries: [
        {
          id: 'qry-v1',
          date: '2026-11-02',
          description: 'Cash Deposit Machine — Shah Alam Sec 15',
          amount: 35000,
          flagReason: 'Large unexplained cash deposit prior to month-end',
        },
      ],
    },
    rm: {
      id: 'RM-1042',
      name: 'Imran Hakim',
    },
    visitId: 'SV-2026-01802',
  },
};

export const TOKEN_TO_APP_REF: Record<string, string> = {
  'demo-nusantara': 'APP-2026-01801',
  'demo-vortex': 'APP-2026-01802',
};
