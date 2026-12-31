import { useState } from 'react'
import { Amount } from '@/components/ui/amount'
import { dayLabel, pesos } from '@/features/accounts/model'
import { usePrivacy } from '@/features/settings/privacy'
import { barPercent, peak, type Category, type Report, type Series } from './model'

const choices = { income: 'Income', expenses: 'Spending', movement: 'Cash movement' } as const

export function MonthChart({ days }: { days: Report['days'] }) {
  const [series, setSeries] = useState<Series>('movement')
  const masked = usePrivacy((state) => state.masked)
  const scale = peak(days.map((day) => day[series]))
  return (
    <section
      className="min-w-0 rounded-panel border bg-card p-4 sm:p-5"
      aria-labelledby="monthly-chart"
    >
      <h3 id="monthly-chart" className="text-lg font-semibold">
        Daily totals
      </h3>
      <div className="my-3 flex flex-wrap gap-1" role="group" aria-label="Chart measure">
        {(['movement', 'income', 'expenses'] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={series === item}
            onClick={() => setSeries(item)}
            className={
              'min-h-11 rounded-control px-3 text-sm font-semibold ' +
              (series === item ? 'bg-muted text-primary' : 'text-muted-foreground hover:bg-muted')
            }
          >
            {choices[item]}
          </button>
        ))}
      </div>
      {masked ? (
        <p className="rounded-control bg-muted p-5 text-sm text-muted-foreground">
          Chart hidden while amounts are masked.
        </p>
      ) : (
        <>
          {scale === 0n ? (
            <p className="rounded-control bg-muted p-5 text-sm text-muted-foreground">
              No movement for this measure.
            </p>
          ) : (
            <div aria-hidden className="pt-2">
              <div
                className="relative grid h-36 gap-0.5 sm:gap-1"
                style={{ gridTemplateColumns: 'repeat(' + days.length + ', minmax(0, 1fr))' }}
              >
                <div className="absolute inset-x-0 top-1/2 border-t border-muted-foreground/45" />
                {days.map((day) => {
                  const value = day[series]
                  const negative = BigInt(value) < 0n
                  return (
                    <div
                      key={day.date}
                      className="relative h-full"
                      title={dayLabel(day.date) + ' · ' + pesos(value)}
                    >
                      <span
                        style={{ height: barPercent(value, scale) / 2 + '%' }}
                        className={
                          'absolute inset-x-0 rounded-sm ' +
                          (negative ? 'top-1/2 bg-expense/85' : 'bottom-1/2 bg-primary/85')
                        }
                      />
                    </div>
                  )
                })}
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                <span>{days[0]?.date.slice(-2)}</span>
                <span>Day of month</span>
                <span>{days.at(-1)?.date.slice(-2)}</span>
              </div>
            </div>
          )}
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer pt-2 text-sm font-semibold text-primary">
              Daily amounts
            </summary>
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">{choices[series]} by date</caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className="p-2 text-left">
                    Date
                  </th>
                  <th scope="col" className="p-2 text-right">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.map((day) => (
                  <tr className="border-b last:border-0" key={day.date}>
                    <th scope="row" className="p-2 text-left font-normal">
                      {dayLabel(day.date)}
                    </th>
                    <td className="p-2 text-right">
                      <Amount value={day[series]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  )
}

export function Categories({
  categories,
  open,
}: {
  categories: Category[]
  open: (category: Category) => void
}) {
  const masked = usePrivacy((state) => state.masked)
  const scale = peak(categories.map((category) => category.amount))
  return (
    <section
      className="min-w-0 rounded-panel border bg-card p-4 sm:p-5"
      aria-labelledby="category-chart"
    >
      <h3 id="category-chart" className="mb-3 text-lg font-semibold">
        Spending by category
      </h3>
      {categories.length === 0 ? (
        <p className="text-sm text-muted-foreground">No net spending by category for this month.</p>
      ) : (
        <ul className="divide-y">
          {categories.map((category) => {
            const negative = BigInt(category.amount) < 0n
            return (
              <li key={JSON.stringify([category.id, category.name])}>
                <button
                  type="button"
                  className="grid w-full min-h-11 gap-2 rounded-control px-2 py-3 text-left hover:bg-muted"
                  onClick={() => open(category)}
                >
                  <span className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="font-medium">{category.name}</span>
                    <strong>
                      <Amount value={category.amount} />
                    </strong>
                  </span>
                  {!masked && (
                    <span aria-hidden className="relative h-2 rounded-full bg-background">
                      <span className="absolute inset-y-0 left-1/2 border-l border-muted-foreground/50" />
                      <span
                        className={
                          'absolute inset-y-0 rounded-full ' +
                          (negative ? 'right-1/2 bg-income' : 'left-1/2 bg-expense')
                        }
                        style={{ width: barPercent(category.amount, scale) / 2 + '%' }}
                      />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
