import type { ReconStatus } from '@/lib/invoices'
import { cn } from '@/lib/utils'

const statusConfig: Record<ReconStatus, { label: string; className: string; dot: string }> = {
  matched: {
    label: 'Matched',
    className: 'bg-success-soft text-success border-success/15',
    dot: 'bg-success',
  },
  tds: {
    label: 'TDS',
    className: 'bg-muted text-foreground border-border',
    dot: 'bg-muted-foreground',
  },
  'short-paid': {
    label: 'Short-Paid',
    className: 'bg-warning-soft text-warning border-warning/15',
    dot: 'bg-warning',
  },
  missing: {
    label: 'Missing',
    className: 'bg-danger-soft text-danger border-danger/15',
    dot: 'bg-danger',
  },
}

export function StatusBadge({ status, tdsRate }: { status: ReconStatus; tdsRate?: number }) {
  const config = statusConfig[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        config.className,
      )}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', config.dot)} />
      {status === 'tds' && tdsRate ? `TDS ${tdsRate}%` : config.label}
    </span>
  )
}
