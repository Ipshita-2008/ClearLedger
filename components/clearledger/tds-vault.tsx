'use client'

import { FileCheck2, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatINR, type Invoice } from '@/lib/invoices'
import { StatusBadge } from './status-badge'

type TdsVaultProps = {
  invoices: Invoice[]
  draftedIds: Set<string>
  onDraftRequest: (invoice: Invoice) => void
}

export function TdsVault({ invoices, draftedIds, onDraftRequest }: TdsVaultProps) {
  const deductions = invoices.filter((invoice) => invoice.status === 'tds')
  const withheld = deductions.reduce((sum, invoice) => sum + Math.max(0, invoice.invoiced - invoice.received), 0)

  return (
    <div className="flex flex-col gap-5">
      <section className="grid gap-3 sm:grid-cols-2">
        <Summary label="Certificates to request" value={String(deductions.length)} detail="Invoices with 1%, 2%, or 10% TDS" />
        <Summary label="TDS withheld" value={formatINR(withheld)} detail="Total deduction across matched invoices" />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>TDS deductions</CardTitle>
          <CardDescription>Form 16A drafts are tracked here; opening a draft does not send a request.</CardDescription>
        </CardHeader>
        <CardContent>
          {deductions.length === 0 ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 px-6 text-center">
              <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">No TDS deductions yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">Run a reconciliation to identify withheld tax and prepare Form 16A requests.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table className="text-[13px]">
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead>Invoice / buyer</TableHead>
                    <TableHead>Deduction</TableHead>
                    <TableHead className="text-right">Withheld</TableHead>
                    <TableHead>Form 16A status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deductions.map((invoice) => (
                    <TableRow key={invoice.id} className="border-l-4 border-l-amber-500 bg-amber-50/80 hover:bg-amber-50/80">
                      <TableCell className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className="font-mono text-xs font-medium tabular-nums">{invoice.invoiceNo}</span>
                          <span className="text-muted-foreground">{invoice.buyer}</span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={invoice.status} tdsRate={invoice.tdsRate} />
                          <span className="text-xs text-muted-foreground">Due {invoice.dueDate}</span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatINR(Math.max(0, invoice.invoiced - invoice.received))}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge variant={draftedIds.has(invoice.id) ? 'secondary' : 'outline'}>
                          {draftedIds.has(invoice.id) ? 'Draft opened' : 'Not drafted'}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => onDraftRequest(invoice)}>
                          <FileCheck2 data-icon="inline-start" />
                          Draft request
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Summary({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">{detail}</span>
      </CardContent>
    </Card>
  )
}
