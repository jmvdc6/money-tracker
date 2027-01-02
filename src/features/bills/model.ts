import { z } from 'zod'
import { parseAmount } from '@/features/accounts/model'

const date = z.iso.date()
const id = z.uuid()
const minor = z.string().regex(/^[1-9]\d*$/)
const kind = z.enum(['expense', 'income', 'transfer'])
const category = z.enum(['bill', 'subscription', 'recurring'])
const cadence = z.enum(['once', 'days', 'weeks', 'months', 'years'])
const state = z.enum(['active', 'paused', 'ended'])
const status = z.enum(['upcoming', 'due', 'late', 'paid', 'skipped', 'cancelled'])
const weekday = z.number().int().min(1).max(7)

const templateSchema = z.object({
  name: z.string(),
  kind,
  category,
  amount: minor,
  walletId: id,
  destinationId: id.nullable(),
  labelId: id.nullable(),
  auto: z.boolean(),
})
const ruleSchema = z.object({
  anchor: date,
  finish: date.nullable(),
  cadence,
  step: z.number().int().min(1).max(366),
  weekdays: z.array(weekday).max(7),
})
const scheduleSchema = ruleSchema.extend({
  id,
  version: z.number().int().positive(),
  state,
  template: templateSchema,
  preview: z.array(date),
})
const occurrenceSchema = z.object({
  id,
  scheduleId: id,
  version: z.number().int().positive(),
  template: templateSchema,
  nominal: date,
  due: date,
  status,
  review: z.boolean(),
  history: z.array(z.object({ id, date, voided: z.boolean() })),
})
export const listSchema = z.object({
  schedules: z.array(scheduleSchema),
  rows: z.array(occurrenceSchema),
  more: z.boolean(),
})
export const detailSchema = z.object({
  schedule: scheduleSchema,
  rows: z.array(occurrenceSchema),
  more: z.boolean(),
  candidates: z.array(z.object({ id, date, note: z.string() })),
})
export const syncSchema = z.object({ more: z.boolean(), posted: z.number().int().nonnegative() })

export type BillSchedule = z.infer<typeof scheduleSchema>
export type Occurrence = z.infer<typeof occurrenceSchema>
export type BillDetail = z.infer<typeof detailSchema>
export type Template = z.infer<typeof templateSchema>
export type Rule = z.infer<typeof ruleSchema>
export type BillKind = z.infer<typeof kind>
export type BillCategory = z.infer<typeof category>
export type BillView =
  'schedules' | 'subscriptions' | 'upcoming' | 'late' | 'paid' | 'skipped' | 'reminders'
type Target = { id: string; version: number; occurrenceId: string }
export type BillCommand =
  | ({ action: 'create' } & Template & Rule)
  | ({ action: 'edit'; id: string; version: number } & Template & Rule)
  | { action: 'pause' | 'resume' | 'end'; id: string; version: number }
  | ({ action: 'skip' | 'reopen' } & Target)
  | ({ action: 'match'; activityId: string } & Target)
  | ({ action: 'reschedule'; date: string } & Target)
  | ({ action: 'pay'; date: string; confirmNew: boolean } & Target)

export const statusNames: Record<Occurrence['status'], string> = {
  upcoming: 'Upcoming',
  due: 'Due today',
  late: 'Overdue',
  paid: 'Paid',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
}
export const categoryNames: Record<BillCategory, string> = {
  bill: 'Bill',
  subscription: 'Subscription',
  recurring: 'Recurring transaction',
}
export const cadenceNames: Record<Rule['cadence'], string> = {
  once: 'One time',
  days: 'Days',
  weeks: 'Weeks',
  months: 'Months',
  years: 'Years',
}
export const weekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

export function isDay(value: string) {
  return date.safeParse(value).success && !value.startsWith('0000')
}

export function makeRule(raw: Rule) {
  if (
    !ruleSchema.safeParse(raw).success ||
    !isDay(raw.anchor) ||
    (raw.finish && (!isDay(raw.finish) || raw.finish < raw.anchor))
  )
    throw Error('Check the dates and choose an interval from 1 to 366.')
  return raw
}

export function makeTemplate(values: Omit<Template, 'amount'> & { amount: string }) {
  const name = values.name.trim()
  if (!name || name.length > 64 || /\p{Cc}/u.test(name))
    throw Error('Enter a name of 1 to 64 characters.')
  const amount = parseAmount(values.amount)
  if (!amount || BigInt(amount) <= 0n)
    throw Error('Enter a positive amount with up to two decimal places.')
  const template = { ...values, name, amount }
  if (!templateSchema.safeParse(template).success) throw Error('Choose the wallet and category.')
  if (
    template.kind === 'transfer' &&
    (!template.destinationId || template.walletId === template.destinationId)
  )
    throw Error('Choose a different destination wallet.')
  if (template.kind !== 'transfer' && !template.labelId) throw Error('Choose a category.')
  return template
}

export function decimal(value: string) {
  const n = BigInt(value)
  return (n / 100n).toString() + '.' + (n % 100n).toString().padStart(2, '0')
}

const dayMs = 86_400_000
const dayNumber = (iso: string) => Date.parse(iso + 'T00:00:00Z') / dayMs

function monthDate(month: number, anchorDay: number) {
  const year = Math.floor(month / 12)
  if (year > 9999) return ''
  const m = (month % 12) + 1
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return (
    String(year).padStart(4, '0') +
    '-' +
    String(m).padStart(2, '0') +
    '-' +
    String(Math.min(anchorDay, days[m - 1] ?? 31)).padStart(2, '0')
  )
}

export function previewDates(rule: Rule, from: string) {
  if (!isDay(rule.anchor) || !Number.isInteger(rule.step) || rule.step < 1 || rule.step > 366)
    return []
  const first = rule.anchor > from ? rule.anchor : from
  const end = rule.finish ?? '9999-12-31'
  if (end < first) return []
  if (rule.cadence === 'once') return rule.anchor >= first ? [rule.anchor] : []
  if (rule.cadence === 'months' || rule.cadence === 'years') {
    const month = (value: string) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1
    const stride = rule.step * (rule.cadence === 'years' ? 12 : 1)
    const start = month(rule.anchor)
    const offset = Math.floor((month(first) - start) / stride)
    return Array.from({ length: 4 }, (_, index) =>
      monthDate(start + (offset + index) * stride, Number(rule.anchor.slice(8))),
    )
      .filter((day) => day >= first && day <= end)
      .slice(0, 3)
  }
  const anchor = dayNumber(rule.anchor)
  const isoDay = ((((anchor + 3) % 7) + 7) % 7) + 1
  const stride = rule.cadence === 'days' ? rule.step : rule.step * 7
  const offsets = rule.weekdays.length ? rule.weekdays : [isoDay]
  const bases = rule.cadence === 'days' ? [anchor] : offsets.map((day) => anchor - isoDay + day)
  return bases
    .flatMap((base) => {
      const start = Math.max(0, Math.ceil((dayNumber(first) - base) / stride))
      return Array.from({ length: 3 }, (_, index) => base + (start + index) * stride)
    })
    .filter((day) => day <= dayNumber(end))
    .sort((a, b) => a - b)
    .slice(0, 3)
    .map((day) => new Date(day * dayMs).toISOString().slice(0, 10))
}

export function billError(code: string) {
  if (code === 'PT428') return 'Match the existing transaction or confirm a separate payment.'
  if (code === 'PT409' || code === '40001')
    return 'This schedule or occurrence changed. Refresh its current status.'
  if (code === 'P0002') return 'The schedule, wallet or matching transaction is unavailable.'
  if (['22023', '22003', '22007', '22008', '22P02', '23514', '23502'].includes(code))
    return 'Check the dates, amount, active wallets and category.'
  return 'The change could not be confirmed. Retry the same action or review the current status.'
}
