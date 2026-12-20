'use client'

import { useState } from 'react'
import { Check, Copy, Mail, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { formatINR, variance, type Invoice } from '@/lib/invoices'
import { StatusBadge } from './status-badge'

type Channel = 'whatsapp' | 'email'

type FollowUpSheetProps = {
  invoice: Invoice | null
  onOpenChange: (open: boolean) => void
}

export function FollowUpSheet({ invoice, onOpenChange }: FollowUpSheetProps) {
  return (
    <Sheet open={invoice !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
      >
        {invoice && <FollowUpBody key={invoice.id} invoice={invoice} />}
      </SheetContent>
    </Sheet>
  )
}

function FollowUpBody({ invoice }: { invoice: Invoice }) {
  const [channel, setChannel] = useState<Channel>('whatsapp')
  const [messages, setMessages] = useState<Record<Channel, string>>(() => ({
    whatsapp: invoice.whatsappDraft,
    email: invoice.emailDraft,
  }))
  const [copied, setCopied] = useState(false)
  const shortfall = Math.max(0, -variance(invoice))
  const isTds = invoice.status === 'tds'

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(messages[channel])
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <SheetHeader className="gap-1 border-b px-5 py-4">
        <SheetTitle className="text-[15px] font-semibold">
          {isTds ? 'Request TDS certificate' : 'Draft follow-up'}
        </SheetTitle>
        <SheetDescription>
          {invoice.buyer} · Attn. {invoice.contactName}
        </SheetDescription>
      </SheetHeader>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b px-5 py-4 text-[13px]">
        <Detail label="Invoice #" value={invoice.invoiceNo} mono />
        <Detail
          label={invoice.isLumpSum ? 'Bank Ref (lump-sum)' : 'Bank Ref'}
          value={invoice.bankRefs.join(', ') || 'No credit found'}
          mono
        />
        <Detail label="Invoiced" value={formatINR(invoice.invoiced)} />
        <Detail label="Received" value={formatINR(invoice.received)} />
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{isTds ? 'TDS withheld' : 'Balance due'}</dt>
          <dd className={isTds ? 'font-semibold tabular-nums' : 'font-semibold tabular-nums text-danger'}>
            {formatINR(shortfall)}
          </dd>
        </div>
        <div className="flex flex-col items-start gap-1">
          <dt className="text-xs text-muted-foreground">Status</dt>
          <dd>
            <StatusBadge status={invoice.status} tdsRate={invoice.tdsRate} />
          </dd>
        </div>
      </dl>

      <Tabs
        value={channel}
        onValueChange={(value) => {
          setChannel(value as Channel)
          setCopied(false)
        }}
        className="flex-1 gap-3 overflow-y-auto px-5 py-4"
      >
        <TabsList className="w-full">
          <TabsTrigger value="whatsapp">
            <MessageCircle aria-hidden="true" />
            WhatsApp
          </TabsTrigger>
          <TabsTrigger value="email">
            <Mail aria-hidden="true" />
            Email
          </TabsTrigger>
        </TabsList>
        {(['whatsapp', 'email'] as const).map((key) => (
          <TabsContent key={key} value={key} className="flex flex-col gap-2">
            <label htmlFor={`message-${key}`} className="text-xs font-medium text-muted-foreground">
              AI-drafted message (editable)
            </label>
            <Textarea
              id={`message-${key}`}
              value={messages[key]}
              onChange={(event) => {
                const next = event.target.value
                setMessages((prev) => ({ ...prev, [key]: next }))
                setCopied(false)
              }}
              className="min-h-72 resize-none bg-card text-[13px] leading-relaxed tabular-nums"
            />
          </TabsContent>
        ))}
      </Tabs>

      <SheetFooter className="flex-row items-center justify-between border-t px-5 py-3">
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {copied ? 'Copied to clipboard' : `${messages[channel].length} characters`}
        </span>
        <Button size="sm" onClick={handleCopy} disabled={!messages[channel]} className="min-w-32">
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy Message'}
        </Button>
      </SheetFooter>
    </>
  )
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono text-xs leading-5 break-all tabular-nums' : 'tabular-nums'}>{value}</dd>
    </div>
  )
}
