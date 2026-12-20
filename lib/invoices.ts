export type ReconStatus = 'matched' | 'tds' | 'short-paid' | 'missing'

export type TdsRate = 0 | 1 | 2 | 10

export type Invoice = {
  id: string
  invoiceNo: string
  buyer: string
  contactName: string
  bankRefs: string[]
  payerName: string
  invoiceDate: string
  dueDate: string
  invoiced: number
  received: number
  status: ReconStatus
  tdsRate: TdsRate
  isLumpSum: boolean
  diagnosis: string
  whatsappDraft: string
  emailDraft: string
}

export type UnappliedCredit = {
  date: string
  narration: string
  reference: string
  amount: number
}

export type ReconResult = {
  statementLabel: string
  invoices: Invoice[]
  unappliedCredits: UnappliedCredit[]
  processingSeconds: number
  creditsParsed: number
  source: 'sample' | 'upload'
  ranAt: string
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export function formatINR(amount: number) {
  return inrFormatter.format(amount)
}

export function variance(invoice: Pick<Invoice, 'received' | 'invoiced'>) {
  return invoice.received - invoice.invoiced
}

export function needsFollowUp(invoice: Invoice) {
  return invoice.status !== 'matched'
}

export function isAtRisk(invoice: Invoice) {
  return invoice.status === 'short-paid' || invoice.status === 'missing'
}

export const TDS_RATES = [1, 2, 10] as const

const TDS_TOLERANCE_RUPEES = 2

export function classifyPayment(invoiced: number, received: number): {
  status: ReconStatus
  tdsRate: TdsRate
} {
  if (received <= 0) return { status: 'missing', tdsRate: 0 }
  const shortfall = invoiced - received
  if (shortfall <= TDS_TOLERANCE_RUPEES) return { status: 'matched', tdsRate: 0 }
  for (const rate of TDS_RATES) {
    if (Math.abs(shortfall - (invoiced * rate) / 100) <= TDS_TOLERANCE_RUPEES) {
      return { status: 'tds', tdsRate: rate }
    }
  }
  return { status: 'short-paid', tdsRate: 0 }
}
