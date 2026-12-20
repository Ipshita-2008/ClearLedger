import 'server-only'
import Papa from 'papaparse'

export type BankCredit = {
  date: string
  narration: string
  reference: string
  amount: number
}

const DATE_KEYS = ['date', 'txn date', 'transaction date', 'value date', 'value dt', 'posting date']
const NARRATION_KEYS = ['narration', 'description', 'particulars', 'remarks', 'details', 'transaction details']
const REF_KEYS = ['chq./ref.no.', 'ref no', 'reference', 'ref', 'utr', 'chq no', 'cheque no', 'ref no./cheque no.', 'transaction id']
const CREDIT_KEYS = ['deposit amt.', 'deposit', 'deposits', 'credit', 'credit amount', 'cr', 'credit amt', 'deposit amount']
const AMOUNT_KEYS = ['amount', 'txn amount', 'transaction amount']
const TYPE_KEYS = ['type', 'dr/cr', 'cr/dr', 'debit/credit']

function findKey(headers: string[], candidates: string[]) {
  const normalized = headers.map((header) => header.trim().toLowerCase())
  for (const candidate of candidates) {
    const index = normalized.indexOf(candidate)
    if (index !== -1) return headers[index]
  }
  for (const candidate of candidates) {
    const index = normalized.findIndex((header) => header.includes(candidate))
    if (index !== -1) return headers[index]
  }
  return null
}

function parseAmount(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return 0
  const cleaned = String(value).replace(/[₹,\s]/g, '').replace(/^\((.*)\)$/, '-$1')
  const amount = Number.parseFloat(cleaned)
  return Number.isFinite(amount) ? amount : 0
}

export function looksLikeInvoiceLedger(csvText: string) {
  const firstLine = csvText.split(/\r?\n/, 1)[0]?.toLowerCase() ?? ''
  return firstLine.includes('invoice') && !firstLine.includes('narration')
}

export function parseBankStatementCsv(csvText: string): {
  credits: BankCredit[]
  recognized: boolean
} {
  const parsed = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  })
  const headers = parsed.meta.fields ?? []
  const dateKey = findKey(headers, DATE_KEYS)
  const narrationKey = findKey(headers, NARRATION_KEYS)
  const refKey = findKey(headers, REF_KEYS)
  const creditKey = findKey(headers, CREDIT_KEYS)
  const amountKey = creditKey ? null : findKey(headers, AMOUNT_KEYS)
  const typeKey = findKey(headers, TYPE_KEYS)

  if (!narrationKey || (!creditKey && !amountKey)) {
    return { credits: [], recognized: false }
  }

  const credits: BankCredit[] = []
  for (const row of parsed.data) {
    let amount = 0
    if (creditKey) {
      amount = parseAmount(row[creditKey])
    } else if (amountKey) {
      const raw = parseAmount(row[amountKey])
      const type = typeKey ? String(row[typeKey] ?? '').toLowerCase() : ''
      if (type) amount = type.startsWith('c') ? Math.abs(raw) : 0
      else amount = raw > 0 ? raw : 0
    }
    if (amount <= 0) continue
    credits.push({
      date: dateKey ? String(row[dateKey] ?? '').trim() : '',
      narration: String(row[narrationKey] ?? '').trim(),
      reference: refKey ? String(row[refKey] ?? '').trim() : '',
      amount: Math.round(amount * 100) / 100,
    })
  }

  return { credits, recognized: true }
}
