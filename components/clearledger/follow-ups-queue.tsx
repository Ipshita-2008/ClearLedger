'use client'

import { useState } from 'react'
import { Check, Mail, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatINR, isAtRisk, variance, type Invoice } from '@/lib/invoices'
import { StatusBadge } from './status-badge'

type FollowUpsQueueProps = { invoices: Invoice[] }
type Channel = 'whatsapp' | 'email'

export function FollowUpsQueue({ invoices }: FollowUpsQueueProps) {
  const [copied, setCopied] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const queue = invoices.filter(isAtRisk)

  async function copyDraft(invoice: Invoice, channel: Channel) {
    const key = `${invoice.id}-${channel}`
    try {
      await navigator.clipboard.writeText(channel === 'whatsapp' ? invoice.whatsappDraft : invoice.emailDraft)
      setCopied(key)
      setCopyError(null)
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1800)
    } catch {
      setCopied(null)
      setCopyError(key)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-sm text-muted-foreground">Short-paid and missing invoices, ready for a buyer follow-up.</p>
        <p className="text-xs font-medium text-foreground tabular-nums" aria-live="polite">{queue.length} open {queue.length === 1 ? 'follow-up' : 'follow-ups'}</p>
      </div>

      {queue.length === 0 ? (
        <Card>
          <CardContent className="flex min-h-52 flex-col items-center justify-center gap-2 px-6 text-center">
            <MessageCircle className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">No follow-ups in the queue</p>
            <p className="max-w-sm text-sm text-muted-foreground">Run a reconciliation to bring short-paid and missing invoices into this view.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {queue.map((invoice) => {
            const shortfall = Math.max(0, -variance(invoice))
            return (
              <Card key={invoice.id} className="border-l-4 border-l-rose-500">
                <CardHeader className="grid-cols-[1fr_auto]">
                  <div className="flex min-w-0 flex-col gap-1">
                    <CardTitle className="truncate font-mono text-sm tabular-nums">{invoice.invoiceNo}</CardTitle>
                    <CardDescription className="truncate">{invoice.buyer} · {invoice.contactName}</CardDescription>
                  </div>
                  <StatusBadge status={invoice.status} tdsRate={invoice.tdsRate} />
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <dl className="grid grid-cols-2 gap-3 rounded-lg bg-rose-50/80 p-3 text-xs">
                    <div className="flex flex-col gap-1">
                      <dt className="text-muted-foreground">Balance at risk</dt>
                      <dd className="font-semibold text-foreground tabular-nums">{formatINR(shortfall)}</dd>
                    </div>
                    <div className="flex flex-col gap-1">
                      <dt className="text-muted-foreground">Due date</dt>
                      <dd className="font-medium text-foreground tabular-nums">{invoice.dueDate || 'Not provided'}</dd>
                    </div>
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => copyDraft(invoice, 'whatsapp')}>
                      {copied === `${invoice.id}-whatsapp` ? <Check data-icon="inline-start" /> : <MessageCircle data-icon="inline-start" />}
                      {copied === `${invoice.id}-whatsapp` ? 'Copied' : 'Copy WhatsApp'}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => copyDraft(invoice, 'email')}>
                      {copied === `${invoice.id}-email` ? <Check data-icon="inline-start" /> : <Mail data-icon="inline-start" />}
                      {copied === `${invoice.id}-email` ? 'Copied' : 'Copy Email'}
                    </Button>
                    <span className="sr-only" aria-live="polite">
                      {copyError === `${invoice.id}-whatsapp` || copyError === `${invoice.id}-email`
                        ? 'Unable to copy. Check clipboard permissions.'
                        : copied?.startsWith(`${invoice.id}-`)
                          ? 'Message copied to clipboard.'
                          : ''}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
