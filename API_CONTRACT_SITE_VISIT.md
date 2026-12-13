# API Contract — SME Financing RM Site Visit (Phase 2)

Base URL is configured via `VITE_API_BASE` (default `/api`). Errors return `{ code, message }`.

## Endpoints

### 1. Session & Step-up Auth
- `POST /api/sv/session` `{ token }` → `{ sessionId, otpRequestId, rm: { id, name, mobileMasked } }`
  - Errors: `400 TOKEN_MISSING`, `404 TOKEN_INVALID`, `409 TOKEN_USED`, `410 TOKEN_EXPIRED`
- `POST /api/sv/session/verify` `{ sessionId, staffId, otp }` → `{ authToken, context: SiteVisitContext }`
- `GET /api/sv/context/:appRef` → `SiteVisitContext`

### 2. Draft Autosave & Media Upload
- `PUT /api/sv/visits/:visitId/draft` `SiteVisitDraft` (no photo blobs) → `{ savedAt }`
- `POST /api/sv/visits/:visitId/photos` `multipart/form-data` (`file`, `meta` JSON) → `{ photoId, url }`
- `POST /api/sv/visits/:visitId/report` `multipart/form-data` (`pdf`) → `{ reportId }`

### 3. Final Submission
- `POST /api/sv/visits/:visitId/submit` `SiteVisitSubmission` → `{ reportId, appStage: "PENDING_SITE_VISIT", siteVisitStatus: "SUBMITTED", crestSync: "QUEUED" }`

### 4. Geocoding
- `GET /api/geo/reverse?lat=&lng=` → `{ address }`
- `GET /api/geo/forward?address=` → `{ lat, lng }`

---

## `crestMapping.siteInspection` Field Table

| Key | Source / Value | Description |
|---|---|---|
| `APP_REF` | `context.appRef` | SME financing reference number |
| `VISIT_ID` | `draft.visitId` | Unique site visit ID |
| `VISIT_DATE` | `draft.details.date` | ISO date of premise inspection |
| `VISIT_TYPE` | `SCHEDULED` \| `UNSCHEDULED` | Visit scheduling type |
| `OPERATING_AS_DECLARED` | `YES` \| `NO` \| `PARTIAL` | Declared vs observed alignment |
| `EMPLOYEES_OBSERVED` | Numeric string | Headcount sighted on site |
| `FOREIGN_WORKERS` | Numeric string | Foreign workers reported in FLQ |
| `FLQ_RESULT` | `GREEN` \| `AMBER` \| `RED` | ILO Forced Labour Questionnaire score |
| `FLQ_NOTIFY_COMPLIANCE` | `Y` \| `N` | Compliance escalation flag |
| `SUGGESTED_RISK` | `LOW` \| `MEDIUM` \| `HIGH` | System-suggested risk rating |
| `FINAL_RISK` | `LOW` \| `MEDIUM` \| `HIGH` | RM final risk rating |
| `RM_RECOMMENDATION` | `PROCEED` \| `PROCEED_CONDITIONS` \| `DO_NOT_PROCEED` | Credit recommendation |
| `RM_ID` | `draft.rmId` | Inspecting RM staff ID |
| `FLQ_Q1` .. `FLQ_Q10` | `YES` \| `NO` \| `UNABLE` \| `NA` | Individual ILO indicator answers |
