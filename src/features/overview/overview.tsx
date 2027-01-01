import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { dayLabel, today } from '@/features/accounts/model'
import type { WalletStore } from '@/features/accounts/store'
import { WalletDeck } from './wallet-deck'
import { kindNames } from '@/features/activity/model'
import type { Profile } from '@/features/auth/service'
import { Home } from '@/features/home/home'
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
}: {
  metric: Metric
  value: string
  open: (selection: Selection) => void
}) {
  return (
    <button type="button" onClick={() => open({ metric })} className="summary-cell">
      <span className="block text-sm text-muted-foreground">{metrics[metric]}</span>
      <strong className="metric-amount mt-1 block font-semibold tracking-tight">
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
  const [open, setOpen] = useState(false)
  const [entered, setEntered] = useState(month.slice(0, 7))
  const valid = monthInput(entered, current)
  const fullMonth = monthName(month)

  function select(next: string) {
    setOpen(false)
    change(next)
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setEntered(month.slice(0, 7))
      }}
    >
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          className="month-trigger"
          aria-label={'Choose reporting month, ' + fullMonth}
        >
          <span className="month-long">{fullMonth}</span>
          <span className="month-short">{monthName(month, 'short')}</span>
          <ChevronDown aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="period-popover glass"
          aria-label="Reporting month"
        >
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid) select(valid)
            }}
          >
            <label htmlFor="reporting-month" className="text-sm font-semibold">
              Month
            </label>
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Previous month"
                disabled={month <= '0001-01-01'}
                onClick={() => select(moveMonth(month, -1))}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <input
                id="reporting-month"
                type="month"
                className="field-input px-2 text-sm"
                min="0001-01"
                max={current.slice(0, 7)}
                value={entered}
                onChange={(event) => setEntered(event.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Next month"
                disabled={month >= current}
                onClick={() => select(moveMonth(month, 1))}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={!valid || valid === month}
              aria-label="Apply month"
            >
              Apply month
            </Button>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function OverviewHome({
  profile,
  store,
  walletStore,
}: {
  profile: Profile
  store: OverviewStore
  walletStore: WalletStore
}) {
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
      <h1 className="sr-only">Home</h1>
      <section className="overview-heading" aria-labelledby="today-balances">
        <button
          type="button"
          className="balance-lead"
          onClick={() => setSelection({ metric: 'available' })}
        >
          <span id="today-balances" className="block text-sm font-semibold text-muted-foreground">
            Available balance
          </span>
          <strong className="balance-number mt-1.5 block" data-testid="available-balance">
            <Amount value={data.available} splitDecimals />
          </strong>
          <time
            className="mt-1 block text-xs text-muted-foreground"
            dateTime={data.today}
            title={dayLabel(data.today)}
            aria-label={'Today, ' + dayLabel(data.today)}
          >
            Today
          </time>
        </button>
        <div className="overview-actions">
          <MonthPicker month={month} current={current} change={setMonth} />
          <Button asChild className="overview-add">
            <Link to="/transactions/new">
              <Plus aria-hidden />
              Add transaction
            </Link>
          </Button>
        </div>
      </section>
      <div className="overview-spread mb-7">
        <div className="min-w-0">
          <WalletDeck owner={profile.user_id} store={walletStore} />
          <div className="measure-grid mt-2 border-y">
            <MetricCard metric="netWorth" value={data.netWorth} open={setSelection} />
            <MetricCard metric="assets" value={data.assets} open={setSelection} />
            <MetricCard metric="liabilities" value={data.liabilities} open={setSelection} />
          </div>
        </div>
        <section aria-labelledby="monthly-overview" className="min-w-0">
          <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
            <h2 id="monthly-overview" className="section-title">
              {monthName(month)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {month === current ? 'Month to date' : 'Monthly totals'}
            </p>
          </div>
          <MonthChart days={data.days} />
          <div className="measure-grid mt-3 border-y">
            <MetricCard metric="income" value={data.income} open={setSelection} />
            <MetricCard metric="expenses" value={data.expenses} open={setSelection} />
            <MetricCard metric="cash" value={data.cash.movement} open={setSelection} />
          </div>
          <CashBridge cash={data.cash} open={setSelection} />
        </section>
      </div>
      <div className="overview-spread">
        <Categories
          categories={data.categories}
          open={(category) => setSelection({ metric: 'category', category })}
        />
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
      </div>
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
