import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { usePrivacy } from '@/features/settings/privacy'
import { periodLabel, usage, type Budget } from './model'
import type { BudgetStore } from './store'

const levels = { on_track: 'On track', warning: 'Warning threshold reached', over: 'Over budget' }
export function BudgetProgress({ budget }: { budget: Budget }) {
  const masked = usePrivacy((state) => state.masked)
  const used = usage(budget)
  const over = budget.level === 'over'
  const amount = over ? (-BigInt(budget.remaining)).toString() : budget.remaining
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span>
          <Amount value={budget.spent} /> of <Amount value={budget.limit} />
        </span>
        <strong>
          <Amount value={amount} /> {masked || !over ? 'remaining' : 'over'}
        </strong>
      </div>
      {!masked && (
        <>
          <progress
            className="budget-meter"
            data-level={budget.level}
            max={100}
            value={used.percent}
            aria-label="Budget usage"
            aria-valuetext={used.label + ' of limit'}
          />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className={over ? 'font-semibold text-expense' : 'text-muted-foreground'}>
              {levels[budget.level]}
            </span>
            <span>{used.label} used</span>
          </div>
        </>
      )}
    </div>
  )
}

export function BudgetCard({ budget }: { budget: Budget }) {
  return (
    <article className="panel min-w-0">
      <Link
        to={'/budgets/' + budget.id}
        className="flex min-h-11 items-center justify-between gap-3 rounded-control"
      >
        <span className="min-w-0">
          <span className="block wrap-anywhere font-semibold">{budget.name}</span>
          <span className="text-sm text-muted-foreground">{periodLabel(budget)}</span>
        </span>
        <ArrowRight className="shrink-0 text-primary" size={18} aria-hidden />
      </Link>
      <div className="mt-3">
        <BudgetProgress budget={budget} />
      </div>
    </article>
  )
}

export function useActiveBudgets(owner: string, store: BudgetStore) {
  return useQuery({
    queryKey: [owner, 'budgets', 'current', 0],
    queryFn: ({ signal }) => store.list('current', 0, signal),
    retry: false,
  })
}

export function BudgetHome({ owner, store }: { owner: string; store: BudgetStore }) {
  const active = useActiveBudgets(owner, store)
  if (!active.data?.rows.length) return null
  return (
    <section className="mt-5" aria-labelledby="budget-progress">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="budget-progress" className="section-title">
          Budget progress
        </h2>
        <Button asChild variant="outline">
          <Link to="/budgets">View budgets</Link>
        </Button>
      </div>
      <div className="grid gap-3 @min-[42rem]:grid-cols-2">
        {active.data.rows.slice(0, 4).map((budget) => (
          <BudgetCard key={budget.id} budget={budget} />
        ))}
      </div>
    </section>
  )
}
