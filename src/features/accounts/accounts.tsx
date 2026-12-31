import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  Archive,
  ArrowLeft,
  Banknote,
  ChevronRight,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  Smartphone,
  TrendingUp,
  WalletCards,
  Clock3,
} from 'lucide-react'
import { PageHeading } from '@/components/ui/page-heading'
import { Button } from '@/components/ui/button'
import { Amount } from '@/components/ui/amount'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { AccountForm } from './account-form'
import {
  archiveReason,
  dayLabel,
  defaultGroup,
  historyTitles,
  kinds,
  today,
  type Command,
  type HistoryItem,
  type Wallet,
} from './model'
import type { WalletStore } from './store'

const icons = {
  cash: Banknote,
  bank: Landmark,
  e_wallet: Smartphone,
  savings: PiggyBank,
  investment: TrendingUp,
  credit_card: CreditCard,
  time_deposit: Clock3,
  custom: WalletCards,
}
function WalletIcon({ item }: { item: Wallet }) {
  const Icon = icons[item.kind]
  return (
    <div className="row-icon">
      <Icon size={22} aria-hidden />
    </div>
  )
}
function breakdown(w: Wallet) {
  const value = BigInt(w.balance)
  if (w.class === 'liability')
    return value < 0n ? 'Amount owed' : value > 0n ? 'Credit balance' : 'Paid off'
  return value < 0n
    ? 'Overdraft'
    : w.available
      ? 'Included in available balance'
      : 'Excluded from available balance'
}

function List({ items, archived }: { items: Wallet[]; archived: boolean }) {
  const order = ['Everyday', 'Savings', 'Investments', 'Debt']
  const position = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length)
  const groups = new Map<string, Wallet[]>()
  for (const wallet of items) {
    if (wallet.archived !== archived) continue
    const name = wallet.group ?? defaultGroup(wallet.kind, wallet.class === 'liability')
    const group = groups.get(name) ?? []
    group.push(wallet)
    groups.set(name, group)
  }
  return (
    <>
      <PageHeading
        actions={
          <Button asChild>
            <Link to="/accounts/new">
              <Plus aria-hidden />
              Add account
            </Link>
          </Button>
        }
      >
        Accounts
      </PageHeading>
      <nav aria-label="Account status" className="segmented mb-5">
        {['Active', 'Archived'].map((tab, i) => (
          <Link
            key={tab}
            className={cn(
              'segment',
              archived === !!i ? 'bg-muted text-primary' : 'text-muted-foreground',
            )}
            aria-current={archived === !!i ? 'page' : undefined}
            to={i ? '/accounts/archived' : '/accounts'}
          >
            {tab}
          </Link>
        ))}
      </nav>
      {groups.size === 0 ? (
        <section className="panel grid justify-items-start gap-3">
          <span className="row-icon">
            {archived ? <Archive size={20} aria-hidden /> : <WalletCards size={20} aria-hidden />}
          </span>
          <h2 className="section-title">
            {archived
              ? 'No archived accounts'
              : items.length
                ? 'No active accounts'
                : 'Where do you keep your money?'}
          </h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {archived
              ? 'Zero-balance accounts can be archived and restored later.'
              : 'Start with cash, a bank account or a card. Your opening balance won’t count as income.'}
          </p>
        </section>
      ) : (
        <div className="grid gap-6">
          {[...groups]
            .sort(([a], [b]) => position(a) - position(b) || a.localeCompare(b))
            .map(([group, rows]) => (
              <section key={group}>
                <h2 className="section-title mb-2">{group}</h2>
                <div className="ledger-list">
                  {rows.map((w) => (
                    <Link key={w.id} to={'/accounts/' + w.id} className="ledger-row">
                      <WalletIcon item={w} />
                      <div className="min-w-0 flex-[1_1_7rem]">
                        <h3 className="font-semibold">{w.name}</h3>
                        <p className="text-sm text-muted-foreground">
                          {w.customType ?? kinds[w.kind]}
                          <span className="@max-[29rem]:sr-only"> · {breakdown(w)}</span>
                        </p>
                      </div>
                      <div className="ml-auto flex max-w-full items-center gap-2">
                        <strong
                          className={cn(
                            'min-w-0 md:text-lg',
                            BigInt(w.balance) < 0n && 'text-expense',
                          )}
                        >
                          <Amount value={w.balance} />
                        </strong>
                        <ChevronRight
                          className="shrink-0 text-muted-foreground"
                          size={18}
                          aria-hidden
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}
    </>
  )
}

function History({ items }: { items: HistoryItem[] }) {
  const [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const dates = items.filter((item) => (!from || item.date >= from) && (!to || item.date <= to))
  return (
    <section className="panel">
      <h2 className="section-title">Balance history</h2>
      <div className="my-4 flex flex-wrap gap-3 text-sm">
        {(['From', 'Through'] as const).map((label) => (
          <label key={label} className="min-w-0 flex-1 basis-36">
            {label}
            <input
              type="date"
              className="field-input mt-1"
              max={today()}
              value={label === 'From' ? from : to}
              onChange={(e) => (label === 'From' ? setFrom : setTo)(e.target.value)}
            />
          </label>
        ))}
      </div>
      {from && to && from > to ? (
        <p role="alert">The end date must follow the start date.</p>
      ) : dates.length === 0 ? (
        <p role="status">No changes in this period.</p>
      ) : (
        <ol className="divide-y">
          {dates.map((item) => (
            <li key={item.id} className="flex flex-wrap justify-between gap-3 py-4">
              <div>
                <p className="font-semibold">{historyTitles[item.purpose]}</p>
                <time className="text-sm text-muted-foreground" dateTime={item.date}>
                  {dayLabel(item.date)}
                </time>
              </div>
              <div className="ml-auto text-right">
                <p className="font-semibold">
                  <Amount value={item.change} plus />
                </p>
                <p className="text-sm text-muted-foreground">
                  Balance <Amount value={item.balance} />
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Screen({ items, store, owner }: { items: Wallet[]; store: WalletStore; owner: string }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [, , id, action, extra] = pathname.split('/')
  const w = items.find((item) => item.id === id)
  const operation = useRef<{ key: string; request: string } | null>(null)
  const [confirm, setConfirm] = useState(false)
  const mutation = useMutation({
    mutationFn: async (request: Command) => {
      const serialized = JSON.stringify(request)
      if (operation.current?.request !== serialized)
        operation.current = { key: crypto.randomUUID(), request: serialized }
      return store.save(operation.current.key, request)
    },
    onSuccess: async (saved, request) => {
      await cache.invalidateQueries({ queryKey: [owner, 'wallets'] })
      await cache.invalidateQueries({ queryKey: [owner, 'overview'] })
      setConfirm(false)
      void navigate(request.action === 'archive' ? '/accounts/archived' : '/accounts/' + saved, {
        replace: true,
      })
    },
  })
  const history = useQuery({
    queryKey: [owner, 'wallets', id, 'history'],
    queryFn: ({ signal }) => store.history(w?.id ?? '', signal),
    enabled: !!w && (!action || action === 'history'),
    retry: false,
  })
  if (!id || id === 'archived') return <List items={items} archived={id === 'archived'} />
  const mode = id === 'new' ? 'create' : action
  if (
    !extra &&
    (mode === 'create' || ((mode === 'edit' || mode === 'correct') && w && !w.archived))
  )
    return (
      <AccountForm
        mode={mode}
        wallet={w}
        all={items}
        save={mutation.mutate}
        pending={mutation.isPending}
        error={mutation.error?.message}
      />
    )
  if (!w || extra || (action && action !== 'history'))
    return (
      <>
        <h1 className="section-title">Account unavailable</h1>
        <Link className="auth-link" to="/accounts">
          Back to accounts
        </Link>
      </>
    )
  const reason = archiveReason(w)
  const verb = w.archived ? 'Restore' : 'Archive'
  return (
    <>
      <Link className="auth-link mb-4 gap-2" to={w.archived ? '/accounts/archived' : '/accounts'}>
        <ArrowLeft size={18} aria-hidden />
        Accounts
      </Link>
      <div className="grid items-start gap-6 @min-[50rem]:grid-cols-[2fr_3fr]">
        <section className="min-w-0">
          <div className="balance-surface p-[var(--panel-padding)]">
            <div className="flex items-center gap-3">
              <WalletIcon item={w} />
              <div>
                <p className="text-sm text-muted-foreground">
                  {w.customType ?? kinds[w.kind]}
                  {w.archived ? ' · Archived' : ''}
                </p>
                <h1 className="section-title">{w.name}</h1>
              </div>
            </div>
            <p className="balance-number mt-5">
              <Amount value={w.balance} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{breakdown(w)}</p>
            <p className="mt-4 text-sm">Opened {dayLabel(w.openedOn)}</p>
          </div>
          {!w.archived && (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <Button asChild>
                <Link to={'/accounts/' + w.id + '/correct'}>Correct balance</Link>
              </Button>
              <Link className="auth-link" to={'/accounts/' + w.id + '/edit'}>
                Edit account
              </Link>
            </div>
          )}
          <Dialog open={confirm} onOpenChange={setConfirm}>
            <DialogTrigger asChild>
              <Button variant="ghost" className="mt-4" disabled={!!reason && !w.archived}>
                <Archive aria-hidden />
                {verb} account
              </Button>
            </DialogTrigger>
            <DialogContent
              title={verb + ' ' + w.name + '?'}
              description={
                w.archived
                  ? 'This account will return to your active list.'
                  : 'This hides the account from your active list. Its history stays available.'
              }
            >
              {mutation.error && (
                <p className="mt-3 text-expense" role="alert">
                  {mutation.error.message}
                </p>
              )}
              <div className="mt-6 flex flex-wrap justify-end gap-5">
                <DialogClose asChild>
                  <Button variant="ghost">Cancel</Button>
                </DialogClose>
                <Button
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate({
                      action: w.archived ? 'restore' : 'archive',
                      id: w.id,
                      version: w.version,
                    })
                  }
                >
                  {verb}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          {reason && !w.archived && <p className="text-sm text-muted-foreground">{reason}</p>}
        </section>
        {history.isError ? (
          <Button onClick={() => void history.refetch()}>Retry history</Button>
        ) : history.data ? (
          <History items={history.data} />
        ) : (
          <p role="status">Loading history…</p>
        )}
      </div>
    </>
  )
}

export default function Accounts({ owner, store }: { owner: string; store: WalletStore }) {
  const { pathname } = useLocation()
  const accounts = useQuery({
    queryKey: [owner, 'wallets'],
    queryFn: ({ signal }) => store.list(signal),
    retry: false,
  })
  useEffect(() => {
    document.title =
      (document.querySelector('main h1')?.textContent ?? 'Accounts') + ' · Money Tracker'
  }, [pathname, accounts.isPending])
  if (accounts.isError)
    return (
      <>
        <h1 className="section-title">Couldn’t load accounts</h1>
        <Button className="mt-4" onClick={() => void accounts.refetch()}>
          Retry
        </Button>
      </>
    )
  if (accounts.isPending) return <p role="status">Loading accounts…</p>
  return <Screen key={pathname} owner={owner} items={accounts.data} store={store} />
}
