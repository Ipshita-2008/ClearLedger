import { ArrowUpRight } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatINR, needsFollowUp, variance, type Invoice } from '@/lib/invoices'
import { cn } from '@/lib/utils'
import { StatusBadge } from './status-badge'

type ReconciliationTableProps = {
  rows: Invoice[]
  emptyMessage: string
  onDraftFollowUp: (invoice: Invoice) => void
}

export function ReconciliationTable({ rows, emptyMessage, onDraftFollowUp }: ReconciliationTableProps) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <Th>Invoice #</Th>
            <Th>Buyer</Th>
            <Th>Bank Ref</Th>
            <Th className="text-right">Invoiced</Th>
            <Th className="text-right">Received</Th>
            <Th className="text-right">Variance</Th>
            <Th>Diagnosis</Th>
            <Th className="text-right">Action</Th>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={8} className="py-12 text-center whitespace-normal text-muted-foreground">
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((invoice) => {
              const diff = variance(invoice)
              return (
                <TableRow
                  key={invoice.id}
                  className={cn(
                    'text-foreground',
                    invoice.status === 'matched' && 'border-l-4 border-l-emerald-500 bg-emerald-50/70 hover:bg-emerald-50/70',
                    invoice.status === 'tds' && 'border-l-4 border-l-amber-500 bg-amber-50/80 hover:bg-amber-50/80',
                    (invoice.status === 'short-paid' || invoice.status === 'missing') && 'border-l-4 border-l-rose-500 bg-rose-50/80 hover:bg-rose-50/80',
                  )}
                >
                  <TableCell className="px-4 py-3 font-mono text-xs font-medium tabular-nums">
                    {invoice.invoiceNo}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">{invoice.buyer}</span>
                      <span className="text-xs text-muted-foreground">
                        {invoice.dueDate ? `Due ${invoice.dueDate}` : 'No due date'}
                        {invoice.payerName && invoice.payerName.toLowerCase() !== invoice.buyer.toLowerCase()
                          ? ` · as “${invoice.payerName}”`
                          : ''}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 font-mono text-xs tabular-nums text-muted-foreground">
                    {invoice.bankRefs.length > 0 ? (
                      <div className="flex flex-col items-start gap-1">
                        {invoice.bankRefs.map((ref) => (
                          <span key={ref}>{ref}</span>
                        ))}
                        {invoice.isLumpSum && (
                          <span className="rounded-sm border px-1 font-sans text-[11px] font-medium text-foreground">
                            Lump-sum
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-danger">— not found</span>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right tabular-nums">
                    {formatINR(invoice.invoiced)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right tabular-nums">
                    {formatINR(invoice.received)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'px-4 py-3 text-right font-medium tabular-nums',
                      (invoice.status === 'matched' || invoice.status === 'tds') && 'text-muted-foreground',
                      invoice.status === 'short-paid' && 'text-warning',
                      invoice.status === 'missing' && 'text-danger',
                    )}
                  >
                    {diff === 0 ? '—' : diff < 0 ? `−${formatINR(Math.abs(diff))}` : `+${formatINR(diff)}`}
                  </TableCell>
                  <TableCell className="min-w-72 max-w-md px-4 py-3 whitespace-normal">
                    <div className="flex items-start gap-2">
                      <StatusBadge status={invoice.status} tdsRate={invoice.tdsRate} />
                      <span className="leading-relaxed text-muted-foreground">{invoice.diagnosis}</span>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {needsFollowUp(invoice) ? (
                      <button
                        type="button"
                        onClick={() => onDraftFollowUp(invoice)}
                        className="inline-flex items-center gap-1 rounded-sm text-xs font-medium whitespace-nowrap text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {invoice.status === 'tds' ? 'Request 16A' : 'Draft Follow-Up'}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        <span className="sr-only">for {invoice.invoiceNo}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground/60" aria-label="No action needed">
                        —
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <TableHead
      className={cn(
        'h-9 px-4 text-[11px] font-medium tracking-wide text-muted-foreground uppercase',
        className,
      )}
    >
      {children}
    </TableHead>
  )
}
