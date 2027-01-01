import { useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Amount } from '@/components/ui/amount'
import { dayLabel, pesos } from '@/features/accounts/model'
import { usePrivacy } from '@/features/settings/privacy'
import { barPercent, peak, weeklyTotals, type Category, type Report, type Series } from './model'

const choices = { income: 'Income', expenses: 'Spending', movement: 'Cash movement' } as const

const compact = new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 })

function axisAmount(minor: bigint) {
  if (minor === 0n) return '₱0'
  if (minor > -100000n && minor < 100000n) return pesos(String(minor)).replace(/\.00$/, '')
  return (minor < 0n ? '−' : '') + '₱' + compact.format((minor < 0n ? -minor : minor) / 100n)
}

function DailyPlot({
  days,
  series,
  scale,
}: {
  days: Report['days']
  series: Series
  scale: bigint
}) {
  const [selected, setSelected] = useState<string>()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const focusIndex = days.findIndex((day) => day.date === selected)
  const activeIndex =
    focusIndex >= 0 ? focusIndex : days.findIndex((day) => peak([day[series]]) === scale)
  const active = days[activeIndex]
  const hasPositive = days.some((day) => BigInt(day[series]) > 0n)
  const hasNegative = days.some((day) => BigInt(day[series]) < 0n)
  const top = hasPositive ? scale : 0n
  const bottom = hasNegative ? -scale : 0n
  const zero = hasPositive && hasNegative ? 50 : hasPositive ? 100 : 0

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const positions: Record<string, number> = {
      ArrowLeft: Math.max(0, index - 1),
      ArrowRight: Math.min(days.length - 1, index + 1),
      Home: 0,
      End: days.length - 1,
    }
    const next = positions[event.key]
    if (typeof next !== 'number') return
    event.preventDefault()
    buttons.current[next]?.focus()
  }

  return (
    <>
      {active && (
        <div
          role="group"
          aria-label="Selected day"
          className="my-3 flex min-h-11 flex-wrap items-center justify-between gap-x-2 rounded-control bg-background pl-3 text-sm"
        >
          <div className="grid min-w-0 flex-1 gap-0.5 py-2">
            <time dateTime={active.date} className="text-xs text-muted-foreground">
              {dayLabel(active.date)}
            </time>
            <strong>
              <Amount value={active[series]} />
            </strong>
          </div>
          <div className="flex">
            <Button
              variant="ghost"
              aria-label="Previous day"
              disabled={activeIndex <= 0}
              onClick={() => setSelected(days[activeIndex - 1]?.date)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="ghost"
              aria-label="Next day"
              disabled={activeIndex >= days.length - 1}
              onClick={() => setSelected(days[activeIndex + 1]?.date)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 sm:gap-x-3">
        <div
          aria-hidden
          className="flex flex-col justify-between text-right text-[0.6875rem] leading-none text-muted-foreground"
        >
          {[top, (top + bottom) / 2n, bottom].map((tick, i) => (
            <span key={i}>{axisAmount(tick)}</span>
          ))}
        </div>
        <div
          className="plot"
          role="group"
          aria-label={choices[series] + ' plot'}
          style={{ gridTemplateColumns: 'repeat(' + days.length + ', minmax(0, 1fr))' }}
        >
          <div aria-hidden className="plot-grid" />
          <div aria-hidden className="plot-zero" style={{ top: zero + '%' }} />
          {days.map((day, index) => {
            const value = day[series]
            const negative = BigInt(value) < 0n
            const length = barPercent(value, scale) * (hasPositive && hasNegative ? 0.5 : 1)
            return (
              <button
                key={day.date}
                ref={(button) => {
                  buttons.current[index] = button
                }}
                type="button"
                tabIndex={index === activeIndex ? 0 : -1}
                aria-pressed={index === activeIndex}
                aria-label={dayLabel(day.date) + ', ' + pesos(value)}
                onPointerEnter={(event) => {
                  if (
                    event.pointerType === 'mouse' &&
                    !document.activeElement?.matches('.plot-day:focus-visible')
                  )
                    setSelected(day.date)
                }}
                onClick={() => setSelected(day.date)}
                onFocus={() => setSelected(day.date)}
                onKeyDown={(event) => navigate(event, index)}
                className="plot-day"
              >
                <span
                  aria-hidden
                  className="plot-bar"
                  data-negative={negative}
                  style={{
                    height: length + '%',
                    ...(negative ? { top: zero + '%' } : { bottom: 100 - zero + '%' }),
                  }}
                />
              </button>
            )
          })}
        </div>
        <div
          aria-hidden
          className="col-start-2 mt-2 flex justify-between text-xs text-muted-foreground"
        >
          <span>{days[0]?.date.slice(-2)}</span>
          <span>Day of month</span>
          <span>{days.at(-1)?.date.slice(-2)}</span>
        </div>
      </div>
    </>
  )
}

const weeklySeries = ['income', 'expenses'] as const

function WeekPlot({ days }: { days: Report['days'] }) {
  const [selected, setSelected] = useState<number>()
  const weeks = weeklyTotals(days)
  const values = weeks.flatMap((week) => weeklySeries.map((series) => week[series]))
  const scale = peak(values)
  const hasPositive = values.some((value) => BigInt(value) > 0n)
  const hasNegative = values.some((value) => BigInt(value) < 0n)
  const mixed = hasPositive && hasNegative
  const zero = mixed ? 50 : hasNegative ? 0 : 100
  const active =
    weeks.find((week) => week.week === selected) ??
    weeks.find((week) => peak([week.income, week.expenses]) === scale)
  if (!active || scale === 0n)
    return (
      <p className="rounded-control bg-muted p-4 text-sm text-muted-foreground">
        No income or spending this month.
      </p>
    )

  return (
    <div>
      <div
        className="my-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
        aria-hidden="true"
      >
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-primary" />
          Income
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-[var(--chart-spending)]" />
          Spending
        </span>
      </div>
      <div className="week-plot" role="group" aria-label="Weekly income and spending">
        {weeks.map((week) => (
          <button
            key={week.week}
            type="button"
            className="week-column"
            aria-pressed={week.week === active.week}
            aria-label={
              'Week ' +
              week.week +
              ', income ' +
              pesos(week.income) +
              ', spending ' +
              pesos(week.expenses)
            }
            onClick={() => setSelected(week.week)}
            onFocus={() => setSelected(week.week)}
            onPointerEnter={(event) => {
              if (
                event.pointerType === 'mouse' &&
                !document.activeElement?.matches('.week-column:focus-visible')
              )
                setSelected(week.week)
            }}
          >
            <span className="week-pair" aria-hidden="true">
              {mixed && <span className="plot-zero" style={{ top: zero + '%' }} />}
              {weeklySeries.map((series) => {
                const negative = BigInt(week[series]) < 0n
                return (
                  <span key={series} className="week-lane">
                    <i
                      className="week-bar"
                      data-series={series}
                      data-negative={negative}
                      style={{
                        height: barPercent(week[series], scale) * (mixed ? 0.5 : 1) + '%',
                        ...(negative ? { top: zero + '%' } : { bottom: 100 - zero + '%' }),
                      }}
                    />
                  </span>
                )
              })}
            </span>
            <span>Week {week.week}</span>
          </button>
        ))}
      </div>
      <div
        role="group"
        aria-live="polite"
        aria-label="Selected week"
        className="week-readout mt-3 text-sm"
      >
        <span className="week-dates text-muted-foreground">
          {dayLabel(active.start)} – {dayLabel(active.end)}
        </span>
        <div className="grid min-w-0 gap-0.5">
          <span className="text-xs text-muted-foreground">Income</span>
          <strong>
            <Amount value={active.income} />
          </strong>
        </div>
        <div className="grid min-w-0 gap-0.5">
          <span className="text-xs text-muted-foreground">Spending</span>
          <strong>
            <Amount value={active.expenses} />
          </strong>
        </div>
      </div>
    </div>
  )
}

export function MonthChart({ days }: { days: Report['days'] }) {
  const [series, setSeries] = useState<Series>('movement')
  const [daily, setDaily] = useState(false)
  const masked = usePrivacy((state) => state.masked)
  const scale = peak(days.map((day) => day[series]))
  return (
    <section className="panel glass chart-glass" aria-labelledby="monthly-chart">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="monthly-chart" className="section-title">
          Cash flow
        </h3>
        <div className="segmented" role="group" aria-label="Chart period">
          <button
            className="segment"
            type="button"
            aria-pressed={!daily}
            onClick={() => setDaily(false)}
          >
            Weekly
          </button>
          <button
            className="segment"
            type="button"
            aria-pressed={daily}
            onClick={() => setDaily(true)}
          >
            Daily
          </button>
        </div>
      </div>
      {masked ? (
        <p className="rounded-control bg-muted p-5 text-sm text-muted-foreground">
          Chart hidden while amounts are masked.
        </p>
      ) : daily ? (
        <>
          <div className="segmented my-3" role="group" aria-label="Chart measure">
            {(['movement', 'income', 'expenses'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={series === item}
                onClick={() => setSeries(item)}
                className="segment"
              >
                {choices[item]}
              </button>
            ))}
          </div>
          {scale === 0n ? (
            <p className="rounded-control bg-muted p-5 text-sm text-muted-foreground">
              No movement for this measure.
            </p>
          ) : (
            <DailyPlot
              key={series + (days[0]?.date ?? '')}
              days={days}
              series={series}
              scale={scale}
            />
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
      ) : (
        <WeekPlot key={days[0]?.date} days={days} />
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
  const hasRefund = categories.some((category) => BigInt(category.amount) < 0n)
  return (
    <section className="panel" aria-labelledby="category-chart">
      <h3 id="category-chart" className="mb-3 section-title">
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
                  className="grid w-full min-h-11 gap-2 rounded-control px-2 py-2.5 text-left hover:bg-muted"
                  onClick={() => open(category)}
                >
                  <span className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="font-medium">{category.name}</span>
                    <strong>
                      <Amount value={category.amount} />
                    </strong>
                  </span>
                  {!masked && (
                    <span aria-hidden className="relative h-1.5 rounded-full bg-background">
                      {hasRefund && (
                        <span className="absolute inset-y-0 left-1/2 border-l border-muted-foreground/50" />
                      )}
                      <span
                        className={
                          'absolute inset-y-0 rounded-full ' +
                          (negative
                            ? 'right-1/2 bg-income'
                            : hasRefund
                              ? 'left-1/2 bg-expense'
                              : 'left-0 bg-expense')
                        }
                        style={{
                          width: barPercent(category.amount, scale) / (hasRefund ? 2 : 1) + '%',
                        }}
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
