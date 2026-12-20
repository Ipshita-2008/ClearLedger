'use client'

import {
  Activity,
  Files,
  LayoutDashboard,
  ListChecks,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export type DashboardView = 'overview' | 'engine' | 'tds' | 'activity' | 'followups'

type AppSidebarProps = {
  activeView: DashboardView
  onViewChange: (view: DashboardView) => void
  tdsCount: number
  followUpCount: number
}

const navigation: { id: DashboardView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'engine', label: 'Reconciliation Engine', icon: ListChecks },
  { id: 'tds', label: 'TDS & Form 16A Vault', icon: ShieldCheck },
  { id: 'activity', label: 'AI Agent Activity Log', icon: Activity },
  { id: 'followups', label: 'Follow-ups Queue', icon: Send },
]

export function AppSidebar({ activeView, onViewChange, tdsCount, followUpCount }: AppSidebarProps) {
  const countFor = (view: DashboardView) => {
    if (view === 'tds') return tdsCount
    if (view === 'followups') return followUpCount
    return undefined
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-card lg:flex">
        <div className="flex h-16 items-center gap-3 border-b px-5">
          <LedgerMark />
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight">ClearLedger</span>
            <span className="text-[11px] text-muted-foreground">Receivables workspace</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Workspace
          </p>
          {navigation.map((item) => {
            const Icon = item.icon
            const active = activeView === item.id
            const count = countFor(item.id)
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onViewChange(item.id)}
                className={cn(
                  'flex min-h-10 items-center gap-3 rounded-lg px-3 text-left text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {count !== undefined && count > 0 && (
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] tabular-nums', active ? 'bg-primary-foreground/15 text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="border-t px-5 py-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-600" aria-hidden="true" />
            Agent ready for a statement
          </div>
        </div>
      </aside>

      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {navigation.map((item) => {
          const Icon = item.icon
          const active = activeView === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onViewChange(item.id)}
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-[10px] leading-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                active ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              <span className="max-w-full truncate px-0.5">{item.id === 'engine' ? 'Engine' : item.id === 'tds' ? 'TDS Vault' : item.id === 'activity' ? 'Activity' : item.id === 'followups' ? 'Follow-ups' : 'Overview'}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}

function LedgerMark() {
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 grid-cols-2 gap-0.5 rounded-md bg-primary p-1.5">
      <span className="rounded-[1px] bg-primary-foreground" />
      <span className="rounded-[1px] bg-primary-foreground/40" />
      <span className="rounded-[1px] bg-primary-foreground/40" />
      <span className="rounded-[1px] bg-primary-foreground" />
    </span>
  )
}
