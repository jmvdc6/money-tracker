import { z } from 'zod'
import { parseAmount } from '@/features/accounts/model'

const unsigned = z.string().regex(/^\d+$/)
const signed = z.string().regex(/^-?\d+$/)
const id = z.uuid()
const date = z.iso.date()
const goalSchema = z.object({
  id,
  name: z.string(),
  target: unsigned,
  due: date.nullable(),
  walletId: id.nullable(),
  version: z.number().int().positive(),
  archived: z.boolean(),
  reserved: unsigned,
  shortfalls: z.array(z.object({ id, name: z.string(), amount: unsigned })),
})
const contributionSchema = z.object({
  id,
  wallet: z.string(),
  amount: signed,
  transferId: id.nullable(),
  recordedAt: z.string(),
  remaining: unsigned.nullable(),
})
export const listSchema = z.object({ rows: z.array(goalSchema), more: z.boolean() })
export const detailSchema = z.object({
  goal: goalSchema,
  more: z.boolean(),
  rows: z.array(contributionSchema),
})
export const walletsSchema = z.array(
  z.object({ id, name: z.string(), archived: z.boolean(), balance: signed, reserved: unsigned }),
)

export type Goal = z.infer<typeof goalSchema>
export type Contribution = z.infer<typeof contributionSchema>
export type Position = z.infer<typeof walletsSchema>[number]
type GoalFields = { name: string; target: string; due: string | null; walletId: string | null }
export type SavingsCommand =
  | ({ action: 'create' } & GoalFields)
  | ({ action: 'edit'; id: string; version: number } & GoalFields)
  | { action: 'archive' | 'restore'; id: string; version: number }
  | { action: 'reserve'; id: string; walletId: string; amount: string }
  | { action: 'move'; id: string; walletId: string; sourceId: string; amount: string }
  | { action: 'release'; id: string; contributionId: string; amount: string }

export function positiveAmount(value: string) {
  const minor = parseAmount(value)
  return minor && BigInt(minor) > 0n ? minor : null
}

export function goalFields(
  name: string,
  amount: string,
  due: string,
  walletId: string,
): GoalFields {
  if (!name.trim() || name.trim().length > 64 || /\p{Cc}/u.test(name))
    throw Error('Enter a name of 1 to 64 characters.')
  const target = positiveAmount(amount)
  if (!target) throw Error('Enter a positive target with up to two decimal places.')
  if (due && (!date.safeParse(due).success || due.startsWith('0000')))
    throw Error('Choose a valid target date.')
  if (walletId && !id.safeParse(walletId).success) throw Error('Choose an available wallet.')
  return { name: name.trim(), target, due: due || null, walletId: walletId || null }
}

export function toDecimal(value: string) {
  const amount = BigInt(value)
  return (amount / 100n).toString() + '.' + (amount % 100n).toString().padStart(2, '0')
}

export function freeFunds(wallet: Position) {
  const available = BigInt(wallet.balance) - BigInt(wallet.reserved)
  return available > 0n ? available : 0n
}

export function progress(goal: Goal, today: string) {
  const target = BigInt(goal.target)
  const reserved = BigInt(goal.reserved)
  const remaining = target > reserved ? target - reserved : 0n
  const percent = target > reserved ? Number((reserved * 1000n) / target) / 10 : 100
  const overdue = goal.due !== null && goal.due < today && remaining > 0n
  let monthly = null
  if (goal.due && goal.due >= today && remaining > 0n && !goal.shortfalls.length) {
    const monthsApart =
      (Number(goal.due.slice(0, 4)) - Number(today.slice(0, 4))) * 12 +
      Number(goal.due.slice(5, 7)) -
      Number(today.slice(5, 7))
    const months = BigInt(Math.max(1, monthsApart + Number(goal.due.slice(8) > today.slice(8))))
    monthly = ((remaining + months - 1n) / months).toString()
  }
  return { remaining: remaining.toString(), percent, monthly, overdue }
}

export function saveError(code: string, message: string, action: SavingsCommand['action']) {
  if (code === 'PT409') {
    if (message === 'Resolve the destination wallet shortfall first') return message + '.'
    if (action === 'archive') return 'Release all reserved funds before archiving.'
    if (action === 'release') return 'The amount exceeds what remains in this contribution.'
    if (action === 'reserve' || action === 'move')
      return 'Check your wallets’ unreserved funds and archive status.'
    return 'Check the goal and preferred wallet status.'
  }
  if (code === '40001') return 'This goal changed. Reload it before retrying.'
  if (code === 'P0002') return 'The goal, wallet or contribution is unavailable.'
  if (['22023', '22003', '22007', '22008', '22P02', '23514', '23502', 'PGRST202'].includes(code))
    return 'Check the goal details, wallet and amount.'
  return 'We couldn’t confirm this change. Retry the same request or check Savings.'
}
