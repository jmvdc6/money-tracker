import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronRight, PiggyBank } from 'lucide-react'
import { Link } from 'react-router'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { dayLabel, today } from '@/features/accounts/model'
import { usePrivacy } from '@/features/settings/privacy'
import { progress, type Goal } from './model'
import type { SavingsSource } from './store'

export function useGoals({ owner, store }: SavingsSource, archived = false, page = 0) {
  return useQuery({
    queryKey: [owner, 'savings', 'list', archived, page],
    queryFn: ({ signal }) => store.list(archived, page, signal),
    retry: false,
    staleTime: 30_000,
  })
}

export function GoalProgress({ goal }: { goal: Goal }) {
  const masked = usePrivacy((state) => state.masked)
  const { remaining, monthly, percent, overdue } = progress(goal, today())
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="wrap-anywhere">
          <Amount value={goal.reserved} /> reserved
        </span>
        <strong className="wrap-anywhere">
          <Amount value={goal.target} /> target
        </strong>
      </div>
      {!masked && (
        <>
          <progress
            className="budget-meter"
            data-level={goal.shortfalls.length ? 'over' : 'on_track'}
            max={100}
            value={percent}
            aria-label="Savings progress"
            aria-valuetext={percent + '% of target reserved'}
          />
          {goal.shortfalls.length > 0 ? (
            <ul className="grid gap-1 font-medium text-expense">
              {goal.shortfalls.map((wallet) => (
                <li className="wrap-anywhere" key={wallet.id}>
                  {wallet.name} has a wallet shortfall of <Amount value={wallet.amount} />.
                </li>
              ))}
            </ul>
          ) : (
            <p className="wrap-anywhere text-muted-foreground">
              {remaining === '0' ? (
                'Target reached'
              ) : (
                <>
                  <Amount value={remaining} /> to go{overdue && ' · Past target date'}
                  {monthly && (
                    <>
                      {' · '}
                      <Amount value={monthly} /> per month
                    </>
                  )}
                </>
              )}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function GoalCard({ goal }: { goal: Goal }) {
  return (
    <article className="panel min-w-0">
      <Link
        to={'/goals/' + goal.id}
        className="mb-3 flex min-h-11 items-center justify-between gap-3 rounded-control"
      >
        <span className="min-w-0">
          <span className="block wrap-anywhere font-semibold">{goal.name}</span>
          {goal.due && <span className="text-sm text-muted-foreground">{dayLabel(goal.due)}</span>}
        </span>
        <ArrowRight className="shrink-0 text-primary" size={18} aria-hidden />
      </Link>
      <GoalProgress goal={goal} />
    </article>
  )
}

export function SavingsHome(source: SavingsSource) {
  const active = useGoals(source)
  if (!active.data?.rows.length) return null
  return (
    <section className="mt-5" aria-labelledby="savings-progress">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="savings-progress" className="section-title">
          Savings progress
        </h2>
        <Button asChild variant="outline">
          <Link to="/goals">View savings</Link>
        </Button>
      </div>
      <div className="grid gap-3 @min-[42rem]:grid-cols-2">
        {active.data.rows.slice(0, 4).map((goal) => (
          <GoalCard key={goal.id} goal={goal} />
        ))}
      </div>
    </section>
  )
}

export function SavingsSettingsLink(source: SavingsSource) {
  const available = useGoals(source)
  if (!available.data && !available.isError) return null
  return (
    <Link
      to="/goals"
      className="panel flex min-h-11 max-w-full items-center gap-3 text-sm font-semibold hover:text-primary"
    >
      <PiggyBank className="shrink-0 text-primary" size={18} aria-hidden />
      <span className="grow">Savings</span>
      <ChevronRight className="shrink-0 text-muted-foreground" size={16} aria-hidden />
    </Link>
  )
}
