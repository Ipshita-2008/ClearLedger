import { formatINR } from '@/lib/invoices'

type KpiCardsProps = {
  hasResult: boolean
  totalReconciled: number
  reconciledCount: number
  cashAtRisk: number
  flaggedCount: number
  tdsWithheld: number
  processingSeconds: number
}

export function KpiCards({
  hasResult,
  totalReconciled,
  reconciledCount,
  cashAtRisk,
  flaggedCount,
  tdsWithheld,
  processingSeconds,
}: KpiCardsProps) {
  const placeholder = <span className="text-muted-foreground">—</span>

  return (
    <section aria-label="Reconciliation summary" className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <Kpi
        label="Total Reconciled"
        value={hasResult ? formatINR(totalReconciled) : placeholder}
        detail={
          hasResult
            ? `${reconciledCount} invoices paid${tdsWithheld > 0 ? ` · ${formatINR(tdsWithheld)} TDS withheld` : ''}`
            : 'Run a reconciliation to see applied credits'
        }
      />
      <Kpi
        label="Cash at Risk"
        value={hasResult ? formatINR(cashAtRisk) : placeholder}
        valueClassName={hasResult ? 'text-danger' : undefined}
        detail={
          hasResult ? (
            <>
              <span className="font-medium text-warning">
                {flaggedCount} {flaggedCount === 1 ? 'invoice' : 'invoices'}
              </span>{' '}
              short-paid or unmatched
            </>
          ) : (
            'Unapproved deductions and missing payments'
          )
        }
      />
      <Kpi
        label="Processing Time"
        value={
          hasResult ? (
            <>
              {processingSeconds.toFixed(1)}
              <span className="ml-1 text-base font-medium text-muted-foreground">sec</span>
            </>
          ) : (
            placeholder
          )
        }
        detail="vs ~4.5 hrs manual matching in Excel"
      />
    </section>
  )
}

function Kpi({
  label,
  value,
  detail,
  valueClassName,
}: {
  label: string
  value: React.ReactNode
  detail: React.ReactNode
  valueClassName?: string
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border bg-card px-5 py-4">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span
        className={`text-2xl font-semibold tracking-tight tabular-nums ${valueClassName ?? 'text-foreground'}`}
      >
        {value}
      </span>
      <span className="text-xs leading-relaxed text-muted-foreground">{detail}</span>
    </div>
  )
}
