import { NextResponse } from 'next/server'
import { classifyPayment, type Invoice, type ReconResult } from '@/lib/invoices'
import {
  getOpenRouterClient,
  runOpenRouterReconciliation,
  type ReconciliationOutput,
  type InvoiceSource,
} from '@/lib/reconcile/openrouter'
import { runDeterministicReconciliation } from '@/lib/reconcile/deterministic'
import {
  looksLikeInvoiceLedger,
  parseBankStatementCsv,
  type BankCredit,
} from '@/lib/reconcile/parse-statement'
import { SAMPLE_BANK_CSV, SAMPLE_INVOICE_LEDGER } from '@/lib/reconcile/sample-data'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_FILES = 10
const MAX_TOTAL_BYTES = 4 * 1024 * 1024
const MAX_TEXT_CHARS = 200_000
const MAX_CREDITS = 500
const BINARY_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
const TEXT_EXTENSIONS = ['.txt', '.md', '.json', '.tsv']

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

function extensionOf(name: string) {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot).toLowerCase()
}

function sanitizeName(name: string) {
  return name.replace(/[^\w.\- ]/g, '_').slice(0, 120)
}

type CollectedInputs = {
  credits: BankCredit[]
  rawStatements: { name: string; text: string }[]
  invoiceSources: InvoiceSource[]
}

function collectSample(): CollectedInputs {
  return {
    credits: parseBankStatementCsv(SAMPLE_BANK_CSV).credits,
    rawStatements: [],
    invoiceSources: [{ kind: 'text', name: 'AR_open_invoices.txt', text: SAMPLE_INVOICE_LEDGER }],
  }
}

async function collectUploads(files: File[]): Promise<CollectedInputs | string> {
  if (files.length === 0) return 'Select at least one file to upload.'
  if (files.length > MAX_FILES) return `Upload at most ${MAX_FILES} files at a time.`
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0)
  if (totalBytes > MAX_TOTAL_BYTES) return 'Files exceed the 4 MB total upload limit.'

  const collected: CollectedInputs = { credits: [], rawStatements: [], invoiceSources: [] }

  for (const file of files) {
    const name = sanitizeName(file.name)
    const ext = extensionOf(name)
    const mime = file.type

    if (ext === '.csv' || mime === 'text/csv') {
      const text = (await file.text()).slice(0, MAX_TEXT_CHARS)
      if (looksLikeInvoiceLedger(text)) {
        collected.invoiceSources.push({ kind: 'text', name, text })
        continue
      }
      const { credits, recognized } = parseBankStatementCsv(text)
      if (recognized) collected.credits.push(...credits)
      else collected.rawStatements.push({ name, text })
      continue
    }

    if (BINARY_TYPES.has(mime)) {
      const base64 = Buffer.from(await file.arrayBuffer()).toString('base64')
      collected.invoiceSources.push({ kind: 'binary', name, mimeType: mime, base64 })
      continue
    }

    if (mime.startsWith('text/') || TEXT_EXTENSIONS.includes(ext)) {
      const text = (await file.text()).slice(0, MAX_TEXT_CHARS)
      collected.invoiceSources.push({ kind: 'text', name, text })
      continue
    }

    return `Unsupported file type: ${name}. Use CSV, PDF, PNG, JPG, WEBP, or TXT.`
  }

  if (collected.credits.length === 0 && collected.rawStatements.length === 0) {
    return 'No bank statement found. Include a CSV bank statement with a deposit/credit column.'
  }
  if (collected.invoiceSources.length === 0) {
    collected.invoiceSources.push({
      kind: 'text',
      name: 'AR_open_invoices.txt',
      text: SAMPLE_INVOICE_LEDGER,
    })
  }
  collected.credits = collected.credits.slice(0, MAX_CREDITS)
  return collected
}

function roundRupees(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
}

function normalizeInvoices(result: ReconciliationOutput): Invoice[] {
  const lumpSumRefs = new Map<string, number>()
  for (const invoice of result.invoices) {
    for (const ref of new Set(invoice.bankRefs)) {
      lumpSumRefs.set(ref, (lumpSumRefs.get(ref) ?? 0) + 1)
    }
  }

  return result.invoices.map((raw, index) => {
    const invoiced = roundRupees(raw.invoiced)
    const received = Math.min(roundRupees(raw.received), invoiced > 0 ? invoiced * 2 : Infinity)
    const bankRefs = received > 0 ? raw.bankRefs.filter(Boolean) : []
    const { status, tdsRate } = classifyPayment(invoiced, received)
    const sharedCredit = bankRefs.some((ref) => (lumpSumRefs.get(ref) ?? 0) > 1)
    const isLumpSum = received > 0 && (raw.isLumpSum || sharedCredit)
    const needsDraft = status !== 'matched'

    return {
      id: `${raw.invoiceNo}-${index}`,
      invoiceNo: raw.invoiceNo,
      buyer: raw.buyer,
      contactName: raw.contactName || 'Accounts Team',
      bankRefs,
      payerName: raw.payerName,
      invoiceDate: raw.invoiceDate,
      dueDate: raw.dueDate,
      invoiced,
      received,
      status,
      tdsRate,
      isLumpSum,
      diagnosis: raw.diagnosis,
      whatsappDraft: needsDraft ? raw.whatsappDraft : '',
      emailDraft: needsDraft ? raw.emailDraft : '',
    }
  })
}

export async function POST(request: Request) {
  const client = getOpenRouterClient()

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return errorResponse('Request must be multipart/form-data.', 400)
  }

  const mode = formData.get('mode')
  if (mode !== 'sample' && mode !== 'upload') {
    return errorResponse('mode must be "sample" or "upload".', 400)
  }

  let inputs: CollectedInputs
  if (mode === 'sample') {
    inputs = collectSample()
  } else {
    const files = formData.getAll('files').filter((entry): entry is File => entry instanceof File)
    const collected = await collectUploads(files)
    if (typeof collected === 'string') return errorResponse(collected, 400)
    inputs = collected
  }

  const started = performance.now()
  let reconciliation: ReconciliationOutput
  try {
    if (!client) throw new Error('OpenRouter API key is unavailable.')
    reconciliation = await runOpenRouterReconciliation({ client, ...inputs })
  } catch {
    reconciliation = runDeterministicReconciliation(inputs)
  }
  const processingSeconds = (performance.now() - started) / 1000

  const body: ReconResult = {
    statementLabel: reconciliation.statementLabel || 'Bank statement',
    invoices: normalizeInvoices(reconciliation),
    unappliedCredits: reconciliation.unappliedCredits
      .filter((credit) => credit.amount > 0)
      .map((credit) => ({ ...credit, amount: roundRupees(credit.amount) })),
    processingSeconds: Math.round(processingSeconds * 10) / 10,
    creditsParsed: inputs.credits.length,
    source: mode,
    ranAt: new Date().toISOString(),
  }

  return NextResponse.json(body)
}
