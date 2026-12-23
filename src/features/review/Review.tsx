import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Send,
} from 'lucide-react';
import { formatDisplayDateTime } from '../../lib/format';
import { generateSiteVisitPdfBlob } from '../../lib/pdf/ReportDocument';
import { canSubmit, flqResult } from '../../lib/svRules';
import { processSubmissionQueue } from '../../store/queue';
import { getCrmSync, getLeadId } from '../../lib/crmLead';
import { useVisitStore } from '../../store/visitStore';
import type { SectionId } from '../../types/sv';
import { AppShell } from '../../app/AppShell';
import { Button } from '../../components/Button';
import { SheetModal } from '../../components/SheetModal';
import { StickyBar } from '../../components/StickyBar';

const SECTION_PATH: Record<SectionId, string> = {
  details: '/sv/locations',
  locations: '/sv/locations',
  photos: '/sv/photos',
  flq: '/sv/flq',
  queries: '/sv/queries',
  ai: '/sv/ai',
  recommend: '/sv/review',
  review: '/sv/review',
};

export function Review() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const submissionSuccess = useVisitStore((s) => s.submissionSuccess);
  const clearAllLocalData = useVisitStore((s) => s.clearAllLocalData);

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
                CRM lead <strong>#{crmSync.leadId}</strong>:{' '}
                {crmSync.uploaded.includes('report') ? 'Site Visit Report (PDF) and ' : ''}
                {crmSync.uploaded.filter((k) => k.startsWith('photo:')).length} photo(s) uploaded;
                status set to <strong>{crmSync.statusReached || 'Site Visit Completed'}</strong>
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
    await processSubmissionQueue();
    setSubmitting(false);
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/ai')}>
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
          <h1 className="text-22 font-semibold text-ink">6. Review &amp; submit</h1>
          <p className="text-14 text-muted mt-0.5">
            Check each section, preview the Site Visit Report (PDF) and submit.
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
          <div data-testid="submission-status" className="rounded-card border border-warning/40 bg-warning-soft p-4 space-y-2">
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
          </div>

          <div className="divide-y divide-line text-14">
            {[
              {
                label: `1. Business & locations (${draft.locations.length})`,
                sub: draft.locations[0]?.address || 'No location added',
                to: '/sv/locations',
              },
              {
                label: `2. Site photos (${draft.photos.length})`,
                sub: `${draft.photos.filter((p) => p.annotatedBlobKey).length} annotated`,
                to: '/sv/photos',
              },
              { label: `3. FLQ: ${flq.status}`, sub: flq.reasons[0] || 'No red flags', to: '/sv/flq' },
              {
                label: context.property ? '4. Valuation & covenants' : '4. Covenants',
                sub: `${draft.covenants.filter((c) => c.status).length} of ${(context.covenants || []).length} covenant(s) confirmed`,
                to: '/sv/queries',
              },
              {
                label: `5. AI review${draft.aiReview ? `: ${draft.aiReview.score}/100` : ''}`,
                sub: draft.aiReview?.headline || 'Not generated yet',
                to: '/sv/ai',
              },
            ].map((row) => (
              <div key={row.to} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{row.label}</p>
                  <p className="text-12 text-muted truncate">{row.sub}</p>
                </div>
                <Link to={row.to} className="text-12 font-semibold text-primary hover:underline shrink-0">
                  Edit
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <Button variant="outline" loading={buildingPdf} onClick={handlePreviewPdf}>
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            Generate report preview (PDF)
          </Button>

          <div className="hidden sm:flex items-center gap-2">
            <Button variant="ghost" onClick={() => navigate('/sv/ai')}>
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
