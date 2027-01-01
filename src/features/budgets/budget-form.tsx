import { useId, useState } from 'react'
import { useForm, useStore } from '@tanstack/react-form'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { pesos, today } from '@/features/accounts/model'
import type { Label } from '@/features/classification/model'
import {
  budgetPeriod,
  budgetValues,
  limitValues,
  shiftDay,
  type BudgetCommand,
  type BudgetDetail,
} from './model'

export function BudgetForm({
  editing,
  previous,
  categories = [],
  pending,
  error,
  save,
}: {
  editing: BudgetDetail | undefined
  previous: BudgetDetail | undefined
  categories: Label[] | undefined
  pending: boolean
  error: string | undefined
  save: (command: BudgetCommand) => void
}) {
  const id = useId()
  const [problem, setProblem] = useState('')
  const [version] = useState(editing?.budget.version)
  const source = editing?.budget ?? previous?.budget
  const start = previous?.budget.end ?? today()
  const roots = categories.filter((item) => !item.parentId)
  const selectable = new Set(categories.map((item) => item.id))
  const form = useForm({
    defaultValues: {
      name: source?.name ?? '',
      kind: source?.kind ?? 'monthly',
      month: start.slice(0, 7),
      start,
      last:
        previous?.budget.kind === 'custom'
          ? shiftDay(
              start,
              Math.round(
                (Date.parse(previous.budget.end) - Date.parse(previous.budget.start)) / 86400000,
              ) - 1,
            )
          : start,
      amount: source ? pesos(source.limit).slice(1) : '',
      warning: String(source?.warning ?? 80),
      labels:
        previous?.categories
          .filter((item) => item.selected && selectable.has(item.id))
          .map((item) => item.id) ?? [],
    },
    onSubmit: ({ value }) => {
      const limits = limitValues.safeParse(value)
      if (!limits.success) {
        setProblem('Enter a positive limit and a warning from 1 to 100 percent.')
        return
      }
      const shared = { limit: limits.data.amount, warning: limits.data.warning }
      if (editing && version !== undefined) {
        if (editing.budget.version !== version) {
          setProblem('This budget changed. Reopen it before saving.')
          return
        }
        if (editing.budget.limit === shared.limit && editing.budget.warning === shared.warning) {
          setProblem('Change the limit or warning before saving.')
          return
        }
        setProblem('')
        save({ action: 'edit', id: editing.budget.id, version, ...shared })
        return
      }

      const verified = budgetValues.safeParse(value)
      const period = budgetPeriod(value)
      if (!verified.success || !period) {
        setProblem('Enter a name, a valid period, and at least one category.')
        return
      }
      const selected = new Set(verified.data.labels)
      if (
        categories.some(
          (item) => selected.has(item.id) && item.parentId && selected.has(item.parentId),
        )
      ) {
        setProblem('Choose a category group or its subcategories.')
        return
      }
      setProblem('')
      save({
        action: 'create',
        name: verified.data.name,
        kind: verified.data.kind,
        ...period,
        labels: verified.data.labels,
        ...shared,
        ...(previous ? { previousId: previous.budget.id } : {}),
      })
    },
  })
  const range = useStore(form.store, (state) => state.values.kind)
  const back = source ? '/budgets/' + source.id : '/budgets'

  return (
    <form
      className="panel grid max-w-3xl gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!pending) void form.handleSubmit()
      }}
    >
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        {!editing && (
          <>
            <form.Field name="name">
              {(field) => (
                <label className="grid min-w-0 gap-1 text-sm font-semibold">
                  Budget name
                  <input
                    className="field-input"
                    required
                    maxLength={64}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </label>
              )}
            </form.Field>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <form.Field name="kind">
                {(field) => (
                  <label className="grid min-w-0 gap-1 text-sm font-semibold">
                    Period type
                    <select
                      className="field-input"
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value === 'custom' ? 'custom' : 'monthly')
                      }
                    >
                      <option value="monthly">Calendar month</option>
                      <option value="custom">Custom dates</option>
                    </select>
                  </label>
                )}
              </form.Field>
              {range === 'monthly' ? (
                <form.Field name="month">
                  {(field) => (
                    <label className="grid min-w-0 gap-1 text-sm font-semibold">
                      Month
                      <input
                        className="field-input"
                        type="month"
                        required
                        min="0001-01"
                        max="9999-11"
                        value={field.state.value}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                    </label>
                  )}
                </form.Field>
              ) : (
                <>
                  <form.Field name="start">
                    {(field) => (
                      <label className="grid min-w-0 gap-1 text-sm font-semibold">
                        First day
                        <input
                          className="field-input"
                          type="date"
                          required
                          min="0001-01-01"
                          max="9999-12-30"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                        />
                      </label>
                    )}
                  </form.Field>
                  <form.Field name="last">
                    {(field) => (
                      <label className="grid min-w-0 gap-1 text-sm font-semibold">
                        Last day
                        <input
                          className="field-input"
                          type="date"
                          required
                          min="0001-01-01"
                          max="9999-12-30"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                        />
                      </label>
                    )}
                  </form.Field>
                </>
              )}
            </div>
          </>
        )}
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <form.Field name="amount">
            {(field) => (
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                Limit (PHP)
                <input
                  className="field-input"
                  required
                  inputMode="decimal"
                  maxLength={32}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </label>
            )}
          </form.Field>
          <form.Field name="warning">
            {(field) => (
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                Warn at (%)
                <input
                  className="field-input"
                  required
                  inputMode="numeric"
                  maxLength={3}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </label>
            )}
          </form.Field>
        </div>
        {!editing && (
          <fieldset aria-describedby={id + '-scope'} className="min-w-0">
            <legend className="font-semibold">Expense categories</legend>
            <p id={id + '-scope'} className="my-2 text-sm text-muted-foreground">
              A group includes its existing subcategories for this period.
            </p>
            {roots.length === 0 && (
              <p className="my-2 text-sm">
                <Link className="auth-link" to="/settings/categories">
                  Add an expense category
                </Link>
              </p>
            )}
            <form.Field name="labels">
              {(field) => (
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                  {roots.map((root) => (
                    <div key={root.id} className="min-w-0 rounded-control border p-2">
                      {[root, ...categories.filter((item) => item.parentId === root.id)].map(
                        (item) => (
                          <label
                            className={
                              'flex min-h-11 min-w-0 items-center gap-3 px-2 text-sm ' +
                              (item.parentId ? 'ml-3' : 'font-semibold')
                            }
                            key={item.id}
                          >
                            <input
                              type="checkbox"
                              checked={field.state.value.includes(item.id)}
                              onChange={(event) =>
                                field.handleChange(
                                  event.target.checked
                                    ? [...field.state.value, item.id]
                                    : field.state.value.filter((value) => value !== item.id),
                                )
                              }
                              className="size-4 shrink-0 accent-primary"
                            />
                            <span className="wrap-anywhere">{item.name}</span>
                          </label>
                        ),
                      )}
                    </div>
                  ))}
                </div>
              )}
            </form.Field>
          </fieldset>
        )}
      </fieldset>
      {(problem || error) && (
        <p role="alert" className="text-sm text-expense">
          {problem || error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save budget'}
        </Button>
        <Button asChild variant="outline">
          <Link to={back}>Cancel</Link>
        </Button>
      </div>
    </form>
  )
}
