import 'server-only'
import Papa from 'papaparse'
import { classifyPayment, formatINR } from '@/lib/invoices'
import type { InvoiceSource, ReconciliationOutput } from './openrouter'
import { parseBankStatementCsv, type BankCredit } from './parse-statement'

export type DeterministicInputs = {
  credits: BankCredit[]
  rawStatements: { name: string; text: string }[]
  invoiceSources: InvoiceSource[]
}

type ParsedInvoice = {
  invoiceNo: string
  buyer: string
  contactName: string
  invoiceDate: string
  dueDate: string
  invoiced: number
  notes: string
  received: number
  bankRefs: string[]
  payerName: string
  isLumpSum: boolean
}

const TDS_RATES = [1, 2, 10] as const
const LEGAL_SUFFIXES = new Set(['PVT', 'PRIVATE', 'LTD', 'LIMITED', 'LLP', 'LLC', 'CO', 'COMPANY', 'INC', 'INCORPORATED'])
const BANK_NOISE = new Set(['NEFT', 'RTGS', 'IMPS', 'UPI', 'ACH', 'CR', 'DR', 'PMT', 'PAYMENT', 'LESS', 'TDS', 'DEC'])
const TOKEN_ALIASES: Record<string, string> = {
  GUJ: 'GUJARAT',
  FASTNRS: 'FASTENERS',
  FASTNER: 'FASTENER',
  PKG: 'PACKAGING',
  SPC: 'SPICES',
  ENGG: 'ENGINEERING',
}

function parseAmount(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return 0
  const amount = Number.parseFloat(String(value).replace(/[₹,\s]/g, '').replace(/^\((.*)\)$/, '-$1'))
  return Number.isFinite(amount) ? Math.max(0, amount) : 0
}

function headerKey(headers: string[], terms: string[]) {
  const normalized = headers.map((header) => header.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
  for (const term of terms) {
    const index = normalized.findIndex((header) => header === term || header.includes(term))
    if (index >= 0) return headers[index]
  }
  return null
}

function parsePipeInvoices(text: string): ParsedInvoice[] {
  const result: ParsedInvoice[] = []
  for (const line of text.split(/\r?\n/)) {
    const fields = line.split('|').map((field) => field.trim())
    if (fields.length < 6 || !/^INV[\w-]*/i.test(fields[0])) continue
    const invoiced = parseAmount(fields[5])
    if (!invoiced) continue
    result.push({
      invoiceNo: fields[0],
      buyer: fields[1] || 'Unknown buyer',
      contactName: fields[2] || 'Accounts Team',
      invoiceDate: fields[3] || '',
      dueDate: fields[4] || '',
      invoiced,
      notes: fields.slice(6).join(' | '),
      received: 0,
      bankRefs: [],
      payerName: '',
      isLumpSum: false,
    })
  }
  return result
}

function parseCsvInvoices(text: string): ParsedInvoice[] {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  })
  const headers = parsed.meta.fields ?? []
  const invoiceKey = headerKey(headers, ['invoice no', 'invoice number', 'invoice', 'inv no'])
  const buyerKey = headerKey(headers, ['buyer', 'customer', 'client', 'account name'])
  const contactKey = headerKey(headers, ['contact name', 'contact', 'attention'])
  const invoiceDateKey = headerKey(headers, ['invoice date', 'issue date', 'date'])
  const dueDateKey = headerKey(headers, ['due date', 'payment due'])
  const amountKey = headerKey(headers, ['invoice amount', 'total amount', 'amount', 'grand total', 'total'])
  const notesKey = headerKey(headers, ['notes', 'description', 'details'])
  if (!invoiceKey || !buyerKey || !amountKey) return []

  return parsed.data.flatMap((row) => {
    const invoiced = parseAmount(row[amountKey])
    const invoiceNo = String(row[invoiceKey] ?? '').trim()
    if (!invoiceNo || !invoiced) return []
    return [{
      invoiceNo,
      buyer: String(row[buyerKey] ?? '').trim() || 'Unknown buyer',
      contactName: contactKey ? String(row[contactKey] ?? '').trim() || 'Accounts Team' : 'Accounts Team',
      invoiceDate: invoiceDateKey ? String(row[invoiceDateKey] ?? '').trim() : '',
      dueDate: dueDateKey ? String(row[dueDateKey] ?? '').trim() : '',
      invoiced,
      notes: notesKey ? String(row[notesKey] ?? '').trim() : '',
      received: 0,
      bankRefs: [],
      payerName: '',
      isLumpSum: false,
    }]
  })
}

function parseInvoices(sources: InvoiceSource[]): ParsedInvoice[] {
  const parsed: ParsedInvoice[] = []
  for (const source of sources) {
    if (source.kind !== 'text') continue
    const fromPipes = parsePipeInvoices(source.text)
    parsed.push(...(fromPipes.length ? fromPipes : parseCsvInvoices(source.text)))
  }
  const unique = new Map<string, ParsedInvoice>()
  for (const invoice of parsed) {
    const key = invoice.invoiceNo.toLowerCase()
    if (!unique.has(key)) unique.set(key, invoice)
  }
  return [...unique.values()]
}

function normalizeName(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token && !LEGAL_SUFFIXES.has(token) && !BANK_NOISE.has(token))
    .map((token) => TOKEN_ALIASES[token] ?? token)
}

function editDistance(left: string, right: string) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= right.length; j += 1) {
      const previous = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1))
      diagonal = previous
    }
  }
  return row[right.length]
}

function tokenMatches(expected: string, actual: string) {
  if (expected === actual) return true
  if (Math.min(expected.length, actual.length) >= 3 && (expected.startsWith(actual) || actual.startsWith(expected))) return true
  const similarity = 1 - editDistance(expected, actual) / Math.max(expected.length, actual.length)
  return Math.min(expected.length, actual.length) >= 5 && similarity >= 0.72
}

function buyerMatchScore(buyer: string, narration: string) {
  const expected = normalizeName(buyer)
  const actual = normalizeName(narration)
  if (!expected.length || !actual.length) return 0
  const matched = expected.filter((token) => actual.some((candidate) => tokenMatches(token, candidate))).length
  return matched / expected.length
}

function mentionedInvoice(invoiceNo: string, narration: string) {
  const suffix = invoiceNo.toUpperCase().match(/(\d{3,})$/)?.[1]
  if (!suffix) return false
  return narration.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(suffix)
}

function tdsMatch(total: number, received: number) {
  if (Math.abs(total - received) <= 2) return 0
  for (const rate of TDS_RATES) {
    if (Math.abs(total * (1 - rate / 100) - received) <= 2) return rate
  }
  return null
}

function invoiceTimestamp(invoice: ParsedInvoice, index: number) {
  const timestamp = Date.parse(invoice.invoiceDate)
  return Number.isNaN(timestamp) ? index : timestamp
}

function formatDate(value: string) {
  return value || 'the invoice date'
}

function draftMessages(invoice: ParsedInvoice, status: ReturnType<typeof classifyPayment>['status'], tdsRate: number) {
  if (status === 'matched') return { whatsappDraft: '', emailDraft: '' }
  const name = invoice.contactName || 'Accounts Team'
  const salutation = `${name}${name === 'Accounts Team' ? '' : ' ji'}`
  const balance = Math.max(0, invoice.invoiced - invoice.received)
  let subject: string
  let body: string
  let whatsapp: string

  if (status === 'tds') {
    const tds = formatINR(balance)
    subject = `TDS certificate request for invoice ${invoice.invoiceNo}`
    body = `Dear ${name},\n\nThank you for the payment against invoice ${invoice.invoiceNo}. We received ${formatINR(invoice.received)}; ${tds} was withheld at ${tdsRate}% TDS. Please share the Form 16A certificate for the quarter when available.\n\nRegards,\nAccounts Receivable, ClearLedger`
    whatsapp = `Hi ${salutation}, thank you for the payment against invoice ${invoice.invoiceNo}. We received ${formatINR(invoice.received)}, with ${tds} withheld at ${tdsRate}% TDS. Could you please share the Form 16A certificate for the quarter?`
  } else if (status === 'short-paid') {
    const reference = invoice.bankRefs[0] || 'not provided'
    subject = `Balance due for invoice ${invoice.invoiceNo}`
    body = `Dear ${name},\n\nInvoice ${invoice.invoiceNo} was for ${formatINR(invoice.invoiced)}. We received ${formatINR(invoice.received)}${invoice.payerName ? ` from ${invoice.payerName}` : ''} (bank reference: ${reference}), leaving ${formatINR(balance)} due. Could you share the reason for the deduction and a debit note, or arrange payment of the balance?\n\nRegards,\nAccounts Receivable, ClearLedger`
    whatsapp = `Hi ${salutation}, invoice ${invoice.invoiceNo} was ${formatINR(invoice.invoiced)}; we received ${formatINR(invoice.received)} (ref ${reference}), leaving ${formatINR(balance)} due. Could you share the reason for the deduction and a debit note, or arrange the balance?`
  } else {
    subject = `Payment reminder for invoice ${invoice.invoiceNo}`
    body = `Dear ${name},\n\nA gentle reminder that invoice ${invoice.invoiceNo} for ${formatINR(invoice.invoiced)}, dated ${formatDate(invoice.invoiceDate)} and due ${formatDate(invoice.dueDate)}, remains outstanding. If payment has been made, please share the UTR; otherwise, please let us know the expected payment date.\n\nRegards,\nAccounts Receivable, ClearLedger`
    whatsapp = `Hi ${salutation}, a gentle reminder that invoice ${invoice.invoiceNo} for ${formatINR(invoice.invoiced)} (dated ${formatDate(invoice.invoiceDate)}, due ${formatDate(invoice.dueDate)}) is outstanding. If paid, please share the UTR; otherwise, when can we expect payment?`
  }

  return { whatsappDraft: whatsapp, emailDraft: `Subject: ${subject}\n\n${body}` }
}

function collectCredits(inputs: DeterministicInputs) {
  const credits = [...inputs.credits]
  const seen = new Set(credits.map((credit) => `${credit.date}|${credit.reference}|${credit.amount}|${credit.narration}`))
  for (const statement of inputs.rawStatements) {
    const parsed = parseBankStatementCsv(statement.text)
    for (const credit of parsed.credits) {
      const key = `${credit.date}|${credit.reference}|${credit.amount}|${credit.narration}`
      if (!seen.has(key)) {
        credits.push(credit)
        seen.add(key)
      }
    }
  }
  return credits
}

export function runDeterministicReconciliation(inputs: DeterministicInputs): ReconciliationOutput {
  const credits = collectCredits(inputs)
  const invoices = parseInvoices(inputs.invoiceSources)
  const groups = new Map<string, ParsedInvoice[]>()
  for (const invoice of invoices) {
    const key = normalizeName(invoice.buyer).join(' ')
    const group = groups.get(key) ?? []
    group.push(invoice)
    groups.set(key, group)
  }
  for (const group of groups.values()) {
    group.sort((left, right) => invoiceTimestamp(left, invoices.indexOf(left)) - invoiceTimestamp(right, invoices.indexOf(right)))
  }

  const unappliedCredits: ReconciliationOutput['unappliedCredits'] = []
  for (const credit of credits) {
    const rankedGroups = [...groups.values()]
      .map((group) => {
        const exactInvoice = group.find((invoice) => mentionedInvoice(invoice.invoiceNo, credit.narration))
        const score = exactInvoice ? 1 : buyerMatchScore(group[0]?.buyer ?? '', credit.narration)
        return { group, score }
      })
      .filter(({ score }) => score >= 0.6)
      .sort((left, right) => right.score - left.score)

    let applied = false
    for (const { group } of rankedGroups) {
      const open = group.filter((invoice) => invoice.invoiced - invoice.received > 2)
      if (!open.length) continue

      let selected: ParsedInvoice[] | null = null
      let aggregateTds: number | null = null
      for (let count = 2; count <= open.length; count += 1) {
        const candidate = open.slice(0, count)
        const outstanding = candidate.reduce((sum, invoice) => sum + invoice.invoiced - invoice.received, 0)
        const rate = tdsMatch(outstanding, credit.amount)
        if (rate !== null) {
          selected = candidate
          aggregateTds = rate
          break
        }
      }

      if (selected) {
        if (aggregateTds === 0) {
          let remaining = credit.amount
          for (const invoice of selected) {
            const amount = Math.min(invoice.invoiced - invoice.received, remaining)
            invoice.received += amount
            remaining -= amount
          }
        } else {
          for (const invoice of selected) {
            const outstanding = invoice.invoiced - invoice.received
            invoice.received += Math.round(outstanding * (1 - (aggregateTds ?? 0) / 100))
          }
        }
        const reference = credit.reference || `${credit.date}-${credit.amount}-${credits.indexOf(credit) + 1}`
        for (const invoice of selected) {
          invoice.bankRefs.push(reference)
          invoice.payerName = credit.narration
          invoice.isLumpSum = true
        }
        applied = true
        break
      }

      const amount = credit.amount
      if (amount <= 0) continue
      const first = open[0]
      const remaining = first.invoiced - first.received
      if (amount > remaining + 2) {
        const totalOutstanding = open.reduce((sum, invoice) => sum + invoice.invoiced - invoice.received, 0)
        if (open.length > 1 && amount < totalOutstanding) {
          let unallocated = amount
          const usedInvoices: ParsedInvoice[] = []
          for (const invoice of open) {
            if (unallocated <= 0) break
            const allocation = Math.min(invoice.invoiced - invoice.received, unallocated)
            invoice.received += allocation
            unallocated -= allocation
            if (allocation > 0) usedInvoices.push(invoice)
          }
          if (usedInvoices.length > 1) {
            const reference = credit.reference || `${credit.date}-${credit.amount}-${credits.indexOf(credit) + 1}`
            for (const invoice of usedInvoices) {
              invoice.bankRefs.push(reference)
              invoice.payerName = credit.narration
              invoice.isLumpSum = true
            }
            applied = true
            break
          }
          for (const invoice of usedInvoices) invoice.received = 0
        }
        continue
      }

      first.received += Math.min(amount, remaining)
      first.bankRefs.push(credit.reference || `${credit.date}-${credit.amount}-${credits.indexOf(credit) + 1}`)
      first.payerName = credit.narration
      applied = true
      break
    }

    if (!applied) unappliedCredits.push(credit)
  }

  const outputInvoices = invoices.map((invoice) => {
    const { status, tdsRate } = classifyPayment(invoice.invoiced, invoice.received)
    const drafts = draftMessages(invoice, status, tdsRate)
    return {
      invoiceNo: invoice.invoiceNo,
      buyer: invoice.buyer,
      contactName: invoice.contactName,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      invoiced: invoice.invoiced,
      received: invoice.received,
      bankRefs: invoice.bankRefs,
      payerName: invoice.payerName,
      status,
      tdsRate,
      isLumpSum: invoice.isLumpSum,
      diagnosis: status === 'matched'
        ? invoice.isLumpSum ? 'Covered by a shared lump-sum payment from the same buyer.' : 'Payment matched by buyer name, invoice reference, and amount.'
        : status === 'tds'
          ? `Received amount is consistent with ${tdsRate}% TDS withheld.`
          : status === 'short-paid'
            ? `Short by ${formatINR(Math.max(0, invoice.invoiced - invoice.received))}; no supported TDS rate matched.`
            : invoice.notes ? `No matching bank credit found. Invoice note: ${invoice.notes}` : 'No matching bank credit found.',
      ...drafts,
    }
  })

  return {
    statementLabel: 'Bank statement',
    invoices: outputInvoices,
    unappliedCredits: unappliedCredits.map((credit) => ({ ...credit })),
  }
}
