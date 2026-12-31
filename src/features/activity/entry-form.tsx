import { cloneElement, useId, useRef, useState, type ReactElement } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import {
  archiveReason,
  dayLabel,
  parseAmount,
  pesos,
  today,
  type Wallet,
} from '@/features/accounts/model'
import { LabelForm } from '@/features/classification/label-form'
import type { Label, LabelCommand } from '@/features/classification/model'
import type { LabelStore } from '@/features/classification/store'
import {
  activityKind,
  decimal,
  draftFrom,
  entryCommand,
  isCredit,
  isMovement,
  kindNames,
  newPart,
  positive,
  type Command,
  type Detail,
  type Draft,
} from './model'

export const fieldClass =
  'min-h-11 w-full min-w-0 rounded-control border border-muted-foreground/60 bg-card px-3 py-2 font-normal'
export function Field({
  label,
  children,
}: {
  label: string
  children: ReactElement<{ id?: string }>
}) {
  const id = useId()
  return (
    <div className="grid min-w-0 gap-1.5">
      <label className="font-medium" htmlFor={id}>
        {label}
      </label>
      {cloneElement(children, { id })}
    </div>
  )
}

export function EntryForm({
  wallets,
  labels,
  labelStore,
  owner,
  defaultWallet,
  detail,
  origin,
  pending,
  error,
  onSave,
  reload,
}: {
  wallets: Wallet[]
  labels: Label[]
  labelStore: LabelStore
  owner: string
  defaultWallet: string
  detail?: Detail
  origin?: Detail
  pending: boolean
  error: string | undefined
  onSave: (command: Command) => void
  reload: () => Promise<Detail | undefined>
}) {
  const [draft, setDraft] = useState(() => draftFrom(defaultWallet, detail, origin))
  const [problem, setProblem] = useState('')
  const [initialVersion, setInitialVersion] = useState(detail?.version)
  const [quickPart, setQuickPart] = useState<string | null>(null)
  const quickOperation = useRef<{ key: string; input: string } | null>(null)
  const cache = useQueryClient()
  const mode = draft.kind
  const movement = isMovement(mode),
    credit = isCredit(mode)
  const walletOptions = wallets.filter(
    (wallet) =>
      !wallet.archived &&
      ((mode !== 'income' && mode !== 'card_payment') || wallet.class === 'asset'),
  )
  const destinationOptions = wallets.filter(
    (wallet) =>
      !wallet.archived &&
      wallet.id !== draft.walletId &&
      (mode !== 'card_payment' || wallet.kind === 'credit_card'),
  )
  const categoryOptions = labels.filter(
    (label) => label.kind === (mode === 'income' ? 'income' : 'expense') && !label.archived,
  )
  const tags = labels.filter((label) => label.kind === 'tag' && !label.archived)
  const parents = new Map(labels.map((label) => [label.id, label.name]))
  const total = positive(draft.amount)
  const remaining =
    total === null
      ? null
      : BigInt(total) -
        draft.parts.reduce((sum, item) => sum + BigInt(parseAmount(item.amount) ?? '0'), 0n)
  const refundLine = origin?.refundable.find((line) => String(line.line) === draft.originLine)
  const source = wallets.find((wallet) => wallet.id === draft.walletId)
  const destination = wallets.find((wallet) => wallet.id === draft.destinationId)
  const back = detail
    ? '/transactions/' + detail.id
    : origin
      ? '/transactions/' + origin.id
      : '/transactions'
  const title = detail
    ? 'Edit ' + kindNames[detail.kind].toLowerCase()
    : origin
      ? 'Refund or reimburse'
      : 'Add transaction'

  function update<Key extends keyof Draft>(key: Key, value: Draft[Key]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }
  function changePart(key: string, patch: { labelId?: string; amount?: string }) {
    setDraft((current) => ({
      ...current,
      parts: current.parts.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }))
  }
  const quick = useMutation({
    mutationFn: (request: LabelCommand) => {
      const input = JSON.stringify(request)
      if (quickOperation.current?.input !== input)
        quickOperation.current = { key: crypto.randomUUID(), input }
      return labelStore.save(quickOperation.current.key, request)
    },
    onSuccess: async (id) => {
      await cache.invalidateQueries({ queryKey: [owner, 'labels'] })
      if (quickPart) changePart(quickPart, { labelId: id })
      quickOperation.current = null
      setQuickPart(null)
    },
  })
  function submit() {
    setProblem('')
    try {
      if (detail && initialVersion !== detail.version)
        throw Error('The transaction changed. Reload the latest revision before saving.')
      if (!walletOptions.some((wallet) => wallet.id === draft.walletId))
        throw Error('Choose an active source wallet.')
      if (movement && !destinationOptions.some((wallet) => wallet.id === draft.destinationId))
        throw Error('Choose an active destination wallet.')
      if (
        !movement &&
        !credit &&
        draft.parts.some(
          (part) => !categoryOptions.some((category) => category.id === part.labelId),
        )
      )
        throw Error('Choose an active category for each line.')
      if (draft.tags.some((id) => !tags.some((tag) => tag.id === id)))
        throw Error('Remove archived tags before saving the replacement.')
      onSave(entryCommand(draft, detail, origin))
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'Check the transaction details.')
    }
  }
  async function reloadDraft() {
    const latest = await reload()
    if (latest) {
      setDraft(draftFrom(defaultWallet, latest))
      setInitialVersion(latest.version)
      setProblem('')
    }
  }
  return (
    <section className="max-w-2xl">
      <Link to={back} className="auth-link gap-2">
        <ArrowLeft size={18} aria-hidden />
        {detail || origin ? 'Transaction' : 'Activity'}
      </Link>
      <h1 className="mb-5 text-3xl font-semibold tracking-tight">{title}</h1>
      <form
        className="grid gap-5 rounded-panel border bg-card p-4 sm:p-7"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!pending) submit()
        }}
      >
        {walletOptions.length === 0 && (
          <p className="rounded-control bg-muted p-3">
            Add or restore an eligible wallet first.{' '}
            <Link className="auth-link" to="/accounts">
              Open accounts
            </Link>
          </p>
        )}
        {!detail && (
          <Field label="Transaction type">
            <select
              className={fieldClass}
              value={mode}
              onChange={(e) => {
                const kind = activityKind.parse(e.target.value)
                setDraft((current) => ({ ...current, kind, parts: [newPart()], destinationId: '' }))
              }}
            >
              {(origin
                ? (['refund', 'reimbursement'] as const)
                : (['expense', 'income', 'transfer', 'card_payment'] as const)
              ).map((kind) => (
                <option key={kind} value={kind}>
                  {kindNames[kind]}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Amount (PHP)">
          <input
            className={fieldClass + ' text-2xl tabular-nums'}
            inputMode="decimal"
            placeholder="0.00"
            maxLength={32}
            value={draft.amount}
            onChange={(e) => update('amount', e.target.value)}
            required
          />
        </Field>
        <div className="grid gap-4 @min-[32rem]:grid-cols-2">
          <Field label={movement ? 'From wallet' : credit ? 'Receiving wallet' : 'Wallet'}>
            <select
              className={fieldClass}
              value={draft.walletId}
              onChange={(e) => update('walletId', e.target.value)}
            >
              <option value="">Choose wallet</option>
              {!walletOptions.some((wallet) => wallet.id === draft.walletId) && source && (
                <option value={source.id} disabled>
                  {source.name} · unavailable
                </option>
              )}
              {walletOptions.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input
              type="date"
              className={fieldClass}
              value={draft.date}
              min={source?.openedOn}
              max={today()}
              onChange={(e) => update('date', e.target.value)}
            />
          </Field>
        </div>
        {movement && (
          <>
            <Field label={mode === 'card_payment' ? 'Credit card' : 'To wallet'}>
              <select
                className={fieldClass}
                value={draft.destinationId}
                onChange={(e) => update('destinationId', e.target.value)}
              >
                <option value="">Choose destination</option>
                {!destinationOptions.some((wallet) => wallet.id === draft.destinationId) &&
                  destination && (
                    <option value={destination.id} disabled>
                      {destination.name} · unavailable
                    </option>
                  )}
                {destinationOptions.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </Field>
            <details open={draft.fee ? true : undefined} className="rounded-control border p-3">
              <summary className="min-h-10 cursor-pointer font-medium">Add a fee</summary>
              <div className="mt-3 grid gap-4 @min-[32rem]:grid-cols-2">
                <Field label="Fee (PHP)">
                  <input
                    className={fieldClass}
                    inputMode="decimal"
                    value={draft.fee}
                    onChange={(e) => update('fee', e.target.value)}
                  />
                </Field>
                <Field label="Fee category">
                  <select
                    className={fieldClass}
                    value={draft.feeCategory}
                    onChange={(e) => update('feeCategory', e.target.value)}
                  >
                    <option value="">Choose category</option>
                    {categoryOptions.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </details>
          </>
        )}
        {origin && (
          <>
            <p className="text-muted-foreground">
              Original expense of {pesos(origin.current.payload.amount)} on{' '}
              {dayLabel(origin.current.date)}.
            </p>
            <Field label="Original expense line">
              <select
                className={fieldClass}
                value={draft.originLine}
                onChange={(e) => update('originLine', e.target.value)}
              >
                <option value="">Select a line</option>
                {origin.refundable.map((line) => (
                  <option key={line.line} value={line.line} disabled={line.remaining === '0'}>
                    {line.name} · {pesos(line.remaining)} remaining
                  </option>
                ))}
              </select>
            </Field>
            {refundLine && (
              <p className="text-sm text-muted-foreground">
                {pesos(refundLine.remaining)} available to credit.
              </p>
            )}
          </>
        )}
        {!movement && !credit && (
          <fieldset className="grid min-w-0 gap-3">
            <legend className="mb-2 font-semibold">
              {draft.parts.length > 1 ? 'Split categories' : 'Category'}
            </legend>
            {draft.parts.map((item, index) => (
              <div key={item.key} className="grid rounded-control border p-3 gap-3">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field
                      label={draft.parts.length > 1 ? 'Category ' + (index + 1) : 'Choose category'}
                    >
                      <select
                        className={fieldClass}
                        value={item.labelId}
                        onChange={(e) => changePart(item.key, { labelId: e.target.value })}
                      >
                        <option value="">Select category</option>
                        {!categoryOptions.some((label) => label.id === item.labelId) &&
                          parents.has(item.labelId) && (
                            <option value={item.labelId} disabled>
                              {parents.get(item.labelId)} · archived
                            </option>
                          )}
                        {categoryOptions.map((label) => (
                          <option key={label.id} value={label.id}>
                            {label.parentId ? parents.get(label.parentId) + ' / ' : ''}
                            {label.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={'Create category for line ' + (index + 1)}
                    onClick={() => {
                      quick.reset()
                      setQuickPart(item.key)
                    }}
                  >
                    <Plus aria-hidden />
                  </Button>
                  {draft.parts.length > 1 && (
                    <Button
                      variant="ghost"
                      type="button"
                      aria-label={'Remove split ' + (index + 1)}
                      onClick={() =>
                        update(
                          'parts',
                          draft.parts.filter((part) => part.key !== item.key),
                        )
                      }
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </div>
                {draft.parts.length > 1 && (
                  <Field label={'Split amount ' + (index + 1)}>
                    <input
                      className={fieldClass}
                      inputMode="decimal"
                      value={item.amount}
                      onChange={(e) => changePart(item.key, { amount: e.target.value })}
                    />
                  </Field>
                )}
              </div>
            ))}
            {draft.parts.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p aria-live="polite">
                  {remaining === null
                    ? 'Enter the total amount'
                    : remaining === 0n
                      ? 'Split matches total'
                      : (remaining < 0n ? 'Over by ' : 'Remaining ') +
                        pesos((remaining < 0n ? -remaining : remaining).toString())}
                </p>
                {remaining !== null && remaining > 0n && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      const last = draft.parts.at(-1)
                      if (last)
                        changePart(last.key, {
                          amount: decimal(
                            (BigInt(parseAmount(last.amount) ?? '0') + remaining).toString(),
                          ),
                        })
                    }}
                  >
                    Assign remainder
                  </Button>
                )}
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              disabled={draft.parts.length >= 20}
              className="w-fit"
              onClick={() => {
                const initial =
                  draft.parts.length === 1
                    ? draft.parts.map((item) => ({ ...item, amount: '' }))
                    : draft.parts
                update('parts', [...initial, newPart()])
              }}
            >
              <Plus aria-hidden />
              Add split
            </Button>
          </fieldset>
        )}
        {labels.some((label) => label.kind === 'tag') && (
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-1 font-medium">Tags</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {labels
                .filter(
                  (label) =>
                    label.kind === 'tag' && (!label.archived || draft.tags.includes(label.id)),
                )
                .map((label) => (
                  <label key={label.id} className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={draft.tags.includes(label.id)}
                      disabled={!draft.tags.includes(label.id) && draft.tags.length >= 10}
                      onChange={(e) =>
                        update(
                          'tags',
                          e.target.checked
                            ? [...draft.tags, label.id]
                            : draft.tags.filter((id) => id !== label.id),
                        )
                      }
                    />
                    {label.name}
                    {label.archived ? ' (archived)' : ''}
                  </label>
                ))}
            </div>
          </fieldset>
        )}
        <Field label="Note (optional)">
          <textarea
            className={fieldClass}
            rows={2}
            maxLength={500}
            value={draft.note}
            onChange={(e) => update('note', e.target.value)}
          />
        </Field>
        {detail && (
          <p className="text-sm text-muted-foreground">
            Saving reverses the previous entry and records this replacement.
          </p>
        )}
        {total && source && (
          <p className="rounded-control bg-muted p-3 text-sm">
            {source.name} {credit || mode === 'income' ? 'increases' : 'decreases'} by{' '}
            {pesos(
              (BigInt(total) + (movement ? BigInt(parseAmount(draft.fee) ?? '0') : 0n)).toString(),
            )}
            .
            {destination && movement
              ? ' ' + destination.name + ' increases by ' + pesos(total) + '.'
              : ''}
          </p>
        )}
        {source?.archived && (
          <p className="text-sm text-warning">
            Restore {source.name} before changing this transaction. {archiveReason(source)}
          </p>
        )}
        {(problem || error) && (
          <div role="alert" className="text-expense">
            {problem || error}
            {detail && (
              <Button
                type="button"
                variant="ghost"
                className="ml-3"
                onClick={() => void reloadDraft()}
              >
                Reload revision
              </Button>
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button asChild variant="ghost">
            <Link to={back}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={pending || walletOptions.length === 0}>
            {pending ? 'Saving…' : detail ? 'Save changes' : 'Save transaction'}
          </Button>
        </div>
      </form>
      <Dialog
        open={!!quickPart}
        onOpenChange={(open) => {
          if (!open && !quick.isPending) setQuickPart(null)
        }}
      >
        <DialogContent
          title="Create category"
          description="The new category will be selected on this line."
        >
          <div className="mt-4">
            <LabelForm
              kind={mode === 'income' ? 'income' : 'expense'}
              labels={labels}
              initialParent={null}
              detailed={false}
              pending={quick.isPending}
              error={quick.error?.message}
              save={quick.mutate}
              cancel={() => setQuickPart(null)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
