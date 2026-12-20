'use client'

import { useMemo, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { AgentActivityLog } from './agent-activity-log'
import { AgentProgressBanner } from './agent-progress-banner'
import { AppSidebar, type DashboardView } from './app-sidebar'
import { FollowUpsQueue } from './follow-ups-queue'
import { KpiCards } from './kpi-cards'
import { OverviewPanel } from './overview-panel'
import { ReconciliationEngine } from './reconciliation-engine'
import { TdsVault } from './tds-vault'
import { FollowUpSheet } from './follow-up-sheet'
import { TopBar } from './top-bar'
import { formatINR, isAtRisk, variance, type Invoice, type ReconResult } from '@/lib/invoices'

type RunMode = 'sample' | 'upload'

const PROGRESS_STEP_COUNT = 5
const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Kolkata',
})

const viewDetails: Record<DashboardView, { title: string; description: string }> = {
  overview: {
    title: 'Overview',
    description: 'A clear view of reconciled cash, deductions, and receivables at risk.',
  },
  engine: {
    title: 'Reconciliation Engine',
    description: 'Match bank credits to invoices and review every diagnosis.',
  },
  tds: {
    title: 'TDS & Form 16A Vault',
    description: 'Review withholding deductions and prepare certificate requests.',
  },
  activity: {
    title: 'AI Agent Activity Log',
    description: 'Follow the reconciliation steps from statement parsing to buyer follow-ups.',
  },
  followups: {
    title: 'Follow-ups Queue',
    description: 'Copy a ready-to-send WhatsApp or email draft for each open balance.',
  },
}

async function requestReconciliation(mode: RunMode, files: File[] = []): Promise<ReconResult> {
  const body = new FormData()
  body.set('mode', mode)
  for (const file of files) body.append('files', file)

  const response = await fetch('/api/reconcile', { method: 'POST', body })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error ?? `Reconciliation failed (${response.status}).`)
  return data as ReconResult
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds))
}

export function Dashboard() {
  const [activeView, setActiveView] = useState<DashboardView>('overview')
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null)
  const [runningMode, setRunningMode] = useState<RunMode | null>(null)
  const [agentProgressStep, setAgentProgressStep] = useState<number | null>(null)
  const [result, setResult] = useState<ReconResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([])
  const [draftedForm16a, setDraftedForm16a] = useState<Record<string, boolean>>({})

  const invoices = useMemo(() => result?.invoices ?? [], [result])
  const tdsCount = invoices.filter((invoice) => invoice.status === 'tds').length
  const followUpCount = invoices.filter(isAtRisk).length
  const draftedIds = useMemo(
    () => new Set(Object.entries(draftedForm16a).filter(([, drafted]) => drafted).map(([id]) => id)),
    [draftedForm16a],
  )

  const totals = useMemo(() => {
    const paid = invoices.filter((invoice) => invoice.received > 0)
    const atRisk = invoices.filter(isAtRisk)
    return {
      totalReconciled: paid.reduce((sum, invoice) => sum + invoice.received, 0),
      reconciledCount: paid.length,
      cashAtRisk: atRisk.reduce((sum, invoice) => sum + Math.max(0, -variance(invoice)), 0),
      flaggedCount: atRisk.length,
      tdsWithheld: invoices
        .filter((invoice) => invoice.status === 'tds')
        .reduce((sum, invoice) => sum + Math.max(0, -variance(invoice)), 0),
    }
  }, [invoices])

  async function run(mode: RunMode, files: File[] = []) {
    setRunningMode(mode)
    setError(null)
    if (mode === 'upload') setUploadedFiles(files.map((file) => file.name))

    try {
      const request = requestReconciliation(mode, files)
      const animate = mode === 'sample'
        ? (async () => {
            for (let step = 0; step < PROGRESS_STEP_COUNT; step += 1) {
              setAgentProgressStep(step)
              await wait(300)
            }
          })()
        : Promise.resolve()
      const [next] = await Promise.all([request, animate])
      setResult(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Reconciliation failed.')
    } finally {
      setRunningMode(null)
      setAgentProgressStep(null)
    }
  }

  function openDraft(invoice: Invoice) {
    if (invoice.status === 'tds') {
      setDraftedForm16a((previous) => ({ ...previous, [invoice.id]: true }))
    }
    setActiveInvoice(invoice)
  }

  const activeDetails = viewDetails[activeView]

  return (
    <div className="min-h-dvh bg-background">
      <AppSidebar
        activeView={activeView}
        onViewChange={setActiveView}
        tdsCount={tdsCount}
        followUpCount={followUpCount}
      />
      <div className="min-h-dvh lg:pl-64">
        <TopBar
          runningMode={runningMode}
          uploadedFiles={uploadedFiles}
          onRunSample={() => run('sample')}
          onUpload={(files) => run('upload', files)}
        />
        <main className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 py-6 pb-24 md:px-6 lg:pb-8">
          <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight text-balance">{activeDetails.title}</h1>
              <p className="text-sm text-muted-foreground text-pretty">{activeDetails.description}</p>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
              {runningMode
                ? 'Agent is working…'
                : result
                  ? `${result.statementLabel} · Last run ${timeFormatter.format(new Date(result.ranAt))} IST`
                  : 'No reconciliation run yet'}
            </p>
          </header>

          {agentProgressStep !== null && <AgentProgressBanner currentStep={agentProgressStep} />}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="text-pretty">{error}</span>
            </div>
          )}

          {activeView === 'overview' && <OverviewPanel invoices={invoices} result={result} totals={totals} />}
          {activeView === 'engine' && (
            <ReconciliationEngine
              invoices={invoices}
              unappliedCredits={result?.unappliedCredits ?? []}
              hasResult={result !== null}
              isRunning={runningMode !== null}
              onDraftFollowUp={openDraft}
            />
          )}
          {activeView === 'tds' && <TdsVault invoices={invoices} draftedIds={draftedIds} onDraftRequest={openDraft} />}
          {activeView === 'activity' && (
            <AgentActivityLog result={result} progressStep={agentProgressStep} isRunning={runningMode !== null} />
          )}
          {activeView === 'followups' && <FollowUpsQueue invoices={invoices} />}

          {activeView === 'overview' && result && (
            <section className="rounded-lg border border-l-4 border-l-slate-400 bg-slate-100/80 px-4 py-3 text-xs text-foreground">
              <span className="font-medium">Latest run:</span>{' '}
              {result.creditsParsed} bank credits checked against {invoices.length} invoices · {formatINR(totals.cashAtRisk)} currently at risk
            </section>
          )}
        </main>
      </div>
      <FollowUpSheet
        invoice={activeInvoice}
        onOpenChange={(open) => {
          if (!open) setActiveInvoice(null)
        }}
      />
    </div>
  )
}
