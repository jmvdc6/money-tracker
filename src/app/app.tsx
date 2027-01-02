import { lazy, useEffect, useRef } from 'react'
import type { BillsStore } from '@/features/bills/store'
import type { WalletStore } from '@/features/accounts/store'
import type { LabelStore } from '@/features/classification/store'
import type { ActivityStore } from '@/features/activity/store'
import type { OverviewStore } from '@/features/overview/store'
import type { SavingsStore } from '@/features/savings/store'
import type { BudgetStore } from '@/features/budgets/store'
import type { Profile } from '@/features/auth/service'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import {
  House,
  Settings2,
  Wallet,
  ReceiptText,
  ChevronRight,
  LogOut,
  Shapes,
  Tags,
  Gauge,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeading } from '@/components/ui/page-heading'
import { OverviewHome } from '@/features/overview/overview'
import { Appearance } from '@/features/settings/appearance'
import { AccountSettings } from '@/features/settings/account-settings'
import { Brand } from '@/components/ui/brand'
import { MaskButton, ThemeButton } from '@/features/settings/display-controls'
import { BudgetHome, useActiveBudgets } from '@/features/budgets/budget-progress'

import { SavingsHome, SavingsSettingsLink } from '@/features/savings/goal-progress'

import { BillsHome, BillsSettingsLink, BillSync } from '@/features/bills/bill-reminders'

const Bills = lazy(() => import('@/features/bills/bills'))
const Goals = lazy(() => import('@/features/savings/goals'))
const Accounts = lazy(() => import('@/features/accounts/accounts'))
const Classification = lazy(() => import('@/features/classification/classification'))
const Activity = lazy(() => import('@/features/activity/activity'))
const Budgets = lazy(() => import('@/features/budgets/budgets'))
const PersonalExport = lazy(() => import('@/features/overview/export'))
const items = [
  { to: '/home', icon: House, label: 'Home' },
  { to: '/transactions', icon: ReceiptText, label: 'Activity' },
  { to: '/accounts', icon: Wallet, label: 'Accounts' },
  { to: '/settings', icon: Settings2, label: 'Settings' },
]

function Navigation() {
  return (
    <div className="dock-slot">
      <nav aria-label="Main" className="navigation glass">
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} aria-label={label} className="nav-item">
            <Icon size={18} aria-hidden />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function BudgetSettingsLink({ owner, store }: { owner: string; store: BudgetStore }) {
  const available = useActiveBudgets(owner, store)
  if (!available.data && !available.isError) return null
  return (
    <Link
      to="/budgets"
      className="panel flex min-h-11 max-w-full items-center gap-3 text-sm font-semibold hover:text-primary"
    >
      <Gauge className="shrink-0 text-primary" size={18} aria-hidden />
      <span className="grow">Budgets</span>
      <ChevronRight className="shrink-0 text-muted-foreground" size={16} aria-hidden />
    </Link>
  )
}

export function App({
  profile,
  onSignOut,
  wallets,
  labels,
  activity,
  overview,
  budgets,
  savings,
  bills,
}: {
  profile: Profile
  onSignOut: () => void
  wallets: WalletStore
  labels: LabelStore
  activity: ActivityStore
  overview: OverviewStore
  budgets: BudgetStore
  savings: SavingsStore
  bills: BillsStore
}) {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    const title = main.current?.querySelector('h1')?.textContent
    document.title = title ? title + ' · Money Tracker' : 'Money Tracker'
    if (main.current) main.current.scrollTop = 0
    main.current?.focus({ preventScroll: true })
  }, [pathname])
  return (
    <>
      <BillSync owner={profile.user_id} store={bills} />
      <a
        href="#main"
        className="fixed top-3 left-3 z-40 -translate-y-32 rounded-control bg-card p-3 focus:translate-y-0"
      >
        Skip to content
      </a>
      <div className="layout">
        <header className="app-header">
          <Link className="brand" to="/home" aria-label="Money Tracker home">
            <Brand />
          </Link>
          <div className="flex items-center gap-1.5">
            {pathname !== '/settings/appearance' && <MaskButton compact />}
            <ThemeButton />
          </div>
        </header>
        <Navigation />
        <main id="main" ref={main} tabIndex={-1} className="workspace">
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
            <Route
              path="/home"
              element={
                <>
                  <OverviewHome profile={profile} store={overview} walletStore={wallets} />
                  <BudgetHome owner={profile.user_id} store={budgets} />
                  <SavingsHome owner={profile.user_id} store={savings} />
                  <BillsHome owner={profile.user_id} store={bills} />
                </>
              }
            />
            <Route
              path="/bills/*"
              element={
                <Bills owner={profile.user_id} store={bills} wallets={wallets} labels={labels} />
              }
            />
            <Route
              path="/recurring/*"
              element={
                <Bills
                  series
                  owner={profile.user_id}
                  store={bills}
                  wallets={wallets}
                  labels={labels}
                />
              }
            />
            <Route path="/goals/*" element={<Goals owner={profile.user_id} store={savings} />} />
            <Route
              path="/budgets/*"
              element={<Budgets owner={profile.user_id} store={budgets} labels={labels} />}
            />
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
                  <PageHeading>Settings</PageHeading>
                  <div className="page-stack">
                    <Appearance />
                    <div className="grid items-start gap-5 @min-[45rem]:grid-cols-2">
                      <AccountSettings profile={profile} />
                      <section className="panel" aria-labelledby="classification">
                        <h2 id="classification" className="section-title mb-3">
                          Classification
                        </h2>
                        <div className="divide-y">
                          {(
                            [
                              [Shapes, 'Categories', '/settings/categories'],
                              [Tags, 'Tags', '/settings/tags'],
                            ] as const
                          ).map(([Icon, label, to]) => (
                            <Link
                              key={to}
                              to={to}
                              className="flex min-h-11 items-center gap-3 rounded-control py-2 text-sm font-semibold hover:text-primary"
                            >
                              <Icon className="shrink-0 text-primary" size={18} aria-hidden />
                              <span className="grow">{label}</span>
                              <ChevronRight
                                className="shrink-0 text-muted-foreground"
                                size={16}
                                aria-hidden
                              />
                            </Link>
                          ))}
                        </div>
                      </section>
                    </div>
                    <BudgetSettingsLink owner={profile.user_id} store={budgets} />
                    <SavingsSettingsLink owner={profile.user_id} store={savings} />
                    <BillsSettingsLink owner={profile.user_id} store={bills} />
                    <Button className="w-fit" variant="outline" onClick={onSignOut}>
                      <LogOut aria-hidden />
                      Sign out
                    </Button>
                  </div>
                </>
              }
            />
            <Route
              path="*"
              element={
                <>
                  <PageHeading>Page unavailable</PageHeading>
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
