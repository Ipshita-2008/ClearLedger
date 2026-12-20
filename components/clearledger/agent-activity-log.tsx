'use client'

import { Check, Circle, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Invoice, ReconResult } from '@/lib/invoices'

type AgentActivityLogProps = {
  result: ReconResult | null
  progressStep: number | null
  isRunning: boolean
}

const sampleSteps = [
  'Parsed HDFC/ICICI bank CSV',
  'Fuzzy-matched 8 buyer names',
  'Detected lump-sum split FDRLR32024121288',
  'Flagged 1%–10% TDS deductions',
  'Drafted 3 WhatsApp/Email follow-ups',
]

export function AgentActivityLog({ result, progressStep, isRunning }: AgentActivityLogProps) {
  const steps = result ? getActivitySteps(result) : sampleSteps
  const hasActivity = result !== null || progressStep !== null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Agent run trace</CardTitle>
        <CardDescription>
          {result
            ? `${result.statementLabel} · ${result.creditsParsed} bank credits · ${new Date(result.ranAt).toLocaleString('en-IN')}`
            : 'Run a sample reconciliation to watch the agent parse, match, and prepare next steps.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!hasActivity ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 px-6 text-center">
            <Loader2 className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">Waiting for the next run</p>
            <p className="max-w-sm text-sm text-muted-foreground">The activity trace will appear here as soon as reconciliation starts.</p>
          </div>
        ) : (
          <ol className="flex flex-col">
            {steps.map((step, index) => {
              const current = progressStep === index
              const complete = result !== null || (progressStep !== null && index < progressStep)
              return (
                <li key={`${index}-${step}`} className="relative flex min-h-16 gap-4 pb-4 last:pb-0">
                  {index < steps.length - 1 && <span className="absolute top-7 left-3 h-full w-px bg-border" aria-hidden="true" />}
                  <span className="relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border bg-card">
                    {complete ? (
                      <Check className="size-3.5 text-emerald-700" aria-hidden="true" />
                    ) : current ? (
                      <Loader2 className="size-3.5 animate-spin text-foreground" aria-hidden="true" />
                    ) : (
                      <Circle className="size-2.5 text-muted-foreground" aria-hidden="true" />
                    )}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
                    <p className={current ? 'text-sm font-medium text-foreground' : complete ? 'text-sm text-foreground' : 'text-sm text-muted-foreground'}>
                      {step}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {complete ? 'Completed' : current ? 'In progress' : 'Queued'}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {isRunning && progressStep !== null ? `Agent step ${progressStep + 1} of ${steps.length}: ${steps[progressStep]}` : result ? 'Reconciliation run complete.' : ''}
        </p>
      </CardContent>
    </Card>
  )
}

function getActivitySteps(result: ReconResult) {
  if (result.source === 'sample') return sampleSteps
  const paid = result.invoices.filter((invoice) => invoice.received > 0).length
  const lumpSum = result.invoices.find((invoice) => invoice.isLumpSum)
  const rates = [...new Set(result.invoices.filter((invoice) => invoice.status === 'tds').map((invoice) => invoice.tdsRate))].sort((a, b) => a - b)
  const followUps = result.invoices.filter((invoice) => invoice.status === 'short-paid' || invoice.status === 'missing').length
  return [
    `Parsed ${result.statementLabel}`,
    `Fuzzy-matched ${paid} paid invoice ${paid === 1 ? 'record' : 'records'}`,
    lumpSum ? `Detected lump-sum split ${lumpSum.bankRefs[0] ?? ''}` : 'Checked bank credits for lump-sum splits',
    rates.length ? `Flagged ${rates.map((rate) => `${rate}%`).join(', ')} TDS deductions` : 'Checked invoices for TDS deductions',
    `Drafted ${followUps} WhatsApp/Email follow-ups`,
  ]
}
