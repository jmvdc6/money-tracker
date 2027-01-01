import { z } from 'zod'
import { activityKind } from '@/features/activity/model'

export const minor = z.string().regex(/^-?\d+$/)
export const cashSchema = z.object({
  opening: minor,
  closing: minor,
  movement: minor,
  adjustments: minor,
  operating: minor,
  investing: minor,
  financing: minor,
  credit: minor,
  other: minor,
})
export const categorySchema = z.object({ id: z.uuid().nullable(), name: z.string(), amount: minor })
const daySchema = z.object({ date: z.iso.date(), income: minor, expenses: minor, movement: minor })
export const reportSchema = z.object({
  today: z.iso.date(),
  month: z.iso.date(),
  until: z.iso.date(),
  walletCount: z.number().int().nonnegative(),
  available: minor,
  assets: minor,
  liabilities: minor,
  netWorth: minor,
  income: minor,
  expenses: minor,
  cash: cashSchema,
  categories: z.array(categorySchema),
  days: z.array(daySchema),
  recent: z.array(
    z.object({
      id: z.uuid(),
      kind: activityKind,
      date: z.iso.date(),
      amount: minor,
      wallet: z.string(),
      destination: z.string().nullable(),
      note: z.string(),
    }),
  ),
})
export const metrics = {
  available: 'Available balance',
  assets: 'Assets',
  liabilities: 'Liabilities',
  netWorth: 'Net worth',
  income: 'Income',
  expenses: 'Spending',
  category: 'Category',
  cash: 'Net cash movement',
  adjustments: 'Openings and adjustments',
  operating: 'Operating',
  investing: 'Investing',
  financing: 'Financing',
  credit: 'Credit card movements',
  other: 'Other transfers',
} as const
export type Metric = keyof typeof metrics
export const detailSchema = z.object({
  total: minor,
  count: z.string().regex(/^\d+$/),
  more: z.boolean(),
  rows: z.array(
    z.object({
      key: z.string(),
      linkId: z.uuid(),
      linkKind: z.enum(['wallet', 'activity']),
      date: z.iso.date(),
      label: z.string(),
      group: z.string().nullable(),
      amount: minor,
      reversal: z.boolean(),
    }),
  ),
})
export const exportSchema = z.object({
  format: z.literal('money-tracker-personal-data'),
  version: z.literal(1),
  generatedAt: z.string(),
  currency: z.literal('PHP'),
  minorDigits: z.literal(2),
  counts: z.record(z.string(), z.number().int().nonnegative()),
  data: z.record(z.string(), z.array(z.json())),
})
export type Report = z.infer<typeof reportSchema>
export type Category = z.infer<typeof categorySchema>
export type Selection = { metric: Metric; category?: Category }
export type Series = 'income' | 'expenses' | 'movement'

export function monthName(month: string, format: 'long' | 'short' = 'long') {
  return new Intl.DateTimeFormat('en-PH', {
    month: format,
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(month + 'T00:00:00Z'))
}
export function moveMonth(month: string, by: number) {
  const day = new Date(month + 'T00:00:00Z')
  day.setUTCMonth(day.getUTCMonth() + by)
  return day.toISOString().slice(0, 10)
}
export function monthInput(value: string, current: string) {
  const month = value + '-01'
  return /^\d{4}-\d{2}$/.test(value) &&
    z.iso.date().safeParse(month).success &&
    month >= '0001-01-01' &&
    month <= current
    ? month
    : null
}
function magnitude(value: bigint) {
  return value < 0n ? -value : value
}
export function peak(values: string[]) {
  return values.reduce((max, value) => {
    const amount = magnitude(BigInt(value))
    return amount > max ? amount : max
  }, 0n)
}
export function barPercent(value: string, scale: bigint) {
  if (scale <= 0n) return 0
  const amount = magnitude(BigInt(value))
  return Number(amount >= scale ? 1000n : (amount * 1000n) / scale) / 10
}

export function weeklyTotals(days: Report['days']) {
  const weeks = new Map<number, { start: string; end: string; income: bigint; expenses: bigint }>()
  for (const day of days) {
    const week = Math.min(Math.floor((Number(day.date.slice(-2)) - 1) / 7) + 1, 4)
    const total = weeks.get(week) ?? { start: day.date, end: day.date, income: 0n, expenses: 0n }
    total.end = day.date
    total.income += BigInt(day.income)
    total.expenses += BigInt(day.expenses)
    weeks.set(week, total)
  }
  return [...weeks].map(([week, total]) => ({
    week,
    start: total.start,
    end: total.end,
    income: String(total.income),
    expenses: String(total.expenses),
  }))
}
