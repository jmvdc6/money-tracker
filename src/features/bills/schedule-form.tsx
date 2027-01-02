import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { dayLabel, today, type Wallet } from '@/features/accounts/model'
import type { Label } from '@/features/classification/model'
import {
  cadenceNames,
  categoryNames,
  decimal,
  makeRule,
  makeTemplate,
  previewDates,
  weekdays,
  type BillCategory,
  type BillCommand,
  type BillKind,
  type BillSchedule,
  type Rule,
} from './model'

export const billField = 'grid min-w-0 gap-1 text-sm font-semibold'

const kinds: Record<BillKind, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
}

function readText(form: FormData, name: string) {
  const value = form.get(name)
  return typeof value === 'string' ? value : ''
}

export function ScheduleForm({
  schedule,
  wallets,
  labels,
  save,
  pending,
  error,
}: {
  schedule: BillSchedule | undefined
  wallets: Wallet[]
  labels: Label[]
  save: (command: BillCommand) => void
  pending: boolean
  error: string | undefined
}) {
  const [cadence, setCadence] = useState<Rule['cadence']>(schedule?.cadence ?? 'months')
  const [anchor, setAnchor] = useState(schedule?.anchor ?? today())
  const [finish, setFinish] = useState(schedule?.finish ?? '')
  const [step, setStep] = useState(String(schedule?.step ?? 1))
  const [days, setDays] = useState(schedule?.weekdays ?? [])
  const [kind, setKind] = useState<BillKind>(schedule?.template.kind ?? 'expense')
  const [walletId, setWallet] = useState(schedule?.template.walletId ?? '')
  const [invalid, setInvalid] = useState('')
  const template = schedule?.template
  const rule = {
    cadence,
    anchor,
    finish: cadence === 'once' ? null : finish || null,
    step: cadence === 'once' ? 1 : Number(step),
    weekdays: cadence === 'weeks' ? days : [],
  }
  const upcoming = previewDates(rule, today())
  const sources = wallets.filter(
    (wallet) => !wallet.archived && (kind !== 'income' || wallet.class === 'asset'),
  )
  const source = sources.find((wallet) => wallet.id === walletId)
  const destinations = wallets.filter(
    (wallet) =>
      !wallet.archived &&
      wallet.id !== walletId &&
      (source?.class !== 'liability' || wallet.class === 'asset'),
  )
  return (
    <form
      className="panel max-w-3xl"
      onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        try {
          const fields = makeTemplate({
            name: readText(values, 'name'),
            kind,
            category: readText(values, 'type') as BillCategory,
            amount: readText(values, 'amount'),
            walletId,
            destinationId: kind === 'transfer' ? readText(values, 'destination') || null : null,
            labelId: kind === 'transfer' ? null : readText(values, 'label') || null,
            auto: values.has('auto'),
          })
          const dates = makeRule(rule)
          setInvalid('')
          save(
            schedule
              ? { ...fields, ...dates, action: 'edit', id: schedule.id, version: schedule.version }
              : { ...fields, ...dates, action: 'create' },
          )
        } catch (cause) {
          setInvalid(cause instanceof Error ? cause.message : 'Check the schedule details.')
        }
      }}
    >
      <fieldset className="grid min-w-0 gap-4" disabled={pending} aria-busy={pending}>
        <label className={billField}>
          Name
          <input
            className="field-input"
            name="name"
            defaultValue={template?.name}
            maxLength={64}
            required
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={billField}>
            Schedule type
            <select className="field-input" name="type" defaultValue={template?.category ?? 'bill'}>
              {Object.entries(categoryNames).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label className={billField}>
            Transaction type
            <select
              className="field-input"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as BillKind)
                setWallet('')
              }}
            >
              {Object.entries(kinds).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label className={billField}>
            Amount (PHP)
            <input
              className="field-input"
              name="amount"
              defaultValue={template ? decimal(template.amount) : ''}
              inputMode="decimal"
              maxLength={32}
              required
            />
          </label>
          <label className={billField}>
            {kind === 'transfer' ? 'From wallet' : 'Wallet'}
            <select
              className="field-input"
              value={walletId}
              onChange={(event) => setWallet(event.target.value)}
              required
            >
              <option value="">Choose a wallet</option>
              {sources.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </select>
          </label>
          {kind === 'transfer' ? (
            <label className={billField}>
              Destination wallet
              <select
                key={walletId}
                className="field-input"
                name="destination"
                defaultValue={template?.destinationId ?? ''}
                required
              >
                <option value="">Choose a wallet</option>
                {destinations.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className={billField}>
              Category
              <select
                key={kind}
                className="field-input"
                name="label"
                defaultValue={template?.labelId ?? ''}
                required
              >
                <option value="">Choose a category</option>
                {labels
                  .filter((label) => label.kind === kind && !label.archived)
                  .map((label) => (
                    <option key={label.id} value={label.id}>
                      {label.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className={billField}>
            Frequency
            <select
              className="field-input"
              value={cadence}
              onChange={(event) => setCadence(event.target.value as Rule['cadence'])}
            >
              {Object.entries(cadenceNames).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          {cadence !== 'once' && (
            <label className={billField}>
              Repeat interval
              <input
                className="field-input"
                type="number"
                min={1}
                max={366}
                required
                value={step}
                onChange={(event) => setStep(event.target.value)}
              />
            </label>
          )}
          <label className={billField}>
            First due date
            <input
              className="field-input"
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={anchor}
              onChange={(event) => setAnchor(event.target.value)}
              required
            />
          </label>
          {cadence !== 'once' && (
            <label className={billField}>
              End date (optional)
              <input
                className="field-input"
                type="date"
                min={anchor}
                max="9999-12-31"
                value={finish}
                onChange={(event) => setFinish(event.target.value)}
              />
            </label>
          )}
        </div>
        {cadence === 'weeks' && (
          <fieldset className="mt-1 min-w-0">
            <legend className="text-sm font-semibold">Days of the week</legend>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {weekdays.map((name, index) => (
                <label className="inline-flex min-h-10 items-center gap-2 text-sm" key={name}>
                  <input
                    type="checkbox"
                    checked={days.includes(index + 1)}
                    onChange={(event) =>
                      setDays(
                        event.target.checked
                          ? [...days, index + 1]
                          : days.filter((day) => day !== index + 1),
                      )
                    }
                  />
                  {name}
                </label>
              ))}
            </div>
            {days.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Repeats on the weekday of the first due date.
              </p>
            )}
          </fieldset>
        )}
        {upcoming.length > 0 && (
          <div className="grid gap-1 text-sm">
            <strong>{schedule ? 'Next dates for this rule' : 'Next dates'}</strong>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
              {upcoming.map((day) => (
                <li key={day}>{dayLabel(day)}</li>
              ))}
            </ul>
          </div>
        )}
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="auto" defaultChecked={template?.auto ?? false} />
          Post due transactions when the app opens
        </label>
        <p className="text-sm text-muted-foreground">
          Automatic posting records due transactions in Money Tracker only.
        </p>
        {schedule && (
          <p className="text-sm text-muted-foreground">
            This edits future scheduled dates. Posted payments and past occurrences keep their
            history.
          </p>
        )}
        {(invalid || error) && (
          <p className="text-sm text-expense" role="alert">
            {invalid || error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{pending ? 'Saving…' : 'Save schedule'}</Button>
          <Button asChild variant="outline">
            <Link to={schedule ? '/bills/' + schedule.id : '/recurring'}>Cancel</Link>
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
