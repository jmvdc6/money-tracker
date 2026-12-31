import { useEffect, useState } from 'react'
import type { Profile } from '@/features/auth/service'
import { Link } from 'react-router'
import { ArrowUpRight, Banknote, CalendarDays, ChevronRight, Clock3, SunMoon } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
      <header className="mb-6 flex flex-wrap items-center justify-between gap-2 md:mb-8">
        <h1 className="text-[1.625rem] leading-8 font-semibold tracking-tight">Home</h1>
        <Today />
      </header>
      <section className="relative isolate flex flex-col overflow-hidden rounded-panel bg-hero @min-[36rem]:min-h-72 @min-[36rem]:flex-row @min-[36rem]:items-center @min-[46rem]:min-h-80">
        <div className="z-10 p-6 @max-[14rem]:p-3 pb-0 @min-[36rem]:w-[57%] @min-[36rem]:p-8 @min-[54rem]:p-12">
          <h2 className="text-[min(1.75rem,20cqi)] leading-[1.12] font-semibold tracking-[-.035em] @min-[36rem]:text-[2rem] @min-[54rem]:text-[2.625rem]">
            Welcome to
            <br />
            Money Tracker
          </h2>
          <p className="mt-3 mb-5 max-w-80 text-base text-muted-foreground xl:mb-7">
            Your personal space for everyday finances.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild>
              <Link to="/accounts/new">Add wallet</Link>
            </Button>
            <About />
          </div>
        </div>
        <img
          className="mt-0 h-40 w-full object-contain object-center @min-[36rem]:object-right-bottom min-[375px]:h-44 @min-[36rem]:absolute @min-[36rem]:right-0 @min-[36rem]:bottom-0 @min-[36rem]:mt-0 @min-[36rem]:h-full @min-[36rem]:w-[50%]"
          src="/wallet.svg"
          alt=""
        />
      </section>
      <h2 className="mt-8 mb-4 text-xl font-semibold tracking-tight md:mt-10">Your workspace</h2>
      <div className="divide-y rounded-panel bg-card px-4 md:px-6">
        <Link
          aria-label={`Appearance, ${labels[mode]}`}
          to="/settings/appearance"
          className="flex min-h-18 flex-wrap items-center gap-3 py-4 hover:text-primary"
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
              className="flex min-h-18 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4"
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
      {showOverview && (
        <Button className="mt-4 px-3" variant="ghost" onClick={showOverview}>
          View overview
        </Button>
      )}
    </>
  )
}
