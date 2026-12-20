import 'server-only'
import OpenAI from 'openai'
import { z } from 'zod'
import type { BankCredit } from './parse-statement'

export const OPENROUTER_MODEL = 'meta-llama/llama-3.3-70b-instruct:free'

const invoiceSchema = z.object({
  invoiceNo: z.string().describe('Invoice number exactly as it appears in the invoice source.'),
  buyer: z.string().describe('Buyer legal name from the invoice.'),
  contactName: z.string().describe('Buyer contact person; use "Accounts Team" if unknown.'),
  invoiceDate: z.string().describe('Invoice date formatted like "02 Nov 2026"; empty string if unknown.'),
  dueDate: z.string().describe('Due date formatted like "02 Dec 2026"; empty string if unknown.'),
  invoiced: z.number().describe('Invoice total in INR.'),
  received: z
    .number()
    .describe('Portion of bank credits allocated to THIS invoice in INR. 0 if no credit matched.'),
  bankRefs: z
    .array(z.string())
    .describe('Bank reference / UTR numbers of the credits applied to this invoice.'),
  payerName: z
    .string()
    .describe('Payer name as it appears in the bank narration, e.g. "GUJ FASTNRS". Empty if unmatched.'),
  status: z.enum(['matched', 'tds', 'short-paid', 'missing']),
  tdsRate: z
    .number()
    .describe('TDS percentage withheld if the shortfall equals 1, 2 or 10 percent of invoice value, else 0.'),
  isLumpSum: z
    .boolean()
    .describe('True when a single bank credit was split across two or more invoices, including this one.'),
  diagnosis: z
    .string()
    .describe('One sentence (max 25 words) explaining how the match was made or why it failed.'),
  whatsappDraft: z
    .string()
    .describe('Polite WhatsApp follow-up for status != matched. Empty string when matched.'),
  emailDraft: z
    .string()
    .describe('Email follow-up starting with "Subject: ..." line, for status != matched. Empty string when matched.'),
})

const unappliedCreditSchema = z.object({
  date: z.string(),
  narration: z.string(),
  reference: z.string(),
  amount: z.number(),
})

export const reconciliationSchema = z.object({
  statementLabel: z
    .string()
    .describe('Short label for the bank account, e.g. "HDFC Current A/c ••4821". Use "Bank statement" if unknown.'),
  invoices: z.array(invoiceSchema),
  unappliedCredits: z
    .array(unappliedCreditSchema)
    .describe('Bank credits that could not be applied to any invoice.'),
})

export type ReconciliationOutput = z.infer<typeof reconciliationSchema>

function parseJsonResponse(text: string) {
  const unfenced = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = unfenced.indexOf('{')
  if (start < 0) throw new Error('OpenRouter response did not contain a JSON object.')

  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < unfenced.length; index += 1) {
    const character = unfenced[index]
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }
    if (character === '"') inString = true
    else if (character === '{') depth += 1
    else if (character === '}') {
      depth -= 1
      if (depth === 0) return JSON.parse(unfenced.slice(start, index + 1))
    }
  }
  throw new Error('OpenRouter response contained incomplete JSON.')
}

const SYSTEM_INSTRUCTION = `You are ClearLedger, an accounts-receivable reconciliation engine for Indian MSMEs.
Match bank statement CREDITS to OPEN INVOICES and return JSON that follows the schema exactly.

Matching rules:
- Return exactly one entry per open invoice. Never invent invoices that are not in the invoice sources.
- Match using invoice numbers in narrations, amounts, and FUZZY buyer names. Bank narrations abbreviate and truncate names
  (e.g. "GUJ FASTNRS N TOOLS" = "Gujarat Fasteners & Tools", "BENGAL PKG CO" = "Bengal Packaging Co.", "MALABAR SPC" = "Malabar Spices").
  Ignore suffixes like PVT, LTD, LLP, CO, & and punctuation.
- LUMP-SUM: one credit may pay several invoices of the same buyer. If a single credit equals (or is within TDS of) the sum of
  2+ open invoices from that buyer, split it across them, set isLumpSum=true on each, list the same bankRef on each, and allocate
  oldest invoice first.
- Each credit can be used at most once in total. Credits that match nothing go in unappliedCredits.

Status rules (received vs invoiced):
- matched: received equals invoiced (within ₹2).
- tds: shortfall equals 1%, 2% or 10% of invoiced (within ₹2). Set tdsRate. Typical sections: 194C (1%/2% contractors), 194J (10% professional fees), 194Q (0.1%, ignore).
- short-paid: any other shortfall. This is an UNAPPROVED deduction.
- missing: no credit found (received = 0).

Follow-up drafts (only when status is not matched), addressed to contactName with "ji" on WhatsApp for Indian names:
- tds: thank them, note the TDS amount and rate, request the Form 16A TDS certificate for the quarter. No payment demand.
- short-paid: state invoiced, received, bank ref, balance due; ask the reason for the deduction and request a debit note or the balance.
- missing: gentle reminder with invoice date, due date, amount; ask for UTR if already paid, otherwise expected payment date.
- Use ₹ with Indian digit grouping (e.g. ₹1,20,000). WhatsApp under 90 words. Email signed "Accounts Receivable, ClearLedger".`

export function getOpenRouterClient() {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return null
  return new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    timeout: 55_000,
    maxRetries: 0,
  })
}

export type InvoiceSource =
  | { kind: 'text'; name: string; text: string }
  | { kind: 'binary'; name: string; mimeType: string; base64: string }

export async function runOpenRouterReconciliation({
  client,
  credits,
  rawStatements,
  invoiceSources,
}: {
  client: OpenAI
  credits: BankCredit[]
  rawStatements: { name: string; text: string }[]
  invoiceSources: InvoiceSource[]
}) {
  const content: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: `BANK STATEMENT CREDITS (parsed from CSV, JSON):\n${JSON.stringify(credits)}`,
    },
  ]
  for (const statement of rawStatements) {
    content.push({
      type: 'text',
      text: `UNRECOGNIZED BANK STATEMENT CSV "${statement.name}" — extract credits yourself:\n${statement.text}`,
    })
  }
  for (const source of invoiceSources) {
    if (source.kind === 'text') {
      content.push({ type: 'text', text: `INVOICE SOURCE "${source.name}":\n${source.text}` })
    } else if (source.mimeType === 'application/pdf') {
      content.push({ type: 'text', text: `INVOICE SOURCE "${source.name}" (attached document):` })
      content.push({
        type: 'file',
        file: {
          filename: source.name,
          file_data: `data:${source.mimeType};base64,${source.base64}`,
        },
      })
    } else {
      content.push({ type: 'text', text: `INVOICE SOURCE "${source.name}" (attached image):` })
      content.push({
        type: 'image_url',
        image_url: { url: `data:${source.mimeType};base64,${source.base64}` },
      })
    }
  }
  content.push({
    type: 'text',
    text: `Reconcile now. Return one JSON object only, with no markdown. It must conform to this JSON Schema exactly: ${JSON.stringify(z.toJSONSchema(reconciliationSchema))}`,
  })

  const response = await client.chat.completions.create({
    model: OPENROUTER_MODEL,
    messages: [
      { role: 'system', content: SYSTEM_INSTRUCTION },
      {
        role: 'user',
        content,
      } as unknown as OpenAI.Chat.Completions.ChatCompletionUserMessageParam,
    ],
    temperature: 0.1,
  })

  const text = response.choices[0]?.message.content
  if (!text || typeof text !== 'string') throw new Error('OpenRouter returned an empty response.')
  return reconciliationSchema.parse(JSON.parse(text))
}
