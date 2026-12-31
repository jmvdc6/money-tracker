import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Eye, EyeOff, Plus } from 'lucide-react'
import { PageHeading } from '@/components/ui/page-heading'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { dayLabel, today } from '@/features/accounts/model'
import { kindNames } from '@/features/activity/model'
import type { Profile } from '@/features/auth/service'
import { Home } from '@/features/home/home'
import { usePrivacy } from '@/features/settings/privacy'
import { Categories, MonthChart } from './charts'
import {
  metrics,
  monthInput,
  monthName,
  moveMonth,
  type Metric,
  type Report,
  type Selection,
} from './model'
import type { OverviewStore } from './store'

export function MaskButton({ className }: { className?: string }) {
  const { masked, setMasked } = usePrivacy()
  const Icon = masked ? EyeOff : Eye
  return (
    <Button
      variant="ghost"
      className={className ?? 'px-3'}
      aria-pressed={masked}
      onClick={() => setMasked(!masked)}
    >
      <Icon aria-hidden />
      Mask amounts
    </Button>
  )
}

function Drill({
  owner,
  month,
  selection,
  store,
}: {
  owner: string
  month: string
  selection: Selection
  store: OverviewStore
}) {
  const [page, setPage] = useState(0)
  const detail = useQuery({
    queryKey: [owner, 'overview', 'detail', month, selection, page],
    queryFn: ({ signal }) => store.detail(month, selection, page, signal),
    retry: false,
  })
  if (detail.isPending)
    return (
      <p className="my-4" role="status">
        Loading contributing records…
      </p>
    )
  if (detail.isError)
    return (
      <div className="my-4" role="alert">
        <p>{detail.error.message}</p>
        <Button className="mt-3" onClick={() => void detail.refetch()}>
          Retry
        </Button>
      </div>
    )
  return (
    <div className="mt-4 grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-muted p-3">
        <span>{detail.data.count} records</span>
        <strong>
          <Amount value={detail.data.total} />
        </strong>
      </div>
      {detail.data.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          There are no contributing records for this figure.
        </p>
      ) : (
        <ul className="divide-y">
          {detail.data.rows.map((row) => (
            <li key={row.key}>
              <Link
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-control px-2 py-3 hover:bg-muted"
                to={
                  (row.linkKind === 'wallet' ? '/accounts/' : '/transactions/') +
                  row.linkId +
                  (row.reversal ? '/history' : '')
                }
              >
                <span className="min-w-0">
                  <span className="font-medium">{row.label}</span>
                  <br />
                  <span className="text-sm text-muted-foreground">
                    {dayLabel(row.date)}
                    {row.reversal ? ' · Reversal' : ''}
                    {row.group ? ' · ' + row.group : ''}
                  </span>
                </span>
                <strong>
                  <Amount value={row.amount} />
                </strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(page > 0 || detail.data.more) && (
        <div className="flex flex-wrap justify-between gap-3">
          <Button
            variant="ghost"
            disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous page
          </Button>
          <Button
            variant="ghost"
            disabled={!detail.data.more}
            onClick={() => setPage((value) => value + 1)}
          >
            Next page
          </Button>
        </div>
      )}
    </div>
  )
}

function MetricCard({
  metric,
  value,
  open,
  onBalance = false,
}: {
  onBalance?: boolean
  metric: Metric
  value: string
  open: (selection: Selection) => void
}) {
  return (
    <button
      type="button"
      onClick={() => open({ metric })}
      className={onBalance ? 'balance-cell' : 'summary-cell'}
    >
      <span className="block text-sm text-muted-foreground">{metrics[metric]}</span>
      <strong className="mt-1 block text-lg font-semibold tracking-tight @min-[38rem]:text-xl">
        <Amount value={value} />
      </strong>
    </button>
  )
}

function CashBridge({
  cash,
  open,
}: {
  cash: Report['cash']
  open: (selection: Selection) => void
}) {
  return (
    <details className="panel mt-3">
      <summary className="min-h-11 cursor-pointer pt-2 font-semibold">
        Cash movement breakdown
      </summary>
      <dl className="divide-y">
        <div className="flex flex-wrap justify-between gap-3 p-2">
          <dt>Opening cash</dt>
          <dd>
            <Amount value={cash.opening} />
          </dd>
        </div>
        {(['operating', 'investing', 'financing', 'credit', 'other', 'adjustments'] as const).map(
          (metric) => (
            <div key={metric} className="flex flex-wrap items-center justify-between gap-2 p-2">
              <dt>
                <button
                  type="button"
                  onClick={() => open({ metric })}
                  className="min-h-11 text-left font-medium text-primary hover:underline"
                >
                  {metrics[metric]}
                </button>
              </dt>
              <dd>
                <Amount value={cash[metric]} />
              </dd>
            </div>
          ),
        )}
        <div className="flex flex-wrap justify-between gap-3 p-2 font-semibold">
          <dt>Closing cash</dt>
          <dd>
            <Amount value={cash.closing} />
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        Cash includes cash, bank, e-wallet and savings wallets. Opening balances and wallet
        adjustments appear separately.
      </p>
    </details>
  )
}

function MonthPicker({
  month,
  current,
  change,
}: {
  month: string
  current: string
  change: (month: string) => void
}) {
  const [entered, setEntered] = useState(month.slice(0, 7))
  const valid = monthInput(entered, current)
  function select(next: string) {
    change(next)
    setEntered(next.slice(0, 7))
  }
  return (
    <form
      className="segmented items-center"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) select(valid)
      }}
    >
      <Button
        type="button"
        variant="ghost"
        aria-label="Previous month"
        disabled={month <= '0001-01-01'}
        onClick={() => select(moveMonth(month, -1))}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <label className="grid min-w-0 gap-1 text-sm font-medium">
        <span className="sr-only">Month</span>
        <input
          type="month"
          className="field-input w-auto max-w-[150px] px-2 text-sm"
          min="0001-01"
          max={current.slice(0, 7)}
          value={entered}
          onChange={(event) => setEntered(event.target.value)}
        />
      </label>
      <Button
        type="button"
        variant="ghost"
        aria-label="Next month"
        disabled={month >= current}
        onClick={() => select(moveMonth(month, 1))}
      >
        <ChevronRight aria-hidden />
      </Button>
      <Button
        type="submit"
        variant="ghost"
        className="px-2.5"
        disabled={!valid || valid === month}
        aria-label="Apply month"
      >
        Apply
      </Button>
    </form>
  )
}

export function OverviewHome({ profile, store }: { profile: Profile; store: OverviewStore }) {
  const current = today().slice(0, 7) + '-01'
  const [month, setMonth] = useState(current)
  const [showEmptyOverview, setShowEmptyOverview] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(null)
  const report = useQuery({
    queryKey: [profile.user_id, 'overview', 'month', month],
    queryFn: ({ signal }) => store.report(month, signal),
    retry: false,
  })
  useEffect(() => {
    if (!report.isPending) document.title = 'Home · Money Tracker'
  }, [report.isPending])
  if (report.isPending)
    return (
      <p role="status" className="p-6 text-muted-foreground">
        Loading overview…
      </p>
    )
  if (report.isError)
    return (
      <>
        <div className="mb-5 rounded-panel border bg-card p-4" role="alert">
          <p>{report.error.message}</p>
          <Button className="mt-3" onClick={() => void report.refetch()}>
            Retry overview
          </Button>
        </div>
        <Home profile={profile} />
      </>
    )
  const data = report.data
  if (
    data.walletCount === 0 &&
    data.recent.length === 0 &&
    data.cash.adjustments === '0' &&
    data.netWorth === '0' &&
    month === current &&
    !showEmptyOverview
  )
    return <Home profile={profile} showOverview={() => setShowEmptyOverview(true)} />
  const drillTitle =
    selection?.category?.name ?? (selection ? metrics[selection.metric] : 'Contributing records')
  return (
    <>
      <PageHeading
        actions={
          <>
            <MaskButton />
            <Button asChild>
              <Link to="/transactions/new">
                <Plus aria-hidden />
                Add transaction
              </Link>
            </Button>
          </>
        }
      >
        Home
      </PageHeading>
      <section className="balance-surface mb-8" aria-labelledby="today-balances">
        <button
          type="button"
          className="balance-lead"
          onClick={() => setSelection({ metric: 'available' })}
        >
          <span className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span id="today-balances" className="font-semibold">
              Available balance
            </span>
            <time
              dateTime={data.today}
              title={dayLabel(data.today)}
              aria-label={'Today, ' + dayLabel(data.today)}
            >
              Today
            </time>
          </span>
          <strong className="balance-number mt-2 block" data-testid="available-balance">
            <Amount value={data.available} />
          </strong>
        </button>
        <div className="measure-grid border-t">
          <MetricCard metric="assets" value={data.assets} open={setSelection} onBalance />
          <MetricCard metric="liabilities" value={data.liabilities} open={setSelection} onBalance />
          <MetricCard metric="netWorth" value={data.netWorth} open={setSelection} onBalance />
        </div>
      </section>
      <section className="mb-7" aria-labelledby="monthly-overview">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="monthly-overview" className="section-title">
              {monthName(month)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {month === current ? 'Month to date' : 'Monthly totals'}
            </p>
          </div>
          <MonthPicker month={month} current={current} change={setMonth} />
        </div>
        <div className="surface measure-grid">
          <MetricCard metric="income" value={data.income} open={setSelection} />
          <MetricCard metric="expenses" value={data.expenses} open={setSelection} />
          <MetricCard metric="cash" value={data.cash.movement} open={setSelection} />
        </div>
        <div className="mt-4 grid items-start gap-4 @min-[50rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <MonthChart days={data.days} />
          <Categories
            categories={data.categories}
            open={(category) => setSelection({ metric: 'category', category })}
          />
        </div>
        <CashBridge cash={data.cash} open={setSelection} />
      </section>
      <section aria-labelledby="latest-activity">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 id="latest-activity" className="section-title">
            Latest activity
          </h2>
          <Link to="/transactions" className="auth-link">
            View activity
          </Link>
        </div>
        {data.recent.length === 0 ? (
          <p className="panel text-muted-foreground">
            Your recorded transactions will appear here.
          </p>
        ) : (
          <ul className="ledger-list">
            {data.recent.map((item) => (
              <li key={item.id}>
                <Link to={'/transactions/' + item.id} className="ledger-row justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">{item.note || kindNames[item.kind]}</p>
                    <p className="text-sm text-muted-foreground">
                      {dayLabel(item.date)} · {item.wallet}
                      {item.destination ? ' → ' + item.destination : ''}
                    </p>
                  </div>
                  <strong>
                    <Amount value={item.amount} />
                  </strong>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Dialog
        open={!!selection}
        onOpenChange={(open) => {
          if (!open) setSelection(null)
        }}
      >
        <DialogContent
          title={drillTitle}
          description="Records contributing to this figure. Reversals retain their signed amounts."
        >
          {selection && (
            <Drill
              key={JSON.stringify(selection)}
              owner={profile.user_id}
              store={store}
              month={month}
              selection={selection}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
