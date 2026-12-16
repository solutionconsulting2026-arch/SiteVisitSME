# SME Site Visit — RM Field App (Phase 2)

A mobile-first, offline-capable **Progressive Web App (PWA)** for bank Relationship Managers (RMs) to conduct on-site SME inspections, capture and annotate premise photos, complete the Forced Labour Questionnaire (FLQ), verify Perfios bank-statement queries and covenants, and generate a signed PDF **Site Visit Report**.

Styled with the **CRM Theme** (`#C2185B` primary magenta, `#1C1D24` dark internal header bar) in `src/theme.ts` and `tailwind.config.ts`.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173/sv#t=demo-nusantara`.

### Scripts
- `npm run build` — TypeScript check + Vite PWA production bundle
- `npm test` — Vitest business rules & geo unit tests
- `npm run test:e2e` — Playwright mobile e2e (`Pixel 7`) + screenshots + `docs/sample-report.pdf`

## Scope (RM Portal BRD 3.9.1 Site Visit, 3.10 Sales Queries)

Five steps, RHB branded:
1. **Business & locations**: nature of business; locations with purpose (main operating office, sales office, warehouse, factory).
2. **Site photos**: category applets, camera or upload, draw/arrow annotation, a comment per category.
3. **FLQ**: 10 questions (Yes / No / N/A); a red flag needs an escalation note.
4. **Queries & covenants**: Perfios bank statement queries (optional) and ETB covenant compliance.
5. **Review & submit**: generates the Site Visit Report PDF and sends it with the photos to the CRM lead.

Removed as outside the BRD: visit-details form, recommendation/risk rating, signatures, GPS check-in/out, Customer 360 panel, staff OTP step (demo), language and high-contrast toggles.

## CRMNEXT Lead Integration (`?leadid=`)

After CDE approval the application sends the RM a link carrying the CRM lead:

```
https://<site-visit-host>/?leadid=8990
```

- On load the app stores `leadid` (`src/lib/crmLead.ts`). A link for a different lead clears the previous visit on the device.
- On **Submit to CRM**, after the normal submission steps, the app:
  1. uploads every visit photo (annotated copy if one exists, downscaled to ≤1600 px JPEG) and the PDF report to the lead's documents: `POST {root}/api/v1/document/6/{leadid}`;
  2. sends one saveObject `Update` on `ItemId = leadid` that writes the forced labour answers and the DMS file IDs returned by the uploads, and moves the lead to its next status.

| Site visit value | CRM field |
| --- | --- |
| FLQ 1 Workers keep their own passports and identity documents | `Lea_ex11_9` |
| FLQ 2 Wages paid in full, on time, into workers' own accounts | `Lea_ex11_10` |
| FLQ 3 No recruitment fees charged to workers | `Lea_ex11_11` |
| FLQ 4 Working hours and overtime within legal limits | `Lea_ex11_12` |
| FLQ 5 Workers can leave the premises and employment freely | `Lea_ex11_13` |
| FLQ 6 Accommodation meets minimum standards (Act 446) | `Lea_ex11_14` |
| FLQ 7 No threats, intimidation or physical restraint | `Lea_ex11_15` |
| FLQ 8 No deductions that create debt bondage | `Lea_ex11_16` |
| FLQ 9 Written contracts in a language the worker understands | `Lea_ex11_17` |
| FLQ 10 No child labour observed | `Lea_ex11_18` |

| Premises exterior photo (first) | `Lea_ex11_37` |
| Interior / operations photo (first) | `Lea_ex11_38` |
| Stock / inventory photo | `Lea_ex11_39` |
| Machinery / equipment photo | `Lea_ex11_40` |
| Workers' area / accommodation photo | `Lea_ex11_41` |
| Site Visit Report PDF | `Lea_ex11_42` |

Answers are sent as `Yes`, `No`, `Unable to verify` or `N/A`. Each photo field takes the DMS file ID of the first photo of that category; every photo stays attached to the lead. If the CRM rejects a field, the status still moves and the response says which fields were not saved.
- Every CRM call logs in first (`POST {root}/oauth2/token`) for a fresh token. Calls go through the server function `api/crm/[action].ts`, so credentials and tokens never reach the browser.
- A retry after a failure skips files already uploaded and never advances the status twice.
- Without `?leadid=` the app runs exactly as before (demo mocks only).

Server function routes: `POST /api/crm/document` (multipart `leadId`, `file`), `POST /api/crm/lead` (`{"action":"update","leadId":"8990","fields":{...}}`), `GET /api/crm/health` (login only).

### Vercel environment variables

| Variable | Default |
| --- | --- |
| `CRMNEXT_USER` | required |
| `CRMNEXT_PASSWORD` | required (mark Sensitive) |
| `CRMNEXT_ROOT_URL` | `https://presales.businessbywire.com/restapimeadg` |
| `CRMNEXT_LAYOUT_ID` | `103047` |
| `CRMNEXT_PROCESS_ID` | `10000974` |
| `CRMNEXT_DOC_OBJECT_TYPE` | `6` (Lead) |

Never commit credentials; set them only in Vercel.

## Demo Tokens, OTP & Demo Panel

When `VITE_DEMO_MODE=true` (configured in `.env`):

- **Demo OTP:** `123456`
- **Staff ID:** `RM-1042` (auto-filled for assigned RM Imran Hakim)

| URL Hash Token | Outcome |
|---|---|
| `/sv#t=demo-nusantara` | **Nusantara Organic Foods Sdn Bhd** (`APP-2026-01801`, ETB, AIP RM 800k, 1 Perfios query, 2 covenants, Customer 360) |
| `/sv#t=demo-vortex` | **Vortex Logistics Sdn Bhd** (`APP-2026-01802`, NTB, AIP RM 200k, Equipment purpose → machinery photo required) |
| `/sv#t=demo-expired` | Expired link error screen |
| `/sv#t=demo-used` | Already-used link error screen |

### Demo Control Panel
Tap the floating **Demo** button (bottom-left):
- **Force offline:** Simulates network loss so submitting queues locally and retries automatically when reconnected.
- **Fill sample data:** Completes all 7 sections and generates sample JPEG evidence photos so the entire flow can be demonstrated in under 2 minutes.

## How the CRM Generates the Deep Link (Phase 3)

1. Once the customer accepts the Offer in Principle (`AIP`), the CRM creates a single-use token bound to the assigned RM's `staffId` with a **72-hour expiry**.
2. The CRM opens or sends `https://<host>/sv#t=<token>`. Placing the token in the URL hash ensures it never appears in server access logs.
3. On load, the app calls `POST /api/sv/session { token }`, followed by RM Staff ID + 6-digit OTP verification via `POST /api/sv/session/verify`.

## Connecting to Real Backend Services

Update `.env`:
```env
VITE_API_BASE=https://your-crm-api.example.com/api
VITE_CRM_URL=https://your-crm-portal.example.com
VITE_DEMO_MODE=false
```
See [API_CONTRACT_SITE_VISIT.md](./API_CONTRACT_SITE_VISIT.md) for the exact REST endpoints and `crestMapping` payload.

## Assumptions

- **Draft Encryption:** The IndexedDB persisted Zustand state uses Web Crypto AES-GCM (`src/lib/crypto.ts`) so offline drafts and metadata remain encrypted at rest, while photo binary blobs are stored in IndexedDB via `idb-keyval` (`src/store/blobStore.ts`) and wiped upon submission or sign-out.
- **Chunked Photo Upload:** Photos are uploaded sequentially per file (`POST /api/sv/visits/:visitId/photos`) with live percentage progress before generating and uploading the PDF report.
- **Sample Report:** A generated PDF sample is saved at `docs/sample-report.pdf` via the Playwright verification suite.
