import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CalendarClock, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { dayLabel } from '@/features/accounts/model'
import { statusNames, type BillView, type Occurrence } from './model'
import type { BillSource } from './store'

export function useBills({ owner, store }: BillSource, view: BillView = 'reminders', page = 0) {
  return useQuery({
    queryKey: [owner, 'bills', view, page],
    queryFn: ({ signal }) => store.list(view, page, signal),
    retry: false,
    staleTime: 30_000,
  })
}

export function BillSync({ owner, store }: BillSource) {
  const cache = useQueryClient()
  const sync = useQuery({
    queryKey: [owner, 'bill-sync'],
    queryFn: ({ signal }) => store.sync(signal),
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    staleTime: 30_000,
  })
  const posted = sync.data?.posted ?? 0
  const stamp = sync.dataUpdatedAt
  const available = sync.data != null
  useEffect(() => {
    if (!stamp || !available) return
    void cache.invalidateQueries({ queryKey: [owner, 'bills'] })
    if (posted) {
      for (const feature of ['activity', 'wallets', 'overview', 'budgets', 'savings'])
        void cache.invalidateQueries({ queryKey: [owner, feature] })
    }
  }, [cache, owner, posted, stamp, available])
  return null
}

export function occurrencePath(row: Occurrence) {
  return '/bills/' + row.scheduleId + '/occurrences/' + row.id
}

export function BillRow({ row }: { row: Occurrence }) {
  return (
    <Link
      className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-control px-2 py-3 hover:bg-muted"
      to={occurrencePath(row)}
    >
      <span className="min-w-0 wrap-anywhere">
        <span className="block font-semibold">{row.template.name}</span>
        <span
          className={
            row.status === 'late' ? 'text-sm text-expense' : 'text-sm text-muted-foreground'
          }
        >
          {dayLabel(row.due)} · {row.review ? 'Needs review' : statusNames[row.status]}
        </span>
      </span>
      <span className="flex max-w-full items-center gap-2 wrap-anywhere font-semibold">
        <Amount value={row.template.amount} />
        <ArrowRight className="shrink-0 text-primary" size={18} aria-hidden />
      </span>
    </Link>
  )
}

export function BillsHome(source: BillSource) {
  const bills = useBills(source)
  if (!bills.data?.rows.length) return null
  return (
    <section className="mt-5" aria-labelledby="upcoming-bills">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="upcoming-bills" className="section-title">
          Upcoming bills
        </h2>
        <Button asChild variant="outline">
          <Link to="/bills">View bills</Link>
        </Button>
      </div>
      <ul className="panel divide-y">
        {bills.data.rows.slice(0, 5).map((row) => (
          <li key={row.id}>
            <BillRow row={row} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function BillsSettingsLink(source: BillSource) {
  const available = useBills(source)
  if (!available.data && !available.isError) return null
  return (
    <Link
      to="/bills"
      className="panel flex min-h-11 max-w-full items-center gap-3 text-sm font-semibold hover:text-primary"
    >
      <CalendarClock className="shrink-0 text-primary" size={18} aria-hidden />
      <span className="grow">Bills and schedules</span>
      <ChevronRight className="shrink-0 text-muted-foreground" size={16} aria-hidden />
    </Link>
  )
}
