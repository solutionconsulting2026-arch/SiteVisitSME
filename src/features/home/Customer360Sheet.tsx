import { Building2, Layers, ShieldAlert, TrendingUp } from 'lucide-react';
import type { SiteVisitContext } from '../../types/sv';
import { formatDisplayDate, formatRM } from '../../lib/format';
import { Badge } from '../../components/Badge';
import { SheetModal } from '../../components/SheetModal';

export function Customer360Content({ context }: { context: SiteVisitContext }) {
  return (
    <div className="space-y-4 text-14">
      {/* AIP Terms */}
      <div className="rounded-card border border-line bg-bg p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-12 font-semibold text-muted uppercase tracking-wide">
            AIP Terms
          </span>
          <Badge tone={context.customerType === 'ETB' ? 'primary' : 'neutral'}>
            {context.customerType}
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-12 text-muted">Amount</p>
            <p className="font-bold text-ink tabular-nums">{formatRM(context.aip.amount)}</p>
          </div>
          <div>
            <p className="text-12 text-muted">Tenure &amp; Rate</p>
            <p className="font-semibold text-ink tabular-nums">
              {context.aip.tenureMonths} mo @ {context.aip.ratePct}%
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-12 text-muted">
              Valid until {formatDisplayDate(context.aip.validUntil)} · Purpose:{' '}
              {context.financingPurpose}
            </p>
          </div>
        </div>
      </div>

      {/* Key Perfios Ratios */}
      <div className="rounded-card border border-line bg-surface p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-12 font-semibold text-muted uppercase tracking-wide">
          <TrendingUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>Perfios Financial Ratios</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-bg p-2">
            <p className="text-12 text-muted">DSR</p>
            <p className="font-bold text-ink tabular-nums">{context.perfios.dsr.toFixed(1)}%</p>
          </div>
          <div className="rounded-lg bg-bg p-2">
            <p className="text-12 text-muted">DSCR</p>
            <p className="font-bold text-success tabular-nums">{context.perfios.dscr.toFixed(2)}x</p>
          </div>
          <div className="rounded-lg bg-bg p-2">
            <p className="text-12 text-muted">Avg EOD</p>
            <p className="font-bold text-ink tabular-nums">{formatRM(context.perfios.avgEod)}</p>
          </div>
        </div>
      </div>

      {/* ETB vs NTB */}
      {context.customerType === 'ETB' && context.customer360 ? (
        <div className="rounded-card border border-line bg-surface p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-12 font-semibold text-muted uppercase tracking-wide">
              <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Group Exposure</span>
            </div>
            <span className="text-12 text-muted">Since {context.customer360.since}</span>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-16 font-bold text-ink tabular-nums">
              {formatRM(context.customer360.groupExposure)}
            </span>
            <span className="text-12 text-muted tabular-nums">
              of {formatRM(context.customer360.groupLimit)} limit
            </span>
          </div>

          <div className="space-y-2 border-t border-line pt-2.5">
            <p className="text-12 font-semibold text-muted">Existing facilities &amp; conduct</p>
            {context.customer360.facilities.map((fac, idx) => (
              <div key={idx} className="rounded-lg bg-bg p-2.5 text-12 space-y-0.5">
                <p className="font-semibold text-ink">{fac.name}</p>
                <p className="text-muted tabular-nums">
                  Outst: {formatRM(fac.outstanding)} / {formatRM(fac.limit)}
                </p>
                <p className="text-success font-medium">{fac.conduct}</p>
              </div>
            ))}
          </div>

          {context.covenants && context.covenants.length > 0 && (
            <div className="space-y-1.5 border-t border-line pt-2.5">
              <p className="text-12 font-semibold text-muted flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Existing covenants ({context.covenants.length})</span>
              </p>
              <ul className="space-y-1 text-12 text-ink list-disc pl-4">
                {context.covenants.map((c) => (
                  <li key={c.id}>{c.text}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-card border border-line bg-surface p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-12 font-semibold text-muted uppercase tracking-wide">
            <ShieldAlert className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>NTB CTOS / CCRIS Summary</span>
          </div>
          <p className="text-12 text-ink">
            No adverse legal suits or wound-up notices. CCRIS conducts show 0 months in arrears across directors.
          </p>
          <p className="text-12 text-muted tabular-nums">
            Declared turnover: {formatRM(context.declared.turnover)} · {context.declared.employees} staff
          </p>
        </div>
      )}
    </div>
  );
}

interface Customer360SheetProps {
  open: boolean;
  onClose: () => void;
  context: SiteVisitContext;
}

export function Customer360Sheet({ open, onClose, context }: Customer360SheetProps) {
  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title="Customer 360 Snapshot"
      description={`${context.companyName} · ${context.appRef}`}
    >
      <Customer360Content context={context} />
    </SheetModal>
  );
}
