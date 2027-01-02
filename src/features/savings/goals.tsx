import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { Plus } from 'lucide-react'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { PageHeading } from '@/components/ui/page-heading'
import { dayLabel } from '@/features/accounts/model'
import { usePrivacy } from '@/features/settings/privacy'
import { FundGoal, GoalEditor, ReleaseFunds } from './goal-forms'
import { GoalCard, GoalProgress, useGoals } from './goal-progress'
import type { Contribution, SavingsCommand } from './model'
import type { SavingsSource } from './store'

const upcoming = 'Savings will be available after the database update.'
const dateLabel = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function Notice({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <section className="panel">
      <p role={retry ? 'alert' : 'status'}>{children}</p>
      {retry && (
        <Button className="mt-3" variant="outline" onClick={retry}>
          Retry
        </Button>
      )}
    </section>
  )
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
  if (!more && page === 0) return null
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <Button variant="outline" disabled={!page} onClick={() => change(page - 1)}>
        Previous page
      </Button>
      <Button variant="outline" disabled={!more} onClick={() => change(page + 1)}>
        Next page
      </Button>
    </div>
  )
}

function useSave({ owner, store }: SavingsSource, done: (id: string) => void) {
  const cache = useQueryClient()
  const operation = useRef<{ request: string; key: string }>(null)
  return useMutation({
    mutationFn(command: SavingsCommand) {
      const request = JSON.stringify(command)
      if (operation.current?.request !== request)
        operation.current = { request, key: crypto.randomUUID() }
      return store.save(operation.current.key, command)
    },
    async onSuccess(id, command) {
      operation.current = null
      const features =
        command.action === 'move' ? ['savings', 'wallets', 'overview', 'activity'] : ['savings']
      await Promise.all(
        features.map((feature) => cache.invalidateQueries({ queryKey: [owner, feature] })),
      )
      done(id)
    },
  })
}

function Back({ to = '/goals', children = 'Savings' }: { to?: string; children?: ReactNode }) {
  return (
    <Link className="auth-link mb-2" to={to}>
      {children}
    </Link>
  )
}

function GoalList(source: SavingsSource) {
  const [archived, setArchived] = useState(false)
  const [page, setPage] = useState(0)
  const list = useGoals(source, archived, page)
  return (
    <>
      <PageHeading
        actions={
          list.data && (
            <Button asChild>
              <Link to="/goals/new">
                <Plus aria-hidden />
                Add goal
              </Link>
            </Button>
          )
        }
      >
        Savings
      </PageHeading>
      {list.isPending && <Notice>Loading savings goals…</Notice>}
      {list.isError && <Notice retry={() => void list.refetch()}>{list.error.message}</Notice>}
      {list.data === null && <Notice>{upcoming}</Notice>}
      {list.data && (
        <>
          <label className="mb-4 grid w-fit min-w-44 gap-1 text-sm font-semibold">
            Goals
            <select
              className="field-input"
              value={archived ? 'archived' : 'active'}
              onChange={(event) => {
                setArchived(event.target.value === 'archived')
                setPage(0)
              }}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          {list.data.rows.length === 0 && (
            <Notice>
              {archived ? 'No archived goals.' : 'Add a goal to start setting money aside.'}
            </Notice>
          )}
          <div className="grid items-start gap-3 @min-[42rem]:grid-cols-2">
            {list.data.rows.map((goal) => (
              <GoalCard key={goal.id} goal={goal} />
            ))}
          </div>
          <Pager page={page} more={list.data.more} change={setPage} />
        </>
      )}
    </>
  )
}

function useGoal({ owner, store }: SavingsSource, id: string, page = 0, contribution?: string) {
  return useQuery({
    queryKey: [owner, 'savings', 'detail', id, page, contribution],
    queryFn: ({ signal }) => store.detail(id, page, signal, contribution),
    enabled: Boolean(id),
    retry: false,
  })
}

function ContributionRow({
  row,
  path,
  archived,
}: {
  row: Contribution
  path: string
  archived: boolean
}) {
  const release = BigInt(row.amount) < 0n
  return (
    <li className="grid min-w-0 gap-1 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="min-w-0 wrap-anywhere">
          <span className="block font-medium">
            {release ? 'Released' : row.transferId ? 'Moved and earmarked' : 'Earmarked'}
          </span>
          <span className="text-sm text-muted-foreground">
            {row.wallet} · {dateLabel.format(new Date(row.recordedAt))}
          </span>
        </span>
        <strong className="wrap-anywhere">
          <Amount value={row.amount} plus />
        </strong>
      </div>
      {row.remaining && BigInt(row.remaining) > 0n && (
        <p className="text-sm text-muted-foreground">
          <Amount value={row.remaining} /> still reserved
        </p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {row.transferId && (
          <Link className="auth-link" to={'/transactions/' + row.transferId}>
            View transfer
          </Link>
        )}
        {!archived && row.remaining && BigInt(row.remaining) > 0n && (
          <Link className="auth-link" to={path + '/release/' + row.id}>
            Release funds
          </Link>
        )}
      </div>
    </li>
  )
}

function GoalDetail({ id, ...source }: SavingsSource & { id: string }) {
  const [page, setPage] = useState(0)
  const detail = useGoal(source, id, page)
  const save = useSave(source, () => undefined)
  const name = detail.data?.goal.name
  useEffect(() => {
    if (name) document.title = name + ' · Money Tracker'
  }, [name])
  const path = '/goals/' + id
  if (detail.isPending)
    return (
      <>
        <Back />
        <Notice>Loading savings goal…</Notice>
      </>
    )
  if (detail.isError)
    return (
      <>
        <Back />
        <Notice retry={() => void detail.refetch()}>{detail.error.message}</Notice>
      </>
    )
  if (!detail.data)
    return (
      <>
        <Back />
        <Notice>{upcoming}</Notice>
      </>
    )
  const { goal, rows, more } = detail.data
  return (
    <>
      <Back />
      <PageHeading
        className="wrap-anywhere"
        actions={
          !goal.archived && (
            <Button asChild>
              <Link to={path + '/fund'}>Contribute</Link>
            </Button>
          )
        }
      >
        {goal.name}
      </PageHeading>
      <div className="page-stack max-w-4xl">
        <section className="panel">
          {goal.due && (
            <p className="mb-3 text-sm text-muted-foreground">Target {dayLabel(goal.due)}</p>
          )}
          {goal.archived && <p className="mb-3 text-sm text-muted-foreground">Archived goal</p>}
          <GoalProgress goal={goal} />
          <div className="mt-4 flex flex-wrap gap-2">
            {!goal.archived && (
              <Button variant="outline" asChild>
                <Link to={path + '/edit'}>Edit goal</Link>
              </Button>
            )}
            {(goal.archived || goal.reserved === '0') && (
              <Button
                variant="outline"
                disabled={save.isPending}
                onClick={() =>
                  save.mutate({
                    action: goal.archived ? 'restore' : 'archive',
                    id: goal.id,
                    version: goal.version,
                  })
                }
              >
                {goal.archived ? 'Restore goal' : 'Archive goal'}
              </Button>
            )}
          </div>
          {save.error && (
            <p className="mt-3 text-sm text-expense" role="alert">
              {save.error.message}
            </p>
          )}
        </section>
        <section className="panel">
          <h2 className="section-title">Contribution history</h2>
          {rows.length === 0 && (
            <p className="mt-2 text-sm text-muted-foreground">No contributions yet.</p>
          )}
          <ul className="divide-y">
            {rows.map((row) => (
              <ContributionRow key={row.id} row={row} path={path} archived={goal.archived} />
            ))}
          </ul>
          <Pager page={page} more={more} change={setPage} />
        </section>
      </div>
    </>
  )
}

const titles = {
  new: 'Add savings goal',
  edit: 'Edit savings goal',
  fund: 'Contribute',
  release: 'Release savings',
}

function GoalAction({
  mode,
  id,
  contribution,
  ...source
}: SavingsSource & {
  mode: keyof typeof titles
  id: string
  contribution: string | undefined
}) {
  const masked = usePrivacy((state) => state.masked)
  const navigate = useNavigate()
  const detail = useGoal(source, id, 0, contribution)
  const { owner, store } = source
  const wallets = useQuery({
    queryKey: [owner, 'savings', 'positions'],
    queryFn: ({ signal }) => store.wallets(signal),
    enabled: mode !== 'release',
    retry: false,
  })
  const save = useSave(source, (saved) => void navigate('/goals/' + saved, { replace: true }))
  const goal = detail.data?.goal
  const props = { save: save.mutate, pending: save.isPending, error: save.error?.message }
  const row = detail.data?.rows[0]
  const usable = wallets.data?.filter((wallet) => !wallet.archived) ?? []
  const check = mode !== 'new' && !goal ? detail : wallets
  let content
  if (check.isError || (mode !== 'release' && wallets.isError)) {
    const failed = check.isError ? check : wallets
    content = <Notice retry={() => void failed.refetch()}>{failed.error?.message}</Notice>
  } else if (check.data === null || (mode !== 'release' && wallets.data === null)) {
    content = <Notice>{upcoming}</Notice>
  } else if ((!goal && id) || (mode !== 'release' && wallets.isPending)) {
    content = <Notice>Loading savings details…</Notice>
  } else if (goal?.archived) {
    content = <Notice>Restore this goal before making changes.</Notice>
  } else if (masked && mode !== 'new') {
    content = <Notice>Show amounts to manage this goal.</Notice>
  } else if (mode === 'fund' && goal) {
    content =
      usable.length > 0 ? (
        <FundGoal {...props} wallets={usable} goal={goal} />
      ) : (
        <Notice>Add or restore an asset wallet to contribute.</Notice>
      )
  } else if (mode === 'release' && goal) {
    content =
      row && row.remaining && BigInt(row.remaining) > 0n ? (
        <ReleaseFunds {...props} contribution={row} goal={goal} />
      ) : (
        <Notice>This contribution has no funds available to release.</Notice>
      )
  } else {
    content = <GoalEditor {...props} wallets={wallets.data ?? []} goal={goal} />
  }
  return (
    <>
      <Back to={id ? '/goals/' + id : '/goals'}>{id ? 'Back to goal' : 'Savings'}</Back>
      <PageHeading>{titles[mode]}</PageHeading>
      {content}
    </>
  )
}

function GoalRoute({ mode, ...source }: SavingsSource & { mode: keyof typeof titles | 'detail' }) {
  const { id = '', contribution } = useParams()
  if (mode === 'detail') return <GoalDetail key={id} id={id} {...source} />
  return (
    <GoalAction
      key={mode + id + (contribution ?? '')}
      {...source}
      mode={mode}
      id={id}
      contribution={contribution}
    />
  )
}

export default function Goals(source: SavingsSource) {
  return (
    <Routes>
      <Route index element={<GoalList {...source} />} />
      <Route path="new" element={<GoalRoute {...source} mode="new" />} />
      <Route path=":id" element={<GoalRoute {...source} mode="detail" />} />
      <Route path=":id/edit" element={<GoalRoute {...source} mode="edit" />} />
      <Route path=":id/fund" element={<GoalRoute {...source} mode="fund" />} />
      <Route path=":id/release/:contribution" element={<GoalRoute {...source} mode="release" />} />
      <Route
        path="*"
        element={
          <>
            <Back />
            <PageHeading>Savings goal unavailable</PageHeading>
          </>
        }
      />
    </Routes>
  )
}
