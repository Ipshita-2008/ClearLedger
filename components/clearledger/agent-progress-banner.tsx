'use client'

import { Check, Loader2 } from 'lucide-react'

const steps = [
  'Parsed HDFC/ICICI bank CSV',
  'Fuzzy-matched 8 buyer names',
  'Detected lump-sum split FDRLR32024121288',
  'Flagged 1%–10% TDS deductions',
  'Drafted 3 WhatsApp/Email follow-ups',
]

export function AgentProgressBanner({ currentStep }: { currentStep: number }) {
  return (
    <section
      aria-label="Agent reconciliation progress"
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ClearLedger agent is reconciling
        <span className="ml-auto font-mono text-xs font-normal text-muted-foreground tabular-nums">{currentStep + 1}/5</span>
      </div>
      <ol className="grid gap-2 sm:grid-cols-5">
        {steps.map((step, index) => (
          <li
            key={step}
            className={index === currentStep ? 'flex items-start gap-2 text-xs font-medium text-foreground' : index < currentStep ? 'flex items-start gap-2 text-xs text-muted-foreground' : 'flex items-start gap-2 text-xs text-muted-foreground/70'}
          >
            <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
              {index < currentStep ? <Check className="size-3.5 text-emerald-700" aria-hidden="true" /> : index === currentStep ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <span className="size-1.5 rounded-full bg-border" aria-hidden="true" />}
            </span>
            <span className="leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
