import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { usePrivacy } from '@/features/settings/privacy'
import type { WalletStore } from '@/features/accounts/store'
import type { LabelStore } from '@/features/classification/store'
import { ActivityDetail } from './activity-detail'
import { ActivityList } from './activity-list'
import { EntryForm } from './entry-form'
import type { Command } from './model'
import type { ActivityStore } from './store'

function Screen({
  owner,
  store,
  walletStore,
  labelStore,
  route,
}: {
  owner: string
  store: ActivityStore
  walletStore: WalletStore
  labelStore: LabelStore
  route: string
}) {
  const [, , id, action, extra] = route.split('/')
  const cache = useQueryClient()
  const { masked, setMasked } = usePrivacy()
  const navigate = useNavigate()
  const operation = useRef<{ key: string; input: string } | null>(null)
  const isNew = id === 'new' && !action
  const form = isNew || action === 'edit' || action === 'refund'
  const walletList = useQuery({
    queryKey: [owner, 'wallets'],
    queryFn: ({ signal }) => walletStore.list(signal),
    retry: false,
    enabled: !id || form,
  })
  const labels = useQuery({
    queryKey: [owner, 'labels'],
    queryFn: ({ signal }) => labelStore.list(signal),
    retry: false,
    enabled: !id || form,
  })
  const transaction = useQuery({
    queryKey: [owner, 'activity', 'detail', id],
    queryFn: ({ signal }) => store.detail(id ?? '', signal),
    enabled: !!id && !isNew && id !== 'new',
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: (command: Command) => {
      const input = JSON.stringify(command)
      if (operation.current?.input !== input)
        operation.current = { key: crypto.randomUUID(), input }
      return store.save(operation.current.key, command)
    },
    onSuccess: async (saved, command) => {
      operation.current = null
      if ('walletId' in command) cache.setQueryData([owner, 'lastActivityWallet'], command.walletId)
      await Promise.all([
        cache.invalidateQueries({ queryKey: [owner, 'activity'] }),
        cache.invalidateQueries({ queryKey: [owner, 'wallets'] }),
        cache.invalidateQueries({ queryKey: [owner, 'labels'] }),
        cache.invalidateQueries({ queryKey: [owner, 'overview'] }),
        cache.invalidateQueries({ queryKey: [owner, 'budgets'] }),
        cache.invalidateQueries({ queryKey: [owner, 'savings'] }),
        cache.invalidateQueries({ queryKey: [owner, 'bills'] }),
      ])
      void navigate('/transactions/' + saved, { replace: true })
    },
  })
  useEffect(() => {
    document.title = 'Activity · Money Tracker'
  }, [route])

  if (
    extra ||
    (id === 'new' && action) ||
    (action && !['edit', 'refund', 'history'].includes(action))
  )
    return <Unavailable />
  if ((!id || form) && (walletList.isError || labels.isError))
    return (
      <Unavailable
        retry={() => {
          void walletList.refetch()
          void labels.refetch()
        }}
      />
    )
  if (id && !isNew && transaction.isError)
    return <Unavailable retry={() => void transaction.refetch()} />
  if (((!id || form) && (!walletList.data || !labels.data)) || (id && !isNew && !transaction.data))
    return (
      <p role="status" className="p-6 text-muted-foreground">
        Loading activity…
      </p>
    )
  if (!id && walletList.data && labels.data)
    return (
      <ActivityList owner={owner} store={store} wallets={walletList.data} labels={labels.data} />
    )
  if (form && walletList.data && labels.data) {
    if (masked && (action === 'edit' || action === 'refund'))
      return (
        <section>
          <h1 className="page-title">Amounts are masked</h1>
          <p className="mt-2 text-muted-foreground">This form includes saved amounts.</p>
          <Button className="mt-4" onClick={() => setMasked(false)}>
            Show amounts
          </Button>
          <Button asChild variant="ghost" className="ml-3">
            <Link to={'/transactions/' + id}>Back to transaction</Link>
          </Button>
        </section>
      )
    const detail = transaction.data
    if (
      detail &&
      (detail.voided ||
        (action === 'edit' && detail.refunds.some((link) => !link.voided)) ||
        (action === 'refund' && !detail.refundable.some((line) => BigInt(line.remaining) > 0n)))
    )
      return <Unavailable />
    const last = cache.getQueryData<string>([owner, 'lastActivityWallet'])
    const active = walletList.data.filter((wallet) => !wallet.archived)
    const defaultWallet =
      active.find((wallet) => wallet.id === last)?.id ??
      active.find((wallet) => wallet.class === 'asset')?.id ??
      active[0]?.id ??
      ''
    return (
      <EntryForm
        wallets={walletList.data}
        labels={labels.data}
        labelStore={labelStore}
        owner={owner}
        defaultWallet={defaultWallet}
        {...(action === 'edit' && detail ? { detail } : {})}
        {...(action === 'refund' && detail ? { origin: detail } : {})}
        pending={mutation.isPending}
        error={mutation.error?.message}
        onSave={mutation.mutate}
        reload={async () => (await transaction.refetch()).data}
      />
    )
  }
  if (transaction.data)
    return (
      <ActivityDetail
        key={transaction.data.version}
        detail={transaction.data}
        save={mutation.mutate}
        pending={mutation.isPending}
        error={mutation.error?.message}
        historyOnly={action === 'history'}
      />
    )
  return <Unavailable />
}

function Unavailable({ retry }: { retry?: () => void }) {
  return (
    <section>
      <h1 className="page-title">Activity unavailable</h1>
      <p className="mt-2 text-muted-foreground">
        Check the connection or choose another transaction.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {retry && <Button onClick={retry}>Retry</Button>}
        <Button asChild variant="ghost">
          <Link to="/transactions">Back to activity</Link>
        </Button>
      </div>
    </section>
  )
}

export default function Activity(props: {
  owner: string
  store: ActivityStore
  walletStore: WalletStore
  labelStore: LabelStore
}) {
  const { pathname } = useLocation()
  return <Screen key={pathname} {...props} route={pathname} />
}
