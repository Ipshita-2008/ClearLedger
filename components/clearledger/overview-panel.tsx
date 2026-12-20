'use client'

import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Pie, PieChart, XAxis, YAxis } from 'recharts'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { formatINR, isAtRisk, type Invoice, type ReconResult } from '@/lib/invoices'
import { KpiCards } from './kpi-cards'

type OverviewPanelProps = {
  invoices: Invoice[]
  result: ReconResult | null
  totals: {
    totalReconciled: number
    reconciledCount: number
    cashAtRisk: number
    flaggedCount: number
    tdsWithheld: number
  }
}

const outcomeRows = [
  { key: 'matched', label: 'Matched', color: 'var(--chart-1)' },
  { key: 'tds', label: 'TDS deducted', color: 'var(--chart-2)' },
  { key: 'short-paid', label: 'Short-paid', color: 'var(--chart-3)' },
  { key: 'missing', label: 'Missing', color: 'var(--chart-4)' },
] as const

const outcomeConfig = {
  matched: { label: 'Matched', color: 'var(--chart-1)' },
  tds: { label: 'TDS deducted', color: 'var(--chart-2)' },
  'short-paid': { label: 'Short-paid', color: 'var(--chart-3)' },
  missing: { label: 'Missing', color: 'var(--chart-4)' },
} satisfies ChartConfig

const weeklyConfig = {
  recovered: { label: 'Cash recovered', color: 'var(--chart-1)' },
  atRisk: { label: 'Cash at risk', color: 'var(--chart-3)' },
} satisfies ChartConfig

export function OverviewPanel({ invoices, result, totals }: OverviewPanelProps) {
  const outcomeData = useMemo(
    () =>
      outcomeRows.map((row) => ({
        ...row,
        fill: row.color,
        value: invoices
          .filter((invoice) => invoice.status === row.key)
          .reduce((sum, invoice) => sum + invoice.invoiced, 0),
        count: invoices.filter((invoice) => invoice.status === row.key).length,
      })),
    [invoices],
  )

  const weeklyData = useMemo(() => {
    const buckets = Array.from({ length: 5 }, (_, index) => ({
      week: `Week ${index + 1}`,
      recovered: 0,
      atRisk: 0,
    }))
    for (const invoice of invoices) {
      const week = Math.min(5, Math.max(1, Math.ceil(dueDay(invoice.dueDate) / 7)))
      const bucket = buckets[week - 1]
      bucket.recovered += invoice.received
      if (isAtRisk(invoice)) bucket.atRisk += Math.max(0, invoice.invoiced - invoice.received)
    }
    return buckets
  }, [invoices])

  const invoiceValue = outcomeData.reduce((sum, row) => sum + row.value, 0)

  return (
    <div className="flex flex-col gap-5">
      <KpiCards
        hasResult={result !== null}
        {...totals}
        processingSeconds={result?.processingSeconds ?? 0}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Reconciliation outcomes</CardTitle>
            <CardDescription>Invoice value by status</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(160px,0.8fr)] sm:items-center">
            <div className="relative min-w-0">
              {invoices.length > 0 ? (
                <ChartContainer config={outcomeConfig} className="h-56 min-h-56">
                  <PieChart>
                    <ChartTooltip
                      content={<ChartTooltipContent valueFormatter={(value) => formatINR(Number(value))} />}
                    />
                    <Pie
                      data={outcomeData.filter((row) => row.value > 0)}
                      dataKey="value"
                      nameKey="label"
                      innerRadius={62}
                      outerRadius={88}
                      paddingAngle={3}
                      stroke="var(--color-card)"
                      strokeWidth={3}
                    />
                  </PieChart>
                </ChartContainer>
              ) : (
                <EmptyChart>Run a reconciliation to see invoice outcomes.</EmptyChart>
              )}
            </div>
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Invoice value in view</p>
                <p className="text-xl font-semibold tracking-tight tabular-nums">
                  {result ? formatINR(invoiceValue) : '—'}
                </p>
              </div>
              <ul className="flex flex-col gap-2.5">
                {outcomeData.map((row) => (
                  <li key={row.key} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} aria-hidden="true" />
                      <span className="truncate">{row.label}</span>
                    </span>
                    <span className="shrink-0 text-right font-medium text-foreground tabular-nums">
                      {result ? formatINR(row.value) : '—'}
                      <span className="ml-1.5 font-normal text-muted-foreground">{result ? `· ${row.count}` : ''}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Weekly cash recovered vs. at risk</CardTitle>
            <CardDescription>Amounts grouped by invoice due week</CardDescription>
          </CardHeader>
          <CardContent>
            {invoices.length > 0 ? (
              <ChartContainer config={weeklyConfig} className="h-64 min-h-64">
                <BarChart accessibilityLayer data={weeklyData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tickFormatter={formatAxisINR}
                  />
                  <ChartTooltip
                    content={<ChartTooltipContent valueFormatter={(value) => formatINR(Number(value))} />}
                  />
                  <Bar dataKey="recovered" fill="var(--color-recovered)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="atRisk" fill="var(--color-atRisk)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <EmptyChart>Run a reconciliation to see weekly cash movement.</EmptyChart>
            )}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
              <Legend color="var(--chart-1)" label="Cash recovered" />
              <Legend color="var(--chart-3)" label="Cash at risk" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function dueDay(dueDate: string) {
  const match = dueDate.match(/^(\d{1,2})\s+[A-Za-z]{3}\s+\d{4}$/)
  return match ? Number(match[1]) : 1
}

function formatAxisINR(value: number) {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`
  if (value >= 1000) return `₹${Math.round(value / 1000)}k`
  return `₹${value}`
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
      {label}
    </span>
  )
}

function EmptyChart({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-56 items-center justify-center rounded-lg border border-dashed bg-muted/30 px-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}
