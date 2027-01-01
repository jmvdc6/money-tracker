import { z } from 'zod'
import { dayLabel, parseAmount } from '@/features/accounts/model'
import { monthName, moveMonth } from '@/features/overview/model'

const minor = z.string().regex(/^-?\d+$/)
const limit = z.string().regex(/^[1-9]\d*$/)
const warning = z.number().int().min(1).max(100)
const version = z.number().int().positive()
const kind = z.enum(['monthly', 'custom'])
const status = z.enum(['current', 'upcoming', 'past'])
export type PeriodStatus = z.infer<typeof status> | 'all'

const period = z.object({
  id: z.uuid(),
  name: z.string(),
  kind,
  start: z.iso.date(),
  end: z.iso.date(),
})
const summary = period.extend({
  version,
  limit,
  warning,
  spent: minor,
  remaining: minor,
  status,
  level: z.enum(['on_track', 'warning', 'over']),
})
export const listSchema = z.object({ rows: z.array(summary), more: z.boolean() })
export const detailSchema = z.object({
  budget: summary,
  count: z.string().regex(/^\d+$/),
  more: z.boolean(),
  categories: z.array(z.object({ id: z.uuid(), name: z.string(), selected: z.boolean() })),
  revisions: z.array(
    z.object({ version, limit, warning, recordedAt: z.iso.datetime({ offset: true }) }),
  ),
  periods: z.array(period),
  rows: z.array(
    z.object({
      key: z.string(),
      entryId: z.uuid(),
      transactionId: z.uuid(),
      date: z.iso.date(),
      label: z.string(),
      category: z.string(),
      amount: minor,
      reversal: z.boolean(),
    }),
  ),
})
export type Budget = z.infer<typeof summary>
export type BudgetDetail = z.infer<typeof detailSchema>

const inputs = z.object({
  amount: z.string().transform(parseAmount).pipe(limit),
  warning: z
    .string()
    .regex(/^([1-9][0-9]?|100)$/)
    .transform(Number),
})

export const budgetValues = inputs.extend({
  name: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[^\p{Cc}]+$/u),
  kind,
  month: z.string(),
  start: z.string(),
  last: z.string(),
  labels: z.array(z.uuid()).min(1),
})
export const limitValues = inputs
export type BudgetDraft = z.input<typeof budgetValues>
export type BudgetCommand =
  | {
      action: 'create'
      name: string
      kind: Budget['kind']
      start: string
      end: string
      labels: string[]
      limit: string
      warning: number
      previousId?: string
    }
  | { action: 'edit'; id: string; version: number; limit: string; warning: number }

const day = z.iso.date()
export function shiftDay(value: string, by: number) {
  const date = new Date(value + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + by)
  return date.toISOString().slice(0, 10)
}

export function budgetPeriod(value: Pick<BudgetDraft, 'kind' | 'month' | 'start' | 'last'>) {
  const start = value.kind === 'monthly' ? value.month + '-01' : value.start
  if (!day.safeParse(start).success || start < '0001-01-01') return null
  if (value.kind === 'custom' && !day.safeParse(value.last).success) return null
  const end = value.kind === 'monthly' ? moveMonth(start, 1) : shiftDay(value.last, 1)
  if (!day.safeParse(end).success || end <= start) return null
  return { start, end }
}

export function periodLabel(value: Pick<Budget, 'kind' | 'start' | 'end'>) {
  return value.kind === 'monthly'
    ? monthName(value.start)
    : dayLabel(value.start) + ' – ' + dayLabel(shiftDay(value.end, -1))
}

export function usage(budget: Pick<Budget, 'spent' | 'limit'>) {
  const limit = BigInt(budget.limit)
  const tenths = (BigInt(budget.spent) * 1000n) / limit
  const magnitude = tenths < 0n ? -tenths : tenths
  return {
    percent: Number(tenths < 0n ? 0n : tenths > 1000n ? 1000n : tenths) / 10,
    label:
      (tenths < 0n ? '−' : '') +
      (magnitude / 10n).toString() +
      (magnitude % 10n !== 0n ? '.' + (magnitude % 10n).toString() : '') +
      '%',
  }
}

export function saveError(code: string) {
  if (code === 'PT409')
    return 'These dates overlap a period for this budget or a selected category.'
  if (code === 'PT422') return 'This period has ended. Add a new period to change the limit.'
  if (code === '40001' || code === 'P0002')
    return 'The budget has changed. Reload it before saving.'
  if (['22003', '22007', '22008', '22023', '22P02', '23514'].includes(code))
    return 'Check the limit, dates, and category selection. Choose a category group or its subcategories.'
  return 'Couldn’t confirm the save. Check your connection and retry.'
}
