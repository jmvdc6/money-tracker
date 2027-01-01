import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { Plus } from 'lucide-react'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { PageHeading } from '@/components/ui/page-heading'
import { dayLabel } from '@/features/accounts/model'
import type { LabelStore } from '@/features/classification/store'
import { usePrivacy } from '@/features/settings/privacy'
import { BudgetForm } from './budget-form'
import { BudgetCard, BudgetProgress } from './budget-progress'
import { periodLabel, type BudgetCommand, type BudgetDetail, type PeriodStatus } from './model'
import type { BudgetStore } from './store'

type Source = { owner: string; store: BudgetStore }
const statuses: Record<PeriodStatus, string> = {
  all: 'All periods',
  current: 'Current',
  upcoming: 'Upcoming',
  past: 'Past',
}

function Pager({
  page,
  more,
  change,
}: {
  page: number
  more: boolean
  change: (page: number) => void
}) {
  if (!more && !page) return null
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button variant="outline" disabled={page === 0} onClick={() => change(page - 1)}>
        Previous page
      </Button>
      <Button variant="outline" disabled={!more} onClick={() => change(page + 1)}>
        Next page
      </Button>
    </div>
  )
}

function Notice({ children, reload }: { children: ReactNode; reload?: () => void }) {
  return (
    <section className="panel">
      <p role={reload ? 'alert' : 'status'}>{children}</p>
      {reload && (
        <Button className="mt-3" variant="outline" onClick={reload}>
          Retry
        </Button>
      )}
    </section>
  )
}

function BudgetList({ owner, store }: Source) {
  const [status, setStatus] = useState<PeriodStatus>('all')
  const [page, setPage] = useState(0)
  const list = useQuery({
    queryKey: [owner, 'budgets', status, page],
    queryFn: ({ signal }) => store.list(status, page, signal),
    retry: false,
  })
  return (
    <>
      <PageHeading
        actions={
          list.data && (
            <Button asChild>
              <Link to="/budgets/new">
                <Plus aria-hidden />
                Add budget
              </Link>
            </Button>
          )
        }
      >
        Budgets
      </PageHeading>
      {list.isPending && <Notice>Loading budgets…</Notice>}
      {list.isError && <Notice reload={() => void list.refetch()}>{list.error.message}</Notice>}
      {list.data === null && <Notice>Budgets will be available after the database update.</Notice>}
      {list.data && (
        <>
          <label className="mb-4 grid w-fit min-w-44 gap-1 text-sm font-semibold">
            Period
            <select
              className="field-input"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as PeriodStatus)
                setPage(0)
              }}
            >
              {Object.entries(statuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {!list.data.rows.length && (
            <Notice>
              {status === 'all'
                ? 'Add a budget to set a spending limit.'
                : 'No budgets in this view.'}
            </Notice>
          )}
          <div className="grid items-start gap-3 @min-[42rem]:grid-cols-2">
            {list.data.rows.map((budget) => (
              <BudgetCard budget={budget} key={budget.id} />
            ))}
          </div>
          <Pager page={page} more={list.data.more} change={setPage} />
        </>
      )}
    </>
  )
}

function BudgetBack({ children = 'Budgets' }: { children?: ReactNode }) {
  return (
    <Link className="auth-link mb-2" to="/budgets">
      {children}
    </Link>
  )
}

function BudgetRecord({
  detail,
  page,
  change,
}: {
  detail: BudgetDetail
  page: number
  change: (page: number) => void
}) {
  const { budget } = detail
  const masked = usePrivacy((state) => state.masked)
  const path = '/budgets/' + budget.id
  return (
    <>
      <PageHeading className="wrap-anywhere">{budget.name}</PageHeading>
      <div className="page-stack max-w-4xl">
        <div className="panel">
          <p className="mb-3 font-semibold">{periodLabel(budget)}</p>
          <BudgetProgress budget={budget} />
          <div className="mt-4 flex flex-wrap gap-2">
            {budget.status !== 'past' && (
              <Button asChild variant="outline">
                <Link to={path + '/edit'}>Edit limit</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to={path + '/next'}>Add next period</Link>
            </Button>
          </div>
        </div>
        <section className="panel">
          <h2 className="section-title">Included categories</h2>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {detail.categories.map((category) => (
              <li
                className="max-w-full wrap-anywhere rounded-control bg-muted px-3 py-2"
                key={category.id}
              >
                {category.name}
              </li>
            ))}
          </ul>
        </section>
        <section className="panel">
          <h2 className="section-title">Contributing lines</h2>
          <p className="my-2 text-sm text-muted-foreground">
            {detail.count} posted {detail.count === '1' ? 'line' : 'lines'}
          </p>
          <ul className="divide-y">
            {detail.rows.map((row) => (
              <li key={row.key}>
                <Link
                  className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-control px-2 py-3 hover:bg-muted"
                  to={'/transactions/' + row.transactionId + '/history#posting-' + row.entryId}
                >
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block font-medium">{row.label}</span>
                    <span className="block text-sm text-muted-foreground">
                      {dayLabel(row.date)} · {row.category}
                      {row.reversal ? ' · Reversal' : ''}
                    </span>
                  </span>
                  <strong>
                    <Amount value={row.amount} />
                  </strong>
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={page} more={detail.more} change={change} />
        </section>
        <section className="panel">
          <h2 className="section-title">Limit history</h2>
          <ol className="mt-2 divide-y">
            {detail.revisions.map((revision) => (
              <li
                className="flex flex-wrap items-center justify-between gap-2 py-3"
                key={revision.version}
              >
                <div>
                  <span className="block font-medium">
                    {revision.version === budget.version ? 'Current limit' : 'Prior limit'}
                  </span>
                  {!masked && (
                    <span className="text-sm text-muted-foreground">
                      Warn at {revision.warning}%
                    </span>
                  )}
                </div>
                <strong>
                  <Amount value={revision.limit} />
                </strong>
              </li>
            ))}
          </ol>
          {detail.periods.length > 0 && (
            <>
              <h3 className="mt-3 font-semibold">Other periods</h3>
              <ul className="divide-y">
                {detail.periods.map((period) => (
                  <li key={period.id}>
                    <Link className="auth-link" to={'/budgets/' + period.id}>
                      {periodLabel(period)}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  )
}

function BudgetDetailRoute({ owner, store }: Source) {
  const { id = '' } = useParams()
  return <BudgetDetailPage key={id} id={id} owner={owner} store={store} />
}

function BudgetDetailPage({ id, owner, store }: Source & { id: string }) {
  const [page, setPage] = useState(0)
  const detail = useQuery({
    queryKey: [owner, 'budgets', 'detail', id, page],
    queryFn: ({ signal }) => store.detail(id, page, signal),
    retry: false,
  })
  const name = detail.data?.budget.name
  useEffect(() => {
    if (name) document.title = name + ' · Money Tracker'
  }, [name])
  return (
    <>
      <BudgetBack />
      {detail.isPending && <Notice>Loading budget…</Notice>}
      {detail.isError && (
        <Notice reload={() => void detail.refetch()}>{detail.error.message}</Notice>
      )}
      {detail.data === null && (
        <Notice>Budgets will be available after the database update.</Notice>
      )}
      {detail.data && <BudgetRecord detail={detail.data} page={page} change={setPage} />}
    </>
  )
}

function BudgetEditor({
  owner,
  store,
  labels,
  mode,
}: Source & { labels: LabelStore; mode: 'new' | 'edit' | 'next' }) {
  const { id } = useParams()
  const masked = usePrivacy((state) => state.masked)
  const navigate = useNavigate()
  const client = useQueryClient()
  const operation = useRef<{ request: string; key: string }>(null)
  const availability = useQuery({
    queryKey: [owner, 'budgets', 'current', 0],
    queryFn: ({ signal }) => store.list('current', 0, signal),
    retry: false,
    enabled: !id,
  })
  const detail = useQuery({
    queryKey: [owner, 'budgets', 'detail', id, 0],
    queryFn: ({ signal }) => store.detail(id ?? '', 0, signal),
    retry: false,
    enabled: !!id,
  })
  const categories = useQuery({
    queryKey: [owner, 'labels'],
    queryFn: ({ signal }) => labels.list(signal),
    retry: false,
    enabled: mode !== 'edit',
  })
  const save = useMutation({
    mutationFn(command: BudgetCommand) {
      const request = JSON.stringify(command)
      if (operation.current?.request !== request)
        operation.current = { request, key: crypto.randomUUID() }
      return store.save(operation.current.key, command)
    },
    async onSuccess(saved) {
      operation.current = null
      await client.invalidateQueries({ queryKey: [owner, 'budgets'] })
      void navigate('/budgets/' + saved, { replace: true })
    },
  })
  const check = id ? detail : availability
  let content
  if (check.isPending || (mode !== 'edit' && categories.isPending)) {
    content = <Notice>Loading budget form…</Notice>
  } else if (check.isError) {
    content = <Notice reload={() => void check.refetch()}>{check.error.message}</Notice>
  } else if (check.data === null) {
    content = <Notice>Budgets will be available after the database update.</Notice>
  } else if (categories.isError && mode !== 'edit') {
    content = <Notice reload={() => void categories.refetch()}>{categories.error.message}</Notice>
  } else if (mode === 'edit' && detail.data?.budget.status === 'past') {
    content = <Notice>This period has ended. Add a new period to set a different limit.</Notice>
  } else if (masked && id) {
    content = <Notice>Show amounts to use the saved limit.</Notice>
  } else {
    content = (
      <BudgetForm
        key={mode + (id ?? '')}
        editing={mode === 'edit' ? (detail.data ?? undefined) : undefined}
        previous={mode === 'next' ? (detail.data ?? undefined) : undefined}
        categories={categories.data?.filter((label) => label.kind === 'expense' && !label.archived)}
        pending={save.isPending}
        error={save.error?.message}
        save={save.mutate}
      />
    )
  }
  return (
    <>
      <BudgetBack />
      <PageHeading>
        {mode === 'edit' ? 'Edit budget limit' : mode === 'next' ? 'Add next period' : 'Add budget'}
      </PageHeading>
      {content}
    </>
  )
}

export default function Budgets({ owner, store, labels }: Source & { labels: LabelStore }) {
  return (
    <Routes>
      <Route index element={<BudgetList owner={owner} store={store} />} />
      <Route
        path="new"
        element={<BudgetEditor key="new" owner={owner} store={store} labels={labels} mode="new" />}
      />
      <Route path=":id" element={<BudgetDetailRoute owner={owner} store={store} />} />
      <Route
        path=":id/edit"
        element={
          <BudgetEditor key="edit" owner={owner} store={store} labels={labels} mode="edit" />
        }
      />
      <Route
        path=":id/next"
        element={
          <BudgetEditor key="next" owner={owner} store={store} labels={labels} mode="next" />
        }
      />
      <Route
        path="*"
        element={
          <>
            <PageHeading>Budget unavailable</PageHeading>
            <BudgetBack>Return to budgets</BudgetBack>
          </>
        }
      />
    </Routes>
  )
}
