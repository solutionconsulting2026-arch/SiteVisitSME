import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SignaturePad from 'signature_pad';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  RotateCcw,
  Send,
} from 'lucide-react';
import { captureCurrentGeo } from '../../lib/geo';
import { formatDisplayDateTime, formatDuration } from '../../lib/format';
import { generateSiteVisitPdfBlob } from '../../lib/pdf/ReportDocument';
import { canSubmit, flqResult } from '../../lib/svRules';
import { processSubmissionQueue } from '../../store/queue';
import { getCrmSync, getLeadId } from '../../lib/crmLead';
import { useVisitStore } from '../../store/visitStore';
import type { SectionId } from '../../types/sv';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field, inputBaseClass } from '../../components/Field';
import { SheetModal } from '../../components/SheetModal';
import { StickyBar } from '../../components/StickyBar';

const SECTION_PATH: Record<SectionId, string> = {
  details: '/sv/details',
  locations: '/sv/locations',
  photos: '/sv/photos',
  flq: '/sv/flq',
  queries: '/sv/queries',
  recommend: '/sv/recommend',
  review: '/sv/review',
};

function SignatureCanvasBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string;
  onChange: (dataUrl?: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pad = new SignaturePad(canvas, { penColor: '#1D1F24' });
    padRef.current = pad;

    const handleEnd = () => {
      if (!pad.isEmpty()) {
        onChange(pad.toDataURL('image/png'));
      }
    };
    pad.addEventListener('endStroke', handleEnd);
    return () => {
      pad.removeEventListener('endStroke', handleEnd);
      pad.off();
    };
  }, []);

  const handleClear = () => {
    padRef.current?.clear();
    onChange(undefined);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-14 font-medium text-ink">{label}</span>
        <Button variant="ghost" size="sm" onClick={handleClear}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        width={520}
        height={160}
        aria-label={label}
        className="w-full h-36 rounded-card border border-line bg-bg touch-none cursor-crosshair"
      />
      {value && (
        <p className="text-12 text-success font-medium">Signature captured</p>
      )}
    </div>
  );
}

export function Review() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const submissionSuccess = useVisitStore((s) => s.submissionSuccess);
  const setSignatures = useVisitStore((s) => s.setSignatures);
  const setCheckOut = useVisitStore((s) => s.setCheckOut);
  const clearAllLocalData = useVisitStore((s) => s.clearAllLocalData);

  const [custAck, setCustAck] = useState(!!draft?.signatures.customer);
  const [custName, setCustName] = useState(
    draft?.signatures.customer?.name || draft?.details.customerReps[0]?.name || ''
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewSizeMb, setPreviewSizeMb] = useState<string>('0');
  const [buildingPdf, setBuildingPdf] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const crmSync = getCrmSync();

  if (submissionSuccess) {
    return (
      <AppShell showWorkspaceRails={false}>
        <div className="mx-auto max-w-lg rounded-card border border-line bg-surface p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-28 font-bold text-ink">Site visit submitted</h1>
            {crmSync?.statusUpdated ? (
              <p className="text-14 text-muted" data-testid="crm-result">
                CRM lead <strong>#{crmSync.leadId}</strong>: {crmSync.uploaded.length} document(s)
                uploaded and status moved to the next stage
              </p>
            ) : (
              <p className="text-14 text-muted">
                Returned to CRM: application moved to <strong>RMTL Concurrence ready</strong>
              </p>
            )}
          </div>
          <div className="rounded-xl bg-bg p-4 text-left text-14 space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-muted">Report ID</span>
              <span className="font-bold text-primary tabular-nums">
                {submissionSuccess.reportId}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">Application</span>
              <span className="font-semibold text-ink">{submissionSuccess.appRef}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">Submitted at</span>
              <span className="font-medium text-ink">
                {formatDisplayDateTime(submissionSuccess.submittedAt)}
              </span>
            </div>
          </div>
          <a
            href={import.meta.env.VITE_CRM_URL || '/sv/gate'}
            onClick={() => {
              clearAllLocalData();
            }}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-card bg-primary px-6 text-16 font-medium text-white hover:bg-primary-hover"
          >
            <span>Back to CRM</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </AppShell>
    );
  }

  if (!context || !draft) return null;

  const validation = canSubmit(draft, context);
  const flq = flqResult(draft.flq);
  const duration = formatDuration(draft.startedAt, draft.checkOut?.at);

  const handleCheckOut = async () => {
    const geo = await captureCurrentGeo();
    setCheckOut(geo);
  };

  const handlePreviewPdf = async () => {
    setBuildingPdf(true);
    try {
      const blob = await generateSiteVisitPdfBlob(draft, context, 'PREVIEW-DRAFT');
      const mb = (blob.size / (1024 * 1024)).toFixed(2);
      setPreviewSizeMb(mb);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setPreviewOpen(true);
    } finally {
      setBuildingPdf(false);
    }
  };

  const handleSubmit = async () => {
    if (!validation.ok) return;
    setSubmitting(true);
    if (!draft.checkOut) {
      const geo = await captureCurrentGeo();
      setCheckOut(geo);
    }
    await processSubmissionQueue();
    setSubmitting(false);
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/recommend')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button
            fullWidth
            loading={submitting}
            disabled={!validation.ok}
            onClick={handleSubmit}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Submit to CRM
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-22 font-semibold text-ink">7. Review, sign-off &amp; submit</h1>
          <p className="text-14 text-muted mt-0.5">
            Verify all sections, capture signatures, preview the PDF report, and submit.
          </p>
        </div>

        {/* Validation Errors List at Top (clickable deep-links) */}
        {!validation.ok && (
          <section
            role="alert"
            className="rounded-card border border-danger/30 bg-danger-soft/60 p-4 space-y-2"
          >
            <div className="flex items-center gap-2 text-14 font-bold text-danger">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{validation.errors.length} item(s) need attention before submitting</span>
            </div>
            <ul className="space-y-1.5 pl-1">
              {validation.errors.map((err, idx) => (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => navigate(SECTION_PATH[err.sectionId])}
                    className="text-left text-14 font-medium text-ink underline underline-offset-2 hover:text-primary"
                  >
                    {err.message}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Offline / Upload Queue Status */}
        {draft.submission && draft.submission.status !== 'SUBMITTED' && (
          <div className="rounded-card border border-warning/40 bg-warning-soft p-4 space-y-2">
            <p className="text-14 font-semibold text-warning">
              {draft.submission.status === 'UPLOADING'
                ? `Uploading to CRM (${draft.submission.progress}%)...`
                : draft.submission.error || 'Queued for upload when online'}
            </p>
            {draft.submission.status === 'UPLOADING' && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{ width: `${draft.submission.progress}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Read-only Summary Cards with Edit Links */}
        <section className="rounded-card border border-line bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h2 className="text-16 font-semibold text-ink">
              Summary
              {getLeadId() && (
                <span className="ml-2 text-12 font-medium text-muted" data-testid="crm-lead">
                  CRM lead #{getLeadId()}
                </span>
              )}
            </h2>
            <div className="flex items-center gap-2 text-12 text-muted">
              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Duration: {duration}</span>
            </div>
          </div>

          <div className="divide-y divide-line text-14">
            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">1. Visit details</p>
                <p className="text-12 text-muted">
                  {draft.details.date} {draft.details.time} · {draft.details.customerReps.length}{' '}
                  rep(s) · Operating as declared: {draft.details.operatingAsDeclared}
                </p>
              </div>
              <Link to="/sv/details" className="text-12 font-semibold text-primary hover:underline">
                Edit
              </Link>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">2. Locations ({draft.locations.length})</p>
                <p className="text-12 text-muted">
                  {draft.locations[0]?.address || 'No locations added'}
                </p>
              </div>
              <Link to="/sv/locations" className="text-12 font-semibold text-primary hover:underline">
                Edit
              </Link>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">3. Photos ({draft.photos.length})</p>
                <p className="text-12 text-muted">
                  {draft.photos.filter((p) => p.annotatedBlobKey).length} annotated
                </p>
              </div>
              <Link to="/sv/photos" className="text-12 font-semibold text-primary hover:underline">
                Edit
              </Link>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-ink">4. FLQ</p>
                <Badge
                  tone={
                    flq.status === 'RED'
                      ? 'danger'
                      : flq.status === 'AMBER'
                        ? 'warning'
                        : 'success'
                  }
                >
                  {flq.status}
                </Badge>
              </div>
              <Link to="/sv/flq" className="text-12 font-semibold text-primary hover:underline">
                Edit
              </Link>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">5. Queries &amp; covenants</p>
                <p className="text-12 text-muted">
                  {draft.queries.length} query response(s) · {draft.covenants.length} covenant(s)
                </p>
              </div>
              <Link to="/sv/queries" className="text-12 font-semibold text-primary hover:underline">
                Edit
              </Link>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">
                  6. Recommendation ({draft.recommendation.decision.replace(/_/g, ' ')})
                </p>
                <p className="text-12 text-muted">Site risk: {draft.recommendation.risk}</p>
              </div>
              <Link to="/sv/recommend" className="text-12 font-semibold text-primary hover:underline">
                Edit
              </Link>
            </div>
          </div>
        </section>

        {/* Check-out & Signatures */}
        <section className="rounded-card border border-line bg-surface p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-16 font-semibold text-ink">Check-out &amp; sign-off</h2>
              <p className="text-12 text-muted">
                {draft.checkOut
                  ? `Checked out at ${formatDisplayDateTime(draft.checkOut.at)}`
                  : 'Tap Check-out to stamp end time and GPS coordinates.'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleCheckOut}>
              {draft.checkOut ? 'Update check-out' : 'Record check-out'}
            </Button>
          </div>

          <SignatureCanvasBox
            label={`RM signature (${context.rm.name}) *`}
            value={draft.signatures.rm}
            onChange={(rm) => setSignatures({ rm })}
          />

          <div className="border-t border-line pt-4 space-y-3">
            <label className="inline-flex min-h-[48px] items-center gap-2.5 text-14 font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={custAck}
                onChange={(e) => {
                  setCustAck(e.target.checked);
                  if (!e.target.checked) setSignatures({ customer: undefined });
                }}
                className="h-5 w-5 rounded border-line text-primary"
              />
              <span>Include customer representative acknowledgement signature (optional)</span>
            </label>

            {custAck && (
              <div className="space-y-3">
                <Field id="cust-sig-name" label="Representative name">
                  <input
                    id="cust-sig-name"
                    type="text"
                    value={custName}
                    onChange={(e) => {
                      setCustName(e.target.value);
                      if (draft.signatures.customer?.image) {
                        setSignatures({
                          customer: { name: e.target.value, image: draft.signatures.customer.image },
                        });
                      }
                    }}
                    className={inputBaseClass}
                  />
                </Field>
                <SignatureCanvasBox
                  label="Customer representative signature"
                  value={draft.signatures.customer?.image}
                  onChange={(img) =>
                    setSignatures({
                      customer: img ? { name: custName || 'Customer Rep', image: img } : undefined,
                    })
                  }
                />
              </div>
            )}
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <Button variant="outline" loading={buildingPdf} onClick={handlePreviewPdf}>
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            Generate report preview (PDF)
          </Button>

          <div className="hidden sm:flex items-center gap-2">
            <Button variant="ghost" onClick={() => navigate('/sv/recommend')}>
              Back
            </Button>
            <Button
              size="lg"
              loading={submitting}
              disabled={!validation.ok}
              onClick={handleSubmit}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Submit to CRM
            </Button>
          </div>
        </div>
      </div>

      {/* In-app PDF Preview Modal */}
      <SheetModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Site Visit Report (PDF Preview)"
        description={`Generated on device · ${previewSizeMb} MB (limit 8.00 MB)`}
        maxWidthClass="sm:max-w-4xl"
      >
        {previewUrl && (
          <div className="space-y-3">
            <iframe
              src={previewUrl}
              title="Site Visit Report PDF"
              className="w-full h-[65dvh] rounded-card border border-line"
            />
            <div className="flex justify-end gap-2">
              <a
                href={previewUrl}
                download={`site-visit-report-${context.appRef}.pdf`}
                className="inline-flex min-h-[44px] items-center rounded-card border border-line px-4 text-14 font-medium text-ink hover:bg-bg"
              >
                Download PDF
              </a>
              <Button onClick={() => setPreviewOpen(false)}>Close</Button>
            </div>
          </div>
        )}
      </SheetModal>
    </AppShell>
  );
}
