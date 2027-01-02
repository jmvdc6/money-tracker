import { useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { Plus } from 'lucide-react'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { PageHeading } from '@/components/ui/page-heading'
import { dayLabel, today } from '@/features/accounts/model'
import type { WalletStore } from '@/features/accounts/store'
import type { LabelStore } from '@/features/classification/store'
import { usePrivacy } from '@/features/settings/privacy'
import { BillRow, occurrencePath, useBills } from './bill-reminders'
import {
  categoryNames,
  isDay,
  statusNames,
  type BillCommand,
  type BillDetail,
  type BillView,
  type Occurrence,
} from './model'
import { billField, ScheduleForm } from './schedule-form'
import type { BillSource } from './store'

const unavailable = 'Bills will be available after the database update.'
type EditorSource = BillSource & { wallets: WalletStore; labels: LabelStore }
const views: Record<Exclude<BillView, 'reminders'>, string> = {
  upcoming: 'Upcoming',
  late: 'Overdue',
  paid: 'Paid',
  skipped: 'Skipped',
  schedules: 'All schedules',
  subscriptions: 'Subscriptions',
}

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

function Back({ to = '/bills', children = 'Bills' }: { to?: string; children?: ReactNode }) {
  return (
    <Link className="auth-link mb-2" to={to}>
      {children}
    </Link>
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
  if (!more && !page) return null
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

function useSave({ owner, store }: BillSource, done?: (id: string) => void) {
  const cache = useQueryClient()
  const operation = useRef<{ request: string; key: string }>(null)
  return useMutation({
    mutationFn(command: BillCommand) {
      const request = JSON.stringify(command)
      if (operation.current?.request !== request)
        operation.current = { request, key: crypto.randomUUID() }
      return store.save(operation.current.key, command)
    },
    async onSuccess(id, command) {
      operation.current = null
      const affected =
        command.action === 'pay'
          ? ['bills', 'wallets', 'activity', 'overview', 'budgets', 'savings']
          : ['bills', 'wallets']
      await Promise.all(
        affected.map((feature) => cache.invalidateQueries({ queryKey: [owner, feature] })),
      )
      if (['create', 'edit', 'resume', 'reschedule'].includes(command.action))
        void cache.invalidateQueries({ queryKey: [owner, 'bill-sync'] })
      done?.(id)
    },
  })
}

function useDetail({ owner, store }: BillSource, id: string, page = 0, occurrence?: string) {
  return useQuery({
    queryKey: [owner, 'bills', 'detail', id, page, occurrence],
    queryFn: ({ signal }) => store.detail(id, page, signal, occurrence),
    retry: false,
    enabled: Boolean(id),
  })
}

function RefreshBills({ owner, store }: BillSource) {
  const sync = useQuery({
    queryKey: [owner, 'bill-sync'],
    queryFn: ({ signal }) => store.sync(signal),
    retry: false,
    enabled: false,
  })
  return (
    <div className="grid gap-1">
      <Button
        className="w-fit"
        variant="outline"
        disabled={sync.isFetching}
        onClick={() => void sync.refetch()}
      >
        {sync.isFetching
          ? 'Checking…'
          : sync.data?.more
            ? 'Load more due dates'
            : 'Check due bills'}
      </Button>
      {sync.isError && (
        <p className="text-sm text-expense" role="alert">
          {sync.error.message}
        </p>
      )}
    </div>
  )
}

function BillsList({ initial, ...source }: BillSource & { initial: 'upcoming' | 'schedules' }) {
  const [view, setView] = useState<Exclude<BillView, 'reminders'>>(initial)
  const [page, setPage] = useState(0)
  const list = useBills(source, view, page)
  return (
    <>
      <PageHeading
        actions={
          list.data && (
            <Button asChild>
              <Link to="/recurring/new">
                <Plus aria-hidden />
                Add schedule
              </Link>
            </Button>
          )
        }
      >
        {initial === 'schedules' ? 'Recurring schedules' : 'Bills'}
      </PageHeading>
      {list.isPending && <Notice>Loading bills…</Notice>}
      {list.isError && <Notice retry={() => void list.refetch()}>{list.error.message}</Notice>}
      {list.data === null && <Notice>{unavailable}</Notice>}
      {list.data && (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="grid min-w-40 gap-1 text-sm font-semibold">
              Show
              <select
                className="field-input"
                value={view}
                onChange={(event) => {
                  setView(event.target.value as Exclude<BillView, 'reminders'>)
                  setPage(0)
                }}
              >
                {Object.entries(views).map(([value, name]) => (
                  <option value={value} key={value}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <RefreshBills {...source} />
          </div>
          {list.data.rows.length > 0 && (
            <ul className="panel divide-y">
              {list.data.rows.map((row) => (
                <li key={row.id}>
                  <BillRow row={row} />
                </li>
              ))}
            </ul>
          )}
          {list.data.schedules.length > 0 && (
            <ul className="grid gap-3 @min-[42rem]:grid-cols-2">
              {list.data.schedules.map((schedule) => (
                <li className="panel min-w-0" key={schedule.id}>
                  <Link
                    className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-control hover:text-primary"
                    to={'/bills/' + schedule.id}
                  >
                    <span className="min-w-0 wrap-anywhere">
                      <strong className="block">{schedule.template.name}</strong>
                      <span className="text-sm text-muted-foreground">
                        {categoryNames[schedule.template.category]} ·{' '}
                        {schedule.state === 'active' && schedule.preview[0]
                          ? dayLabel(schedule.preview[0])
                          : schedule.state}
                      </span>
                    </span>
                    <Amount value={schedule.template.amount} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {list.data.rows.length === 0 && list.data.schedules.length === 0 && (
            <Notice>No items in this view.</Notice>
          )}
          <Pager page={page} more={list.data.more} change={setPage} />
        </>
      )}
    </>
  )
}

function ScheduleDetail({ id, ...source }: BillSource & { id: string }) {
  const [page, setPage] = useState(0)
  const detail = useDetail(source, id, page)
  const save = useSave(source)
  if (detail.isPending)
    return (
      <>
        <Back />
        <Notice>Loading schedule…</Notice>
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
        <Notice>{unavailable}</Notice>
      </>
    )
  const { schedule, rows, more } = detail.data
  const target = { id: schedule.id, version: schedule.version }
  return (
    <>
      <Back />
      <PageHeading
        className="wrap-anywhere"
        actions={
          schedule.state !== 'ended' && (
            <Button asChild variant="outline">
              <Link to={'/recurring/' + id + '/edit'}>Edit schedule</Link>
            </Button>
          )
        }
      >
        {schedule.template.name}
      </PageHeading>
      <div className="page-stack max-w-4xl">
        <section className="panel grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span>
              {categoryNames[schedule.template.category]} · {schedule.state}
            </span>
            <strong>
              <Amount value={schedule.template.amount} />
            </strong>
          </div>
          <p className="text-sm text-muted-foreground">
            {schedule.template.auto
              ? 'Posts due transactions when the app opens'
              : 'Review and record each payment'}
          </p>
          {schedule.state === 'active' && schedule.preview.length > 0 && (
            <div className="text-sm">
              <strong>Next rule dates</strong>
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {schedule.preview.map((day) => (
                  <li key={day}>{dayLabel(day)}</li>
                ))}
              </ul>
            </div>
          )}
          {schedule.state !== 'ended' && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                disabled={save.isPending}
                onClick={() =>
                  save.mutate({
                    ...target,
                    action: schedule.state === 'paused' ? 'resume' : 'pause',
                  })
                }
              >
                {schedule.state === 'paused' ? 'Resume schedule' : 'Pause schedule'}
              </Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" disabled={save.isPending}>
                    End schedule
                  </Button>
                </DialogTrigger>
                <DialogContent
                  title="End this schedule?"
                  description="Future unpaid dates will be cancelled. Previous payments and overdue items stay in the history."
                >
                  <div className="mt-4 flex flex-wrap gap-2">
                    <DialogClose asChild>
                      <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button onClick={() => save.mutate({ ...target, action: 'end' })}>
                        End schedule
                      </Button>
                    </DialogClose>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          )}
          {save.error && (
            <p className="text-sm text-expense" role="alert">
              {save.error.message}
            </p>
          )}
        </section>
        <section className="panel">
          <h2 className="section-title">Scheduled dates</h2>
          {!rows.length && (
            <p className="mt-2 text-sm text-muted-foreground">No occurrences yet.</p>
          )}
          <ul className="mt-2 divide-y">
            {rows.map((row) => (
              <li key={row.id}>
                <BillRow row={row} />
              </li>
            ))}
          </ul>
          <Pager page={page} more={more} change={setPage} />
        </section>
      </div>
    </>
  )
}

function BillEditor({ id, wallets, labels, ...source }: EditorSource & { id: string }) {
  const masked = usePrivacy((state) => state.masked)
  const navigate = useNavigate()
  const readiness = useBills(source)
  const detail = useDetail(source, id)
  const walletChoices = useQuery({
    queryKey: [source.owner, 'wallets'],
    queryFn: ({ signal }) => wallets.list(signal),
  })
  const categories = useQuery({
    queryKey: [source.owner, 'labels'],
    queryFn: ({ signal }) => labels.list(signal),
  })
  const save = useSave(source, (stored) => void navigate('/bills/' + stored, { replace: true }))
  const page = id ? detail : readiness
  let content
  if (page.isError || walletChoices.isError || categories.isError) {
    const failed = page.isError ? page : walletChoices.isError ? walletChoices : categories
    content = <Notice retry={() => void failed.refetch()}>Couldn’t load the schedule form.</Notice>
  } else if (page.data === null) content = <Notice>{unavailable}</Notice>
  else if (page.isPending || !walletChoices.data || !categories.data)
    content = <Notice>Loading schedule form…</Notice>
  else if (id && masked) content = <Notice>Show amounts to edit this schedule.</Notice>
  else if (detail.data?.schedule.state === 'ended')
    content = <Notice>This schedule has ended.</Notice>
  else
    content = (
      <ScheduleForm
        schedule={detail.data?.schedule}
        wallets={walletChoices.data}
        labels={categories.data}
        save={save.mutate}
        pending={save.isPending}
        error={save.error?.message}
      />
    )
  return (
    <>
      <Back to={id ? '/bills/' + id : '/recurring'}>
        {id ? 'Back to schedule' : 'Recurring schedules'}
      </Back>
      <PageHeading>{id ? 'Edit schedule' : 'Add schedule'}</PageHeading>
      {content}
    </>
  )
}

function OccurrenceActions({
  row,
  candidates,
  save,
  pending,
  error,
}: {
  row: Occurrence
  candidates: BillDetail['candidates']
  save: (command: BillCommand) => void
  pending: boolean
  error: string | undefined
}) {
  const [mode, setMode] = useState<'pay' | 'match' | 'reschedule'>('pay')
  const [date, setDate] = useState(today())
  const [nextDate, setNextDate] = useState(row.due)
  const [activityId, setActivity] = useState('')
  const [confirmNew, setConfirm] = useState(false)
  const [invalid, setInvalid] = useState('')
  const target = { id: row.scheduleId, occurrenceId: row.id, version: row.version }
  return (
    <section className="panel">
      <h2 className="section-title">Manage occurrence</h2>
      {row.status === 'skipped' ? (
        <Button
          className="mt-3"
          variant="outline"
          disabled={pending}
          onClick={() => save({ ...target, action: 'reopen' })}
        >
          Reopen for review
        </Button>
      ) : (
        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              (mode === 'pay' && (!isDay(date) || date > today())) ||
              (mode === 'reschedule' && !isDay(nextDate))
            )
              return setInvalid('Choose a valid date.')
            if (mode === 'match' && !activityId) return setInvalid('Choose a matching transaction.')
            setInvalid('')
            if (mode === 'pay') save({ ...target, action: 'pay', date, confirmNew })
            else if (mode === 'match') save({ ...target, action: 'match', activityId })
            else save({ ...target, action: 'reschedule', date: nextDate })
          }}
        >
          <fieldset className="grid min-w-0 gap-3" disabled={pending} aria-busy={pending}>
            <label className={billField}>
              Action
              <select
                className="field-input"
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value as typeof mode)
                  setInvalid('')
                }}
              >
                <option value="pay">Record payment</option>
                <option value="match">Match existing transaction</option>
                <option value="reschedule">Change this due date</option>
              </select>
            </label>
            {mode === 'pay' && (
              <>
                <label className={billField}>
                  Payment date
                  <input
                    className="field-input"
                    type="date"
                    min="0001-01-01"
                    max={today()}
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    required
                  />
                </label>
                {candidates.length > 0 && (
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={confirmNew}
                      onChange={(event) => setConfirm(event.target.checked)}
                    />
                    This is separate from any matching transaction.
                  </label>
                )}
              </>
            )}
            {mode === 'match' &&
              (candidates.length ? (
                <label className={billField}>
                  Matching transaction
                  <select
                    className="field-input"
                    required
                    value={activityId}
                    onChange={(event) => setActivity(event.target.value)}
                  >
                    <option value="">Choose a transaction</option>
                    {candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {dayLabel(c.date)} · {c.note || categoryNames[row.template.category]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No unlinked transactions match this scheduled amount, wallet and category.
                </p>
              ))}
            {mode === 'reschedule' && (
              <label className={billField}>
                New due date
                <input
                  className="field-input"
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={nextDate}
                  onChange={(event) => setNextDate(event.target.value)}
                  required
                />
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={mode === 'match' && !candidates.length}>
                {mode === 'pay'
                  ? 'Record payment'
                  : mode === 'match'
                    ? 'Match transaction'
                    : 'Save due date'}
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => save({ ...target, action: 'skip' })}
              >
                Skip this date
              </Button>
            </div>
          </fieldset>
        </form>
      )}
      {(invalid || error) && (
        <p className="mt-3 text-sm text-expense" role="alert">
          {invalid || error}
        </p>
      )}
    </section>
  )
}

function OccurrenceDetail({
  id,
  occurrence,
  ...source
}: BillSource & { id: string; occurrence: string }) {
  const masked = usePrivacy((state) => state.masked)
  const detail = useDetail(source, id, 0, occurrence)
  const save = useSave(source)
  if (detail.isPending)
    return (
      <>
        <Back />
        <Notice>Loading scheduled date…</Notice>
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
        <Notice>{unavailable}</Notice>
      </>
    )
  const row = detail.data.rows[0]
  if (!row)
    return (
      <>
        <Back />
        <Notice>This date is unavailable.</Notice>
      </>
    )
  return (
    <>
      <Back to={'/bills/' + id}>Back to schedule</Back>
      <PageHeading className="wrap-anywhere">{row.template.name}</PageHeading>
      <div className="page-stack max-w-4xl">
        <section className="panel">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <span
              className={row.status === 'late' ? 'font-semibold text-expense' : 'font-semibold'}
            >
              {statusNames[row.status]}
            </span>
            <strong>
              <Amount value={row.template.amount} />
            </strong>
          </div>
          <p className="mt-2">Due {dayLabel(row.due)}</p>
          {row.nominal !== row.due && (
            <p className="text-sm text-muted-foreground">Originally due {dayLabel(row.nominal)}</p>
          )}
          {row.review && (
            <p className="mt-2 text-sm text-expense">
              Review this occurrence before recording another payment.
            </p>
          )}
        </section>
        {row.history.length > 0 && (
          <section className="panel">
            <h2 className="section-title">Linked payments</h2>
            <ul className="mt-2 divide-y">
              {row.history.map((payment) => (
                <li className="py-2" key={payment.id}>
                  <Link className="auth-link wrap-anywhere" to={'/transactions/' + payment.id}>
                    {payment.voided ? 'Voided payment' : 'View payment'} · {dayLabel(payment.date)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {row.status !== 'paid' &&
          row.status !== 'cancelled' &&
          (masked ? (
            <Notice>Show amounts to manage this scheduled date.</Notice>
          ) : (
            <OccurrenceActions
              key={occurrencePath(row)}
              row={row}
              candidates={detail.data.candidates}
              save={save.mutate}
              pending={save.isPending}
              error={save.error?.message}
            />
          ))}
      </div>
    </>
  )
}

function DetailRoute(source: BillSource) {
  const { id = '', occurrence } = useParams()
  return occurrence ? (
    <OccurrenceDetail key={occurrence} id={id} occurrence={occurrence} {...source} />
  ) : (
    <ScheduleDetail key={id} id={id} {...source} />
  )
}

function EditorRoute(source: EditorSource) {
  const { id = '' } = useParams()
  return <BillEditor key={id} id={id} {...source} />
}

export default function Bills({ series = false, ...source }: EditorSource & { series?: boolean }) {
  return (
    <Routes>
      <Route
        index
        element={
          <BillsList key={String(series)} {...source} initial={series ? 'schedules' : 'upcoming'} />
        }
      />
      {series ? (
        <>
          <Route path="new" element={<EditorRoute {...source} />} />
          <Route path=":id/edit" element={<EditorRoute {...source} />} />
        </>
      ) : (
        <>
          <Route path=":id" element={<DetailRoute {...source} />} />
          <Route path=":id/occurrences/:occurrence" element={<DetailRoute {...source} />} />
        </>
      )}
      <Route
        path="*"
        element={
          <>
            <Back />
            <PageHeading>Schedule unavailable</PageHeading>
          </>
        }
      />
    </Routes>
  )
}
