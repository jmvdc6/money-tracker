import { useEffect, useState } from 'react'
import type { Profile } from '@/features/auth/service'
import { Link } from 'react-router'
import {
  ArrowUpRight,
  Banknote,
  CalendarDays,
  ChevronRight,
  Clock3,
  SunMoon,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeading } from '@/components/ui/page-heading'
import { Dialog, DialogContent, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { labels, usePreferences } from '@/features/settings/preferences'

const manilaDate = new Intl.DateTimeFormat('en-PH', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Manila',
})

function Today() {
  const [date, setDate] = useState(() => manilaDate.format(new Date()))
  useEffect(() => {
    const timer = window.setInterval(() => setDate(manilaDate.format(new Date())), 60000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <span className="flex items-center gap-2 text-sm text-muted-foreground">
      <CalendarDays size={17} aria-hidden />
      {date}
    </span>
  )
}

function About() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="px-2 text-primary">
          About this app
          <ArrowUpRight aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent
        title="About Money Tracker"
        description="A personal finance tracker built around your accounts, spending and savings."
      >
        <p className="my-5">
          Add wallets in Accounts and record expenses, income and transfers in Activity.
        </p>
        <p className="mb-6 text-sm text-muted-foreground">
          Your profile is private. Sign out in Settings when you finish on a shared device.
        </p>
        <DialogClose asChild>
          <Button className="w-full">Got it</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}

export function Home({ profile, showOverview }: { profile: Profile; showOverview?: () => void }) {
  const mode = usePreferences((state) => state.mode)
  return (
    <>
      <PageHeading actions={<Today />}>Home</PageHeading>
      <div className="page-stack @min-[48rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="balance-surface grid content-center gap-4 p-[var(--panel-padding)] sm:min-h-56">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Welcome to Money Tracker
          </h2>
          <p className="max-w-96 text-sm text-muted-foreground">
            Add a wallet to start tracking your balances and activity.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild className="bg-white text-[#19372e] hover:bg-white/90">
              <Link to="/accounts/new">
                <Plus aria-hidden />
                Add wallet
              </Link>
            </Button>
            {showOverview && (
              <Button
                className="text-white hover:bg-white/10 hover:text-white"
                variant="ghost"
                onClick={showOverview}
              >
                View overview
              </Button>
            )}
          </div>
        </section>
        <section className="panel">
          <h2 className="section-title">Your workspace</h2>
          <div className="mt-2 divide-y">
            <Link
              aria-label={`Appearance, ${labels[mode]}`}
              to="/settings/appearance"
              className="flex min-h-12 flex-wrap items-center gap-3 py-2.5 hover:text-primary"
            >
              <SunMoon className="text-primary" size={21} aria-hidden />
              <span className="font-medium">Appearance</span>
              <span className="ml-auto flex items-center gap-2 text-muted-foreground">
                {labels[mode]}
                <ChevronRight size={18} aria-hidden />
              </span>
            </Link>
            <dl className="divide-y">
              {(
                [
                  [Banknote, 'Currency', 'Philippine peso (' + profile.currency + ')'],
                  [Clock3, 'Time zone', profile.time_zone],
                ] as const
              ).map(([Icon, label, value]) => (
                <div
                  key={label}
                  className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
                >
                  <dt className="flex items-center gap-3 font-medium">
                    <Icon className="text-primary" size={21} aria-hidden />
                    {label}
                  </dt>
                  <dd className="ml-auto text-muted-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>
      <div className="mt-3">
        <About />
      </div>
    </>
  )
}
