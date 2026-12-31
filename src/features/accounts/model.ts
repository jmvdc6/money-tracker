import { z } from 'zod'

export const kinds = {
  cash: 'Cash',
  bank: 'Bank',
  e_wallet: 'E-wallet',
  savings: 'Savings',
  credit_card: 'Credit card',
  time_deposit: 'Time deposit',
  investment: 'Investment',
  custom: 'Custom',
} as const
export type Kind = keyof typeof kinds
export const kindSchema = z.enum(Object.keys(kinds) as Kind[])
export const liquid = (kind: Kind) =>
  ['cash', 'bank', 'e_wallet', 'savings', 'custom'].includes(kind)
export const defaultGroup = (kind: Kind, liability: boolean) =>
  liability
    ? 'Debt'
    : kind === 'savings' || kind === 'time_deposit'
      ? 'Savings'
      : kind === 'investment'
        ? 'Investments'
        : 'Everyday'

const integer = z.string().regex(/^-?\d+$/)
export const walletsSchema = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    kind: kindSchema,
    customType: z.string().nullable(),
    class: z.enum(['asset', 'liability']),
    group: z.string().nullable(),
    available: z.boolean(),
    openedOn: z.iso.date(),
    archived: z.boolean(),
    scheduled: z.boolean(),
    version: z.number().int(),
    balance: integer,
  }),
)
export const historyTitles = {
  opening: 'Opening balance',
  adjustment: 'Adjustment',
  activity: 'Transaction',
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  card_payment: 'Card payment',
  refund: 'Refund',
  reimbursement: 'Reimbursement',
  reversal: 'Reversal',
} as const
export const historySchema = z.array(
  z.object({
    id: z.uuid(),
    date: z.iso.date(),
    purpose: z.enum(Object.keys(historyTitles) as (keyof typeof historyTitles)[]),
    change: integer,
    balance: integer,
  }),
)
export type Wallet = z.infer<typeof walletsSchema>[number]
export type HistoryItem = z.infer<typeof historySchema>[number]
export function today() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}
export function dayLabel(day: string) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(day + 'T00:00:00Z'))
}
export function pesos(minor: string) {
  const value = BigInt(minor)
  const abs = value < 0n ? -value : value
  return (
    (value < 0n ? '−' : '') +
    '₱' +
    (abs / 100n).toLocaleString('en-PH') +
    '.' +
    (abs % 100n).toString().padStart(2, '0')
  )
}
export function parseAmount(raw: string) {
  const trimmed = raw.trim()
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(trimmed) || trimmed.length > 32)
    return null
  const [whole, decimal = ''] = trimmed.replaceAll(',', '').split('.')
  if (!whole) return null
  const n = BigInt(whole + decimal.padEnd(2, '0'))
  return n < -9223372036854775807n || n > 9223372036854775807n ? null : n.toString()
}

export function archiveReason(wallet: Wallet) {
  if (wallet.balance !== '0') return 'The balance must be zero before archiving.'
  if (wallet.scheduled) return 'Remove active schedules before archiving.'
  return ''
}
export type Command =
  | {
      action: 'create'
      kind: Kind
      class: 'asset' | 'liability'
      customType: string
      name: string
      group: string
      available: boolean
      date: string
      amount: string
    }
  | { action: 'edit'; id: string; version: number; name: string; group: string; available: boolean }
  | { action: 'correct'; id: string; version: number; date: string; amount: string }
  | { action: 'archive' | 'restore'; id: string; version: number }

export function commandError(code: string) {
  if (code === '23505') return 'This name is already in use. Choose another name.'
  if (code === '40001' || code === 'P0002')
    return 'The account changed. Reload before trying again.'
  if (code === 'PT409') return 'Check the balance and active schedules before archiving.'
  if (code === '22003') return 'The amount exceeds the journal limit.'
  if (code === '22023' || code === '23514')
    return 'Check the details, date and amount. Corrections must change the balance.'
  return 'Could not confirm the change. Check your connection and retry the same request.'
}
