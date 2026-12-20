'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatINR, type Invoice, type ReconStatus, type UnappliedCredit } from '@/lib/invoices'
import { ReconciliationTable } from './reconciliation-table'

type Filter = 'all' | ReconStatus

const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'matched', label: 'Matched' },
  { value: 'tds', label: 'TDS' },
  { value: 'short-paid', label: 'Short-Paid' },
  { value: 'missing', label: 'Missing' },
]

type ReconciliationEngineProps = {
  invoices: Invoice[]
  unappliedCredits: UnappliedCredit[]
  isRunning: boolean
  hasResult: boolean
  onDraftFollowUp: (invoice: Invoice) => void
}

export function ReconciliationEngine({
  invoices,
  unappliedCredits,
  isRunning,
  hasResult,
  onDraftFollowUp,
}: ReconciliationEngineProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: invoices.length, matched: 0, tds: 0, 'short-paid': 0, missing: 0 }
    for (const invoice of invoices) result[invoice.status] += 1
    return result
  }, [invoices])

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return invoices.filter((invoice) => {
      if (filter !== 'all' && invoice.status !== filter) return false
      if (!needle) return true
      return [invoice.invoiceNo, invoice.buyer, invoice.payerName, ...invoice.bankRefs].some((field) => field.toLowerCase().includes(needle))
    })
  }, [invoices, filter, query])

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="ledger-heading" className="flex flex-col gap-3">
        <h2 id="ledger-heading" className="sr-only">Reconciliation ledger</h2>
        <div className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between">
          <div className="-mb-px overflow-x-auto">
            <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
              <TabsList variant="line" className="h-10 gap-4 p-0">
                {filters.map((item) => (
                  <TabsTrigger key={item.value} value={item.value} className="flex-none px-0 text-[13px]">
                    {item.label}<span className="text-muted-foreground tabular-nums">({counts[item.value]})</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <div className="relative mb-2 w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search invoice, buyer, or bank ref"
              aria-label="Search invoices"
              className="h-8 bg-card pl-8 text-[13px]"
            />
          </div>
        </div>
        <div className={isRunning ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
          <ReconciliationTable
            rows={rows}
            emptyMessage={hasResult ? 'No invoices match this filter.' : isRunning ? 'Matching bank credits to invoices…' : 'No reconciliation yet. Run the sample or upload a bank statement to begin.'}
            onDraftFollowUp={onDraftFollowUp}
          />
        </div>
      </section>

      {unappliedCredits.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border border-l-4 border-l-slate-400 bg-slate-100/80 px-4 py-3">
          <h2 className="text-xs font-medium text-foreground">
            Unapplied credits ({unappliedCredits.length}) <span className="font-normal text-muted-foreground">— no matching open invoice</span>
          </h2>
          <ul className="flex flex-col gap-2 text-[13px]">
            {unappliedCredits.map((credit) => (
              <li key={`${credit.reference}-${credit.amount}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="min-w-0 text-pretty">
                  <span className="text-muted-foreground">{credit.date}</span> {credit.narration}{' '}
                  <span className="font-mono text-xs text-muted-foreground">{credit.reference}</span>
                </span>
                <span className="font-medium tabular-nums">{formatINR(credit.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
