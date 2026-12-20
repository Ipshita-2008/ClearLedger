'use client'

import * as React from 'react'
import { ResponsiveContainer, Tooltip } from 'recharts'
import { cn } from '@/lib/utils'

export type ChartConfig = Record<string, { label?: string; color: string }>

type ChartContextValue = { config: ChartConfig }
const ChartContext = React.createContext<ChartContextValue | null>(null)

function useChart() {
  const context = React.useContext(ChartContext)
  if (!context) throw new Error('ChartTooltipContent must be used inside ChartContainer.')
  return context
}

export function ChartContainer({
  config,
  className,
  children,
  initialDimension = { width: 320, height: 200 },
  ...props
}: React.ComponentProps<'div'> & {
  config: ChartConfig
  children: React.ReactNode
  initialDimension?: { width: number; height: number }
}) {
  const chartId = `chart-${React.useId().replaceAll(':', '')}`
  const variables = Object.fromEntries(
    Object.entries(config).map(([key, item]) => [`--color-${key}`, item.color]),
  ) as React.CSSProperties

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-chart={chartId}
        className={cn(
          'relative flex min-w-0 w-full items-center justify-center text-xs [&_.recharts-layer]:outline-hidden [&_.recharts-surface]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border/60',
          className,
        )}
        style={{ ...variables, ...props.style }}
        {...props}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={0}
          initialDimension={initialDimension}
        >
          {children}
        </ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

export const ChartTooltip = Tooltip

type TooltipItem = {
  dataKey?: string | number
  name?: string | number
  value?: string | number | null
  color?: string
  payload?: { fill?: string }
}

type ChartTooltipContentProps = {
  active?: boolean
  payload?: TooltipItem[]
  label?: React.ReactNode
  className?: string
  valueFormatter?: (value: string | number) => string
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  valueFormatter,
}: ChartTooltipContentProps) {
  const { config } = useChart()
  if (!active || !payload?.length) return null

  return (
    <div className={cn('grid min-w-36 gap-1.5 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-lg', className)}>
      {label !== undefined && <p className="font-medium">{label}</p>}
      {payload.map((item, index) => {
        const key = String(item.dataKey ?? item.name ?? '')
        const itemConfig = config[key]
        const color = item.payload?.fill ?? item.color ?? itemConfig?.color
        const value = item.value
        return (
          <div key={`${key}-${index}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-muted-foreground">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />
              {item.name ?? itemConfig?.label ?? key}
            </span>
            <span className="font-mono font-medium tabular-nums">
              {value == null ? '—' : valueFormatter ? valueFormatter(value) : String(value)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
