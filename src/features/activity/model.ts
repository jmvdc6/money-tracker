import { z } from 'zod'
import { parseAmount, today } from '@/features/accounts/model'

export const kindNames = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  card_payment: 'Card payment',
  refund: 'Refund',
  reimbursement: 'Reimbursement',
} as const
export const activityKind = z.enum(Object.keys(kindNames) as (keyof typeof kindNames)[])
export type Kind = z.infer<typeof activityKind>
const minor = z.string().regex(/^-?\d+$/)
const part = z.object({ labelId: z.uuid(), amount: minor })
const payload = z.object({
  kind: activityKind,
  amount: minor,
  walletId: z.uuid(),
  walletName: z.string(),
  destinationId: z.uuid().nullable(),
  destinationName: z.string().nullable(),
  parts: z.array(part),
  tags: z.array(z.uuid()),
  note: z.string(),
  fee: minor,
  feeCategory: z.uuid().nullable(),
})
const revision = z.object({
  entryId: z.uuid(),
  date: z.iso.date(),
  recordedAt: z.string(),
  revision: z.number().int(),
  reversal: z.boolean(),
  payload,
  categories: z.array(
    z.object({
      line: z.number().int(),
      labelId: z.uuid(),
      name: z.string(),
      groupId: z.uuid(),
      group: z.string(),
      amount: minor,
    }),
  ),
  tags: z.array(z.object({ id: z.uuid(), name: z.string() })),
})
export const detailSchema = z.object({
  id: z.uuid(),
  kind: activityKind,
  version: z.number().int(),
  voided: z.boolean(),
  originId: z.uuid().nullable(),
  originLine: z.number().int().nullable(),
  current: revision,
  history: z.array(revision),
  refunds: z.array(
    z.object({
      id: z.uuid(),
      kind: activityKind,
      amount: minor,
      date: z.iso.date(),
      voided: z.boolean(),
    }),
  ),
  refundable: z.array(z.object({ line: z.number().int(), name: z.string(), remaining: minor })),
})
const row = z.object({
  id: z.uuid(),
  kind: activityKind,
  voided: z.boolean(),
  date: z.iso.date(),
  recordedAt: z.string(),
  amount: minor,
  walletName: z.string(),
  destinationName: z.string().nullable(),
  note: z.string(),
  category: z.string().nullable(),
  dailyChange: minor,
})
export const pageSchema = z.object({ rows: z.array(row), count: minor, more: z.boolean() })
export type Detail = z.infer<typeof detailSchema>
export type Revision = z.infer<typeof revision>
export type Row = z.infer<typeof row>
export type Cursor = Pick<Row, 'id' | 'date' | 'recordedAt'>
export type Filters = {
  query?: string
  kind?: Kind
  from?: string
  to?: string
  walletId?: string
  categoryId?: string
  tagId?: string
  minAmount?: string
  maxAmount?: string
  sort?: 'newest' | 'oldest'
  includeVoided?: boolean
  cursor?: Cursor
}
type DraftValues = {
  kind: Kind
  date: string
  amount: string
  walletId: string
  destinationId: string
  parts: { key: string; labelId: string; amount: string }[]
  fee: string
  feeCategory: string
  tags: string[]
  note: string
  originLine: string
}
export type Draft = DraftValues
type Entry = {
  kind: Kind
  date: string
  amount: string
  walletId: string
  destinationId?: string
  parts?: z.infer<typeof part>[]
  fee?: string
  feeCategory?: string
  tags: string[]
  note: string
  originId?: string
  originLine?: number
}
export type Command =
  | ({ action: 'create' } & Entry)
  | ({ action: 'edit'; id: string; version: number } & Entry)
  | { action: 'void' | 'undo'; id: string; version: number }

export function decimal(minorUnits: string) {
  const sign = minorUnits.startsWith('-') ? '-' : ''
  const padded = minorUnits.replace(/^-/, '').padStart(3, '0')
  return sign + padded.slice(0, -2) + '.' + padded.slice(-2)
}
export function positive(value: string) {
  const result = parseAmount(value)
  return result !== null && BigInt(result) > 0n ? result : null
}
export const newPart = (labelId = '', amount = '') => ({
  key: crypto.randomUUID(),
  labelId,
  amount,
})
export const isMovement = (kind: Kind) => kind === 'card_payment' || kind === 'transfer'
export const isCredit = (kind: Kind) => kind === 'refund' || kind === 'reimbursement'
export function draftFrom(walletId: string, detail?: Detail, origin?: Detail): Draft {
  const values = detail?.current.payload
  return {
    kind: values?.kind ?? (origin ? 'refund' : 'expense'),
    date: detail?.current.date ?? today(),
    amount: values ? decimal(values.amount) : '',
    walletId: values?.walletId ?? walletId,
    destinationId: values?.destinationId ?? '',
    parts: values?.parts
      .map((item) => newPart(item.labelId, decimal(item.amount)))
      .filter((p) => p.labelId) ?? [newPart()],
    fee: values && values.fee !== '0' ? decimal(values.fee) : '',
    feeCategory: values?.feeCategory ?? '',
    tags: values?.tags ?? [],
    note: values?.note ?? '',
    originLine: String(
      detail?.originLine ?? origin?.refundable.find((item) => item.remaining !== '0')?.line ?? '',
    ),
  }
}

export function entryCommand(draft: Draft, detail?: Detail, origin?: Detail): Command {
  const amount = positive(draft.amount)
  if (!amount) throw Error('Enter an amount greater than zero with up to two decimal places.')
  if (!draft.walletId) throw Error('Choose a wallet.')
  if (!z.iso.date().safeParse(draft.date).success || draft.date > today())
    throw Error('Choose a valid date through today.')
  const entry: Entry = {
    kind: draft.kind,
    date: draft.date,
    amount,
    walletId: draft.walletId,
    tags: draft.tags,
    note: draft.note.trim(),
  }
  if (isMovement(draft.kind)) {
    if (!draft.destinationId || draft.destinationId === draft.walletId)
      throw Error('Choose a different destination wallet.')
    entry.destinationId = draft.destinationId
    if (draft.fee.trim() && parseAmount(draft.fee) !== '0') {
      const fee = positive(draft.fee)
      if (!fee || !draft.feeCategory)
        throw Error('Enter a valid fee and choose its expense category.')
      entry.fee = fee
      entry.feeCategory = draft.feeCategory
    }
  } else if (isCredit(draft.kind)) {
    if (origin) {
      const line = origin.refundable.find((row) => String(row.line) === draft.originLine)
      if (!line || BigInt(amount) > BigInt(line.remaining))
        throw Error('Choose an expense line and stay within its refundable balance.')
      entry.originId = origin.id
      entry.originLine = line.line
      if (draft.date < origin.current.date) throw Error('Use the expense date or a later date.')
    }
  } else {
    const categories = draft.parts.map(({ labelId, amount: portion }) => ({
      labelId,
      amount: draft.parts.length === 1 ? amount : positive(portion),
    }))
    if (categories.length === 0 || categories.some((item) => !item.labelId || !item.amount))
      throw Error('Choose a category and a positive amount for each split.')
    entry.parts = categories.map((item) => ({ labelId: item.labelId, amount: item.amount ?? '0' }))
    if (entry.parts.reduce((sum, item) => sum + BigInt(item.amount), 0n) !== BigInt(amount))
      throw Error('Split amounts must equal the total.')
  }
  return detail
    ? { action: 'edit', id: detail.id, version: detail.version, ...entry }
    : { action: 'create', ...entry }
}
export function activityError(code: string) {
  if (code === 'PT424')
    return 'This transaction is linked to a scheduled payment. Review the bill before changing it.'
  if (code === 'PT423') return 'Release the linked savings funds before changing this transfer.'
  if (code === 'PT409')
    return 'Check for archived wallets, linked credits or a refund above the remaining balance.'
  if (code === '40001')
    return 'This transaction changed. Reload its latest revision before retrying.'
  if (code === 'P0002') return 'The transaction, original line or wallet is unavailable.'
  if (['22023', '22003', '22007', '22008', '22P02', '23514', '23502', '23505'].includes(code))
    return 'Check the date, amounts, wallets and active categories or tags.'
  return 'The change could not be confirmed. Retry the same request or check Activity before starting again.'
}
