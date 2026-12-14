import { AlertTriangle, CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import type { AiCheckStatus, PhotoAiCheck } from '../../types/sv';
import { Badge, type BadgeTone } from '../../components/Badge';

export const VERDICT_TONE: Record<PhotoAiCheck['verdict'], BadgeTone> = {
  PASS: 'success',
  REVIEW: 'warning',
  RETAKE: 'danger',
};

export const VERDICT_LABEL: Record<PhotoAiCheck['verdict'], string> = {
  PASS: 'AI pass',
  REVIEW: 'AI review',
  RETAKE: 'Retake',
};

export function AiVerdictBadge({ ai, pending }: { ai?: PhotoAiCheck; pending?: boolean }) {
  if (!ai) {
    return (
      <Badge tone="primary" className="animate-pulse">
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        {pending === false ? 'Not checked' : 'Checking…'}
      </Badge>
    );
  }
  return (
    <Badge tone={VERDICT_TONE[ai.verdict]}>
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      {VERDICT_LABEL[ai.verdict]} · {ai.score}
    </Badge>
  );
}

const ICON: Record<AiCheckStatus, JSX.Element> = {
  ok: <CheckCircle2 className="h-4 w-4 text-success shrink-0" aria-hidden="true" />,
  warn: <AlertTriangle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />,
  fail: <XCircle className="h-4 w-4 text-danger shrink-0" aria-hidden="true" />,
};

export function AiChecksList({ ai, compact }: { ai: PhotoAiCheck; compact?: boolean }) {
  const rows = compact ? ai.checks.filter((c) => c.status !== 'ok') : ai.checks;
  if (!rows.length) return null;
  return (
    <ul className="space-y-1.5">
      {rows.map((c) => (
        <li key={c.id} className="flex items-start gap-2 text-12 leading-snug">
          {ICON[c.status]}
          <span>
            <span className="font-semibold text-ink">{c.label}:</span>{' '}
            <span className="text-muted">{c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
