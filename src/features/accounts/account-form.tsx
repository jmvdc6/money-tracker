import { useState } from 'react'
import { useForm, useStore } from '@tanstack/react-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  defaultGroup,
  kindSchema,
  kinds,
  liquid,
  parseAmount,
  pesos,
  today,
  type Wallet,
  type Command,
  type Kind,
} from './model'

const control =
  'mt-1.5 block w-full min-w-0 rounded-control border border-muted-foreground/60 bg-card p-3 text-base font-normal'
const validName = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^\p{Cc}]+$/u)

export function AccountForm({
  mode,
  wallet,
  all,
  save,
  pending,
  error,
}: {
  mode: 'create' | 'edit' | 'correct'
  wallet: Wallet | undefined
  all: Wallet[]
  save: (request: Command) => void
  pending: boolean
  error: string | undefined
}) {
  const [problem, setProblem] = useState('')
  const [version] = useState(wallet?.version)
  const create = mode === 'create',
    correct = mode === 'correct'
  const initialKind: Kind = wallet?.kind ?? 'cash'
  const defaults = {
    name: wallet?.name ?? '',
    group: wallet?.group ?? '',
    available: wallet?.available ?? true,
    kind: initialKind,
    customType: wallet?.customType ?? '',
    class: wallet?.class ?? 'asset',
    amount: '',
    date: today(),
  }
  const form = useForm({
    defaultValues: defaults,
    onSubmit: ({ value }) => {
      setProblem('')
      if (!correct && (!validName.safeParse(value.name).success || value.group.trim().length > 40))
        return setProblem('Enter a name up to 60 characters and a group up to 40.')
      if (
        create &&
        value.kind === 'custom' &&
        !validName.max(40).safeParse(value.customType).success
      )
        return setProblem('Enter a custom type up to 40 characters.')
      const details = {
        name: value.name.trim(),
        group: value.group.trim(),
        available: canInclude && value.available,
      }
      if (!create && (!wallet || version !== wallet.version))
        return setProblem('This account has changed. Reload to use the latest version.')
      if (mode === 'edit' && wallet)
        return save({ action: 'edit', id: wallet.id, version: wallet.version, ...details })
      if (
        !z.iso.date().safeParse(value.date).success ||
        value.date > today() ||
        (wallet && value.date < wallet.openedOn)
      )
        return setProblem('Choose a valid date from opening through today.')
      if (amount === null || (liability && create && raw?.startsWith('-')))
        return setProblem(
          'Use a valid peso amount with up to two decimal places. Enter opening debt as a positive amount.',
        )
      if (create)
        save({
          action: 'create',
          ...details,
          kind: value.kind,
          customType: value.kind === 'custom' ? value.customType.trim() : '',
          class: liability ? 'liability' : 'asset',
          amount,
          date: value.date,
        })
      else if (wallet)
        save({
          action: 'correct',
          id: wallet.id,
          version: wallet.version,
          amount,
          date: value.date,
        })
    },
  })
  const fields = useStore(form.store, (state) => state.values)
  const liability =
    fields.kind === 'credit_card' || (fields.kind === 'custom' && fields.class === 'liability')
  const canInclude = !liability && liquid(fields.kind)
  const raw = parseAmount(fields.amount)
  const amount = raw === null ? null : liability && create && BigInt(raw) > 0n ? '-' + raw : raw
  const title = create ? 'Add account' : correct ? 'Correct balance' : 'Edit account'
  const returnTo = wallet ? '/accounts/' + wallet.id : '/accounts'
  const group = defaultGroup(fields.kind, liability)
  return (
    <section className="mx-auto max-w-xl">
      <Link className="auth-link" to={returnTo}>
        ← {wallet?.name ?? 'Accounts'}
      </Link>
      <h1 className="mb-5 text-3xl font-semibold tracking-tight">{title}</h1>
      <form
        className="grid gap-5 rounded-panel border bg-card p-5 md:p-7"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!pending) void form.handleSubmit()
        }}
      >
        {!correct && (
          <>
            <label className="font-medium">
              Account name
              <input
                required
                maxLength={60}
                autoComplete="off"
                placeholder="e.g. Everyday cash"
                className={control}
                value={fields.name}
                onChange={(event) => form.setFieldValue('name', event.target.value)}
              />
            </label>
            {create ? (
              <label className="font-medium">
                Account type
                <select
                  className={control}
                  value={fields.kind}
                  onChange={(event) => {
                    const kind = kindSchema.parse(event.target.value)
                    form.setFieldValue('kind', kind)
                    form.setFieldValue('available', ['cash', 'bank', 'e_wallet'].includes(kind))
                  }}
                >
                  {kindSchema.options.map((kind) => (
                    <option key={kind} value={kind}>
                      {kinds[kind]}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm text-muted-foreground">
                The type and opening entry stay fixed. Use a balance correction to record a
                difference.
              </p>
            )}
            {create && fields.kind === 'custom' && (
              <>
                <label className="font-medium">
                  Custom type name
                  <input
                    list="saved-types"
                    className={control}
                    value={fields.customType}
                    maxLength={40}
                    onChange={(event) => {
                      const name = event.target.value
                      form.setFieldValue('customType', name)
                      const existing = all.find((item) => item.customType === name)
                      if (existing) form.setFieldValue('class', existing.class)
                    }}
                  />
                </label>
                <datalist id="saved-types">
                  {[...new Set(all.map((w) => w.customType))].map(
                    (t) => t && <option key={t} value={t} />,
                  )}
                </datalist>
                <label className="font-medium">
                  Accounting class
                  <select
                    className={control}
                    value={fields.class}
                    onChange={(event) =>
                      form.setFieldValue(
                        'class',
                        event.target.value === 'asset' ? 'asset' : 'liability',
                      )
                    }
                  >
                    <option value="asset">Asset</option>
                    <option value="liability">Liability</option>
                  </select>
                </label>
              </>
            )}
            <label className="font-medium">
              Group (optional)
              <input
                className={control}
                placeholder={group}
                list="groups"
                maxLength={40}
                value={fields.group}
                onChange={(event) => form.setFieldValue('group', event.target.value)}
              />
            </label>
            <datalist id="groups">
              {[...new Set(all.map((w) => w.group))].map((t) => t && <option key={t} value={t} />)}
            </datalist>
            {canInclude && (
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input
                  type="checkbox"
                  checked={fields.available}
                  className="size-5 accent-primary"
                  onChange={(event) => form.setFieldValue('available', event.target.checked)}
                />
                Include in available balance
              </label>
            )}
          </>
        )}
        {mode !== 'edit' && (
          <>
            {correct && (
              <p className="text-muted-foreground">
                Enter the closing balance for the selected day. Later changes still apply. Use a
                minus sign for money owed.
              </p>
            )}
            <label className="font-medium">
              {correct ? 'Correction date' : 'Opening date'}
              <input
                type="date"
                className={control}
                min={wallet?.openedOn}
                max={today()}
                value={fields.date}
                onChange={(event) => form.setFieldValue('date', event.target.value)}
              />
            </label>
            <label className="font-medium">
              {correct
                ? 'Closing balance (PHP)'
                : liability
                  ? 'Amount owed (PHP)'
                  : 'Opening balance (PHP)'}
              <input
                inputMode="decimal"
                autoComplete="off"
                className={control}
                value={fields.amount}
                maxLength={32}
                placeholder="0.00"
                onChange={(event) => form.setFieldValue('amount', event.target.value)}
              />
            </label>
            <div aria-live="polite" className="rounded-control bg-muted p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>{correct ? 'Target balance' : 'Opening position'}</span>
                <strong>{amount === null ? '—' : pesos(amount)}</strong>
              </div>
              <p className="mt-1 text-muted-foreground">
                {correct
                  ? 'The difference is recorded as an adjustment.'
                  : 'Opening balances are excluded from income and spending.'}
              </p>
            </div>
          </>
        )}
        {(problem || error) && (
          <p role="alert" className="text-expense">
            {problem || error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-4">
          <Button asChild variant="ghost">
            <Link to={returnTo}>Cancel</Link>
          </Button>
          <Button disabled={pending} type="submit">
            {pending
              ? 'Saving…'
              : create
                ? 'Create account'
                : correct
                  ? 'Save correction'
                  : 'Save changes'}
          </Button>
        </div>
      </form>
    </section>
  )
}
