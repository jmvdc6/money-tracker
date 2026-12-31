import { useState, type FormEvent } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  Plus,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { dayLabel, parseAmount, type Wallet } from '@/features/accounts/model'
import { Amount } from '@/components/ui/amount'
import type { Label } from '@/features/classification/model'
import { Field, fieldClass } from './entry-form'
import { activityKind, isMovement, kindNames, type Cursor, type Filters, type Row } from './model'
import type { ActivityStore } from './store'

function Day({ date, rows }: { date: string; rows: Row[] }) {
  const change = rows[0]?.dailyChange ?? '0'
  return (
    <section>
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{dayLabel(date)}</h2>
        <p className="text-sm text-muted-foreground">
          Wallet movement <Amount value={change} />
        </p>
      </header>
      <ul className="divide-y rounded-panel border bg-card">
        {rows.map((row) => {
          const Icon = isMovement(row.kind)
            ? ArrowLeftRight
            : row.kind === 'expense'
              ? ArrowUpRight
              : ArrowDownLeft
          return (
            <li key={row.id}>
              <Link
                className="flex flex-wrap items-center gap-3 rounded-control px-4 py-3 hover:bg-muted"
                to={'/transactions/' + row.id}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-control bg-muted text-primary">
                  <Icon size={19} aria-hidden />
                </span>
                <div className="min-w-0 flex-[1_1_10rem]">
                  <p className="font-semibold">{row.note || row.category || kindNames[row.kind]}</p>
                  <p className="text-sm text-muted-foreground">
                    {kindNames[row.kind]} · {row.walletName}
                    {row.destinationName ? ' → ' + row.destinationName : ''}
                    {row.voided ? ' · Voided' : ''}
                  </p>
                </div>
                <strong
                  className={
                    'ml-auto tabular-nums' + (row.kind === 'expense' ? ' text-expense' : '')
                  }
                >
                  <Amount value={row.amount} />
                </strong>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function ActivityList({
  owner,
  store,
  wallets,
  labels,
}: {
  owner: string
  store: ActivityStore
  wallets: Wallet[]
  labels: Label[]
}) {
  const [filters, setFilters] = useState<Filters>({})
  const [problem, setProblem] = useState('')
  const [generation, setGeneration] = useState(0)
  const activity = useInfiniteQuery({
    queryKey: [owner, 'activity', 'list', filters],
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam, signal }) =>
      store.list(pageParam ? { ...filters, cursor: pageParam } : filters, signal),
    getNextPageParam: (page) => {
      const row = page.more ? page.rows.at(-1) : undefined
      return row ? { id: row.id, date: row.date, recordedAt: row.recordedAt } : undefined
    },
    retry: false,
  })
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProblem('')
    const fields = new FormData(event.currentTarget)
    const read = (key: string) => {
      const value = fields.get(key)
      return typeof value === 'string' ? value.trim() : ''
    }
    const next: Filters = {
      sort: read('sort') === 'oldest' ? 'oldest' : 'newest',
      includeVoided: fields.has('includeVoided'),
    }
    for (const key of ['query', 'from', 'to', 'walletId', 'categoryId', 'tagId'] as const) {
      const value = read(key)
      if (value) next[key] = value
    }
    const kind = activityKind.safeParse(read('kind'))
    if (kind.success) next.kind = kind.data
    for (const key of ['minAmount', 'maxAmount'] as const) {
      if (!read(key)) continue
      const value = parseAmount(read(key))
      if (!value || BigInt(value) < 0n) {
        setProblem('Enter a valid amount with up to two decimal places.')
        return
      }
      next[key] = value
    }
    if (next.from && next.to && next.from > next.to) {
      setProblem('Start date must be on or before the end date.')
      return
    }
    if (next.minAmount && next.maxAmount && BigInt(next.minAmount) > BigInt(next.maxAmount)) {
      setProblem('Minimum amount cannot exceed maximum.')
      return
    }
    setFilters(next)
  }
  const active = Object.entries(filters).filter(([key, value]) => key !== 'sort' && !!value).length
  const groups = new Map<string, Row[]>()
  for (const row of activity.data?.pages.flatMap((page) => page.rows) ?? []) {
    const group = groups.get(row.date) ?? []
    group.push(row)
    groups.set(row.date, group)
  }
  return (
    <section>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Activity</h1>
        <Button asChild>
          <Link to="/transactions/new">
            <Plus aria-hidden />
            Add transaction
          </Link>
        </Button>
      </header>
      <form
        key={generation}
        onSubmit={apply}
        className="mb-5 grid gap-3 rounded-panel border bg-card p-4 md:p-5"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-[1_1_10rem]">
            <Field label="Search activity">
              <input
                className={fieldClass}
                type="search"
                name="query"
                maxLength={120}
                placeholder="Notes or labels"
              />
            </Field>
          </div>
          <Button type="submit">
            <Search aria-hidden />
            Search
          </Button>
        </div>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
            <ChevronDown
              size={16}
              className="transition-transform group-open:rotate-180"
              aria-hidden
            />
            Filters{active ? ' (' + active + ')' : ''}
          </summary>
          <div className="mt-2 grid gap-4 @min-[28rem]:grid-cols-2 @min-[52rem]:grid-cols-3">
            <Field label="Type">
              <select className={fieldClass} name="kind">
                <option value="">All types</option>
                {activityKind.options.map((kind) => (
                  <option key={kind} value={kind}>
                    {kindNames[kind]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Wallet">
              <select className={fieldClass} name="walletId">
                <option value="">All wallets</option>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Category">
              <select className={fieldClass} name="categoryId">
                <option value="">All categories</option>
                {labels
                  .filter((l) => l.kind !== 'tag')
                  .map((label) => (
                    <option key={label.id} value={label.id}>
                      {label.name}
                      {label.archived ? ' (archived)' : ''}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Tag">
              <select className={fieldClass} name="tagId">
                <option value="">All tags</option>
                {labels
                  .filter((l) => l.kind === 'tag')
                  .map((label) => (
                    <option key={label.id} value={label.id}>
                      {label.name}
                      {label.archived ? ' (archived)' : ''}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="From date">
              <input className={fieldClass} type="date" name="from" />
            </Field>
            <Field label="Through date">
              <input className={fieldClass} type="date" name="to" />
            </Field>
            <Field label="Minimum amount">
              <input className={fieldClass} inputMode="decimal" name="minAmount" />
            </Field>
            <Field label="Maximum amount">
              <input className={fieldClass} inputMode="decimal" name="maxAmount" />
            </Field>
            <Field label="Sort by">
              <select className={fieldClass} name="sort">
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </Field>
          </div>
          <label className="mt-3 flex min-h-11 items-center gap-2">
            <input type="checkbox" name="includeVoided" className="size-5 accent-primary" />
            Include voided
          </label>
          <div className="mt-3 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setProblem('')
                setFilters({})
                setGeneration((value) => value + 1)
              }}
            >
              Clear filters
            </Button>
            <Button type="submit">Apply filters</Button>
          </div>
        </details>
        {problem && (
          <p role="alert" className="text-expense">
            {problem}
          </p>
        )}
      </form>
      {activity.isPending ? (
        <p role="status">Loading activity…</p>
      ) : activity.isError ? (
        <div role="alert" className="rounded-panel border bg-card p-4">
          <p>{activity.error.message}</p>
          <Button className="mt-3" onClick={() => void activity.refetch()}>
            Retry
          </Button>
        </div>
      ) : groups.size === 0 ? (
        <div className="rounded-panel bg-hero p-6">
          <h2 className="text-xl font-semibold">
            {active ? 'No matching activity' : 'No transactions yet'}
          </h2>
          <p className="mt-2 text-muted-foreground">
            {active
              ? 'Try a different search or filter.'
              : 'Record an expense, income or transfer to get started.'}
          </p>
        </div>
      ) : (
        <>
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            {activity.data.pages[0]?.count ?? '0'} matching transactions
          </p>
          <div className="grid gap-6">
            {[...groups].map(([date, rows]) => (
              <Day key={date} date={date} rows={rows} />
            ))}
          </div>
          {activity.hasNextPage && (
            <Button
              className="mt-5"
              variant="ghost"
              disabled={activity.isFetchingNextPage}
              onClick={() => void activity.fetchNextPage()}
            >
              {activity.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
