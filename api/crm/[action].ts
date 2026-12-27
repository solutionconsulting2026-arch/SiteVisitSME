/**
 * CRMNEXT proxy for the Site Visit app (Vercel Function: /api/crm/lead, /api/crm/document, /api/crm/health).
 *
 * Every call logs in first (POST {root}/oauth2/token) for a fresh access token, then:
 *   POST /api/crm/lead      { "action": "update", "leadId": "8990", "fields": { "flq_1": "Yes", ... } }
 *        -> saveObject Update: writes the mapped fields (FIELD_MAP) and sets
 *           StatusCode = 101853 (Site Visit Completed).
 *   POST /api/crm/document  multipart: leadId, file
 *        -> POST {root}/api/v1/document/{objectType}/{leadId} (relatedobjectid, relatedobjecttype, file)
 *   GET  /api/crm/health    login only, writes nothing.
 *
 * The browser never sees the CRM credentials or the token.
 *
 * Environment variables (Vercel > Project > Settings > Environment Variables):
 *   CRMNEXT_USER, CRMNEXT_PASSWORD   required
 *   CRMNEXT_ROOT_URL    default https://presales.businessbywire.com/restapimeadg
 *   CRMNEXT_LAYOUT_ID   default 103047
 *   CRMNEXT_PROCESS_ID  default 10000974
 *   CRMNEXT_DOC_OBJECT_TYPE  default 6 (Lead)
 */

declare const process: { env: Record<string, string | undefined> };

const env = (key: string, fallback?: string) => process.env[key] || fallback || '';

const ROOT_URL = () =>
  env('CRMNEXT_ROOT_URL', 'https://presales.businessbywire.com/restapimeadg').replace(/\/+$/, '');
const LAYOUT_ID = () => Number(env('CRMNEXT_LAYOUT_ID', '103047'));
const PROCESS_ID = () => Number(env('CRMNEXT_PROCESS_ID', '10000974'));

const TIMEOUT_MS = 20000;
/**
 * Lead status written when the site visit is submitted: the CRM status ID of "Site Visit Completed"
 * (override with CRMNEXT_SV_STATUS_CODE). The CRM reports statuses as "<id>,<name>,<flag>".
 */
const SV_STATUS_CODE = () => process.env.CRMNEXT_SV_STATUS_CODE || '101853';
/** Numeric IDs are sent as numbers, as the CRM stores them. */
const statusValue = (code: string): string | number => (/^\d+$/.test(code) ? Number(code) : code);
/** "101853,Site Visit Completed,0" -> id "101853", name "Site Visit Completed". */
const parseStatus = (raw: string) => {
  const [id = '', name = ''] = raw.split(',').map((x) => x.trim());
  return /^\d+$/.test(id) ? { id, name: name || id } : { id: raw, name: raw };
};

/**
 * Site visit values -> CRM lead fields. Keys the CRM has no field for yet are left out.
 *   flq_1 .. flq_10    forced labour questions, answer "Yes" / "No" / "Unable to verify" / "N/A"
 *   photo_<CATEGORY>_<n>  DMS file ID of the n-th photo of a category (EXTERIOR, INTERIOR,
 *                      STOCK, MACHINERY, WORKERS, OTHER); report = the Site Visit Report PDF.
 */
const FIELD_MAP: Record<string, string> = {
  flq_1: 'Lea_ex11_9', // Workers keep their own passports and identity documents
  flq_2: 'Lea_ex11_10', // Wages paid in full, on time, into workers' own accounts
  flq_3: 'Lea_ex11_11', // No recruitment fees charged to workers
  flq_4: 'Lea_ex11_12', // Working hours and overtime within legal limits, voluntary
  flq_5: 'Lea_ex11_13', // Workers can leave the premises and employment freely
  flq_6: 'Lea_ex11_14', // Accommodation meets minimum standards (Act 446)
  flq_7: 'Lea_ex11_15', // No threats, intimidation or physical restraint
  flq_8: 'Lea_ex11_16', // No deductions that create debt bondage
  flq_9: 'Lea_ex11_17', // Written contracts in a language the worker understands
  flq_10: 'Lea_ex11_18', // No child labour observed
  // DMS file ID of the first photo of each category, and of the report
  photo_EXTERIOR_1: 'Lea_ex11_37', // Premises exterior & signage
  photo_INTERIOR_1: 'Lea_ex11_38', // Interior / operations
  photo_STOCK_1: 'Lea_ex11_39', // Stock / inventory
  photo_MACHINERY_1: 'Lea_ex11_40', // Machinery / equipment
  photo_WORKERS_1: 'Lea_ex11_41', // Workers' area / accommodation
  report: 'Lea_ex11_42', // Site Visit Report PDF
};

/** Keeps known keys with a value and renames them to CRM field names. */
function mapFields(input: unknown): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const field = FIELD_MAP[key];
    if (!field) continue;
    if (typeof value === 'number' && Number.isFinite(value)) out[field] = value;
    else if (typeof value === 'string' && value.trim()) out[field] = value.trim().slice(0, 500);
  }
  return out;
}

type SaveObjectResult = {
  ObjectKey?: string | number;
  Result?: Record<string, unknown>;
  IsSuccess?: boolean | string;
  isSuccess?: boolean | string;
  Message?: string;
};

class CrmError extends Error {
  status: number;
  detail?: unknown;
  constructor(message: string, status = 502, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function readJson(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function login(): Promise<string> {
  const userName = env('CRMNEXT_USER');
  const password = env('CRMNEXT_PASSWORD');
  if (!userName || !password) {
    throw new CrmError('CRMNEXT_USER / CRMNEXT_PASSWORD are not configured', 500);
  }

  const res = await fetch(`${ROOT_URL()}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName, password }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await readJson(res);
  const token = typeof data === 'object' && data ? data.access_token : undefined;
  console.log('[crm] login', res.status, token ? 'token received' : JSON.stringify(data));
  if (!res.ok || !token) {
    throw new CrmError(`CRM login failed (HTTP ${res.status})`, 502, data);
  }
  return token as string;
}

async function saveObject(token: string, payload: unknown[]): Promise<SaveObjectResult> {
  console.log('[crm] saveObject request', JSON.stringify(payload));
  const res = await fetch(`${ROOT_URL()}/crmWebApi/saveObject`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await readJson(res);
  console.log('[crm] saveObject response', res.status, JSON.stringify(data));

  const first: SaveObjectResult | undefined = Array.isArray(data) ? data[0] : data;
  const ok = first && String(first.IsSuccess ?? first.isSuccess).toLowerCase() === 'true';
  if (!res.ok || !ok) {
    const msg = first?.Message || `saveObject failed (HTTP ${res.status})`;
    // The CRM answered but refused the change: retrying cannot help.
    throw new CrmError(friendly(msg), res.ok ? 422 : 502, data);
  }
  return first!;
}

/** Turns known CRM database errors into a message an RM can act on. */
function friendly(message: string) {
  if (/PK_Leads|duplicate key/i.test(message)) {
    return 'This lead was not found in the CRM, so its status could not be updated. Check the lead ID in the site visit link.';
  }
  return message;
}

function clean(value: unknown, max = 100) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** The DMS file ID in an upload response: FileId, possibly under Result / Data or in an array. */
function findFileId(data: unknown, depth = 0): number | undefined {
  if (!data || typeof data !== 'object' || depth > 4) return undefined;
  const asId = (v: unknown) => {
    const one = Array.isArray(v) ? v[0] : v;
    if (typeof one === 'number' && Number.isFinite(one) && one > 0) return one;
    if (typeof one === 'string' && /^\d+$/.test(one.trim())) return Number(one.trim());
    return undefined;
  };
  const entries = Array.isArray(data) ? data.map((v, i) => [String(i), v] as const) : Object.entries(data as Record<string, unknown>);
  for (const re of [/^file_?id$/i, /^(document|doc|dms|attachment)_?id$/i, /^id$/i]) {
    for (const [k, v] of entries) if (re.test(k) && asId(v) !== undefined) return asId(v);
  }
  for (const [, v] of entries) {
    const id = findFileId(v, depth + 1);
    if (id !== undefined) return id;
  }
  return undefined;
}

const MAX_DOC_BYTES = 4 * 1024 * 1024;

async function handleDocument(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, message: 'Expected multipart/form-data' }, 400);
  }
  const leadId = clean(form.get('leadId'), 30);
  const file = form.get('file');
  if (!/^\d+$/.test(leadId)) return json({ ok: false, message: 'Numeric leadId is required' }, 400);
  if (!(file instanceof Blob) || file.size === 0) {
    return json({ ok: false, message: 'file is required' }, 400);
  }
  if (file.size > MAX_DOC_BYTES) return json({ ok: false, message: 'File is larger than 4 MB' }, 413);

  const fileName = clean((file as File).name, 120) || 'document.jpg';
  const objectType = env('CRMNEXT_DOC_OBJECT_TYPE', '6');

  try {
    const token = await login();
    const body = new FormData();
    body.append('relatedobjectid', leadId);
    body.append('file', file, fileName);
    body.append('relatedobjecttype', objectType);

    const url = `${ROOT_URL()}/api/v1/document/${encodeURIComponent(objectType)}/${leadId}`;
    console.log('[crm] document upload', url, fileName, file.size, 'bytes');
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await readJson(res);
    console.log('[crm] document response', res.status, JSON.stringify(data));

    const first = Array.isArray(data) ? data[0] : data;
    const ok = first && String(first.IsSuccess ?? first.isSuccess).toLowerCase() === 'true';
    if (!res.ok || !ok) {
      const msg = first?.Message || `Document upload failed (HTTP ${res.status})`;
      throw new CrmError(friendly(msg), res.ok ? 422 : 502, data);
    }
    return json({ ok: true, leadId, fileId: findFileId(first), message: first.Message });
  } catch (err) {
    const status = err instanceof CrmError ? err.status : 502;
    const message = err instanceof Error ? err.message : 'Document upload failed';
    console.error('[crm] document error', message, err instanceof CrmError ? JSON.stringify(err.detail) : '');
    return json({ ok: false, message, detail: err instanceof CrmError ? err.detail : undefined }, status);
  }
}

/** Login only: confirms credentials and connectivity without writing any data. */
async function handleHealth() {
  try {
    await login();
    return json({ ok: true, login: 'ok', root: ROOT_URL() });
  } catch (err) {
    const status = err instanceof CrmError ? err.status : 502;
    return json({ ok: false, login: 'failed', message: err instanceof Error ? err.message : String(err) }, status);
  }
}

async function handleLead(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, message: 'Invalid JSON body' }, 400);
  }

  try {
    if (body?.action === 'update') {
      const leadId = clean(body.leadId, 30);
      if (!/^\d+$/.test(leadId)) return json({ ok: false, message: 'Numeric leadId is required' }, 400);

      const token = await login();
      const fields = mapFields(body.fields);
      const target = SV_STATUS_CODE();
      // Sending ProcessID makes the CRM advance the lead one stage along its process
      // (e.g. New Lead -> Pending Consent) and ignore StatusCode. Set the status directly
      // without ProcessID first; fall back to the process-driven update only if the CRM refuses.
      const build = (extra: Record<string, string | number>, withProcess: boolean) => [
        {
          ItemId: leadId,
          ItemType: 'Lead',
          ProcessMode: 'Update',
          OutputFieldList: ['LeadId', 'StatusCode'],
          ObjectData: withProcess
            ? { LayoutID: LAYOUT_ID(), ProcessID: PROCESS_ID(), ...extra, StatusCode: statusValue(target) }
            : { LayoutID: LAYOUT_ID(), ...extra, StatusCode: statusValue(target) },
        },
      ];
      const hasFields = Object.keys(fields).length > 0;
      const attempts: Array<{ extra: Record<string, string | number>; withProcess: boolean }> = [
        { extra: fields, withProcess: false },
        ...(hasFields ? [{ extra: {}, withProcess: false }] : []),
        { extra: fields, withProcess: true },
        ...(hasFields ? [{ extra: {}, withProcess: true }] : []),
      ];
      let result: SaveObjectResult | undefined;
      let used = attempts[0];
      let lastError: unknown;
      for (const attempt of attempts) {
        try {
          result = await saveObject(token, build(attempt.extra, attempt.withProcess));
          used = attempt;
          break;
        } catch (err) {
          // Only a CRM refusal (422) is worth another shape; network or login errors are not.
          if (!(err instanceof CrmError) || err.status !== 422) throw err;
          lastError = err;
          console.warn('[crm] update refused, trying next shape:', err.message);
        }
      }
      if (!result) throw lastError;
      const reached = String(
        (result.Result as Record<string, unknown> | undefined)?.StatusCode ??
          (result.Result as Record<string, unknown> | undefined)?.statusCode ??
          '',
      );
      const reachedStatus = reached ? parseStatus(reached) : undefined;
      const matched = !reachedStatus || reachedStatus.id.toLowerCase() === target.toLowerCase() || reachedStatus.name.toLowerCase() === target.toLowerCase();
      if (!matched) {
        console.warn(`[crm] lead ${leadId} reached status "${reached}", expected "${target}"`);
      }
      return json({
        ok: true,
        leadId,
        statusCode: target,
        statusReached: reachedStatus?.name,
        statusReachedId: reachedStatus?.id,
        statusMatched: matched,
        viaProcess: used.withProcess,
        fieldsSaved: hasFields ? Object.keys(used.extra).length > 0 : true,
        fields: Object.keys(fields),
        message: result.Message,
        result: result.Result,
      });
    }

    return json({ ok: false, message: 'action must be "update"' }, 400);
  } catch (err) {
    const status = err instanceof CrmError ? err.status : 502;
    const message = err instanceof Error ? err.message : 'CRM call failed';
    console.error('[crm] error', message, err instanceof CrmError ? JSON.stringify(err.detail) : '');
    return json(
      { ok: false, message, detail: err instanceof CrmError ? err.detail : undefined },
      status
    );
  }
}

/** Vercel Function entry: dispatch on the last path segment. */
export default {
  async fetch(request: Request): Promise<Response> {
    const action = new URL(request.url).pathname.replace(/\/+$/, '').split('/').pop();
    if (action === 'health' && request.method === 'GET') return handleHealth();
    if (action === 'lead' && request.method === 'POST') return handleLead(request);
    if (action === 'document' && request.method === 'POST') return handleDocument(request);
    return json({ ok: false, message: 'Not found' }, 404);
  },
};
