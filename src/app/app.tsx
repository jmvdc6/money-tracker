import { lazy, useEffect, useRef, useState } from 'react'
import type { WalletStore } from '@/features/accounts/store'
import type { LabelStore } from '@/features/classification/store'
import type { ActivityStore } from '@/features/activity/store'
import type { OverviewStore } from '@/features/overview/store'
import type { Profile } from '@/features/auth/service'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { House, Settings2, PanelLeftClose, PanelLeftOpen, Wallet, ReceiptText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OverviewHome } from '@/features/overview/overview'
import { Appearance } from '@/features/settings/appearance'
import { AccountSettings } from '@/features/settings/account-settings'
import { cn } from '@/lib/utils'

const Accounts = lazy(() => import('@/features/accounts/accounts'))
const Classification = lazy(() => import('@/features/classification/classification'))
const Activity = lazy(() => import('@/features/activity/activity'))
const PersonalExport = lazy(() => import('@/features/overview/export'))
const items = [
  { to: '/home', icon: House, label: 'Home' },
  { to: '/transactions', icon: ReceiptText, label: 'Activity' },
  { to: '/accounts', icon: Wallet, label: 'Accounts' },
  { to: '/settings', icon: Settings2, label: 'Settings' },
]

function Navigation({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const control = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <nav aria-label="Main" className="navigation">
      <Link
        className="nav-brand mb-10 hidden w-full items-center justify-center gap-2.5 font-semibold tracking-tight md:flex lg:justify-start lg:px-5"
        to="/home"
        aria-label="Money Tracker home"
      >
        <img src="/mark.svg" alt="" width="36" height="36" />
        <span className="nav-label hidden text-lg lg:inline">Money Tracker</span>
      </Link>
      <div className="flex w-full justify-around gap-2 px-3 md:flex-col md:justify-start md:px-2 lg:px-3">
        {items.map(({ to, icon: ItemIcon, label }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            title={label}
            className={({ isActive }) =>
              cn(
                'nav-item flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-control py-2 text-xs font-medium transition-colors md:flex-none md:py-3 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base',
                isActive
                  ? 'bg-muted font-semibold text-primary'
                  : 'text-muted-foreground hover:bg-background hover:text-foreground',
              )
            }
          >
            <ItemIcon size={21} aria-hidden />
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </div>
      <Button
        variant="ghost"
        className="nav-item mt-auto hidden w-[calc(100%-1.5rem)] justify-start gap-3 px-4 lg:flex"
        onClick={onToggle}
        aria-label={control}
        title={control}
        aria-expanded={!collapsed}
      >
        <Icon aria-hidden />
        <span className="nav-label">{control}</span>
      </Button>
    </nav>
  )
}

export function App({
  profile,
  onSignOut,
  wallets,
  labels,
  activity,
  overview,
}: {
  profile: Profile
  onSignOut: () => void
  wallets: WalletStore
  labels: LabelStore
  activity: ActivityStore
  overview: OverviewStore
}) {
  const [collapsed, setCollapsed] = useState(false)
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    const title = main.current?.querySelector('h1')?.textContent
    document.title = title ? title + ' · Money Tracker' : 'Money Tracker'
    main.current?.focus()
  }, [pathname])
  return (
    <>
      <a
        href="#main"
        className="fixed top-3 left-3 z-40 -translate-y-32 rounded-control bg-card p-3 focus:translate-y-0"
      >
        Skip to content
      </a>
      <div className="layout" data-collapsed={collapsed}>
        <Navigation collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} />
        <main
          id="main"
          ref={main}
          tabIndex={-1}
          className="@container mx-auto w-full max-w-[1280px] px-4 py-6 focus:outline-none md:px-6 md:py-9 lg:px-8 xl:px-14 xl:py-12"
        >
          <Routes>
            <Route
              path="/transactions/*"
              element={
                <Activity
                  owner={profile.user_id}
                  store={activity}
                  walletStore={wallets}
                  labelStore={labels}
                />
              }
            />
            <Route
              path="/accounts/*"
              element={<Accounts owner={profile.user_id} store={wallets} />}
            />
            <Route path="/" element={<Navigate to="/home" replace />} />
            <Route path="/home" element={<OverviewHome profile={profile} store={overview} />} />
            <Route path="/data/export" element={<PersonalExport store={overview} />} />
            <Route path="/settings" element={<Navigate to="/settings/appearance" replace />} />
            <Route
              path="/settings/categories"
              element={<Classification owner={profile.user_id} store={labels} />}
            />
            <Route
              path="/settings/categories/:label"
              element={<Classification owner={profile.user_id} store={labels} />}
            />
            <Route
              path="/settings/tags"
              element={<Classification owner={profile.user_id} store={labels} tags />}
            />
            <Route
              path="/settings/tags/:label"
              element={<Classification owner={profile.user_id} store={labels} tags />}
            />
            <Route
              path="/settings/appearance"
              element={
                <>
                  <Appearance />
                  <AccountSettings profile={profile} />
                  <section className="mt-8 max-w-2xl">
                    <h2 className="mb-3 text-xl font-semibold">Classification</h2>
                    <div className="flex flex-wrap gap-4">
                      <Button asChild variant="ghost" className="border bg-card px-4">
                        <Link to="/settings/categories">Categories</Link>
                      </Button>
                      <Button asChild variant="ghost" className="border bg-card px-4">
                        <Link to="/settings/tags">Tags</Link>
                      </Button>
                    </div>
                  </section>
                  <Button className="mt-8" onClick={onSignOut}>
                    Sign out
                  </Button>
                </>
              }
            />
            <Route
              path="*"
              element={
                <>
                  <h1 className="mb-6 text-2xl font-semibold">Page unavailable</h1>
                  <Button asChild>
                    <Link to="/home">Return home</Link>
                  </Button>
                </>
              }
            />
          </Routes>
        </main>
      </div>
    </>
  )
}
