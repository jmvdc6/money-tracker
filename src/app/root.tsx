import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Access, Frame } from '@/features/auth/access'
import type { Identity } from '@/features/auth/service'

const Workspace = lazy(() => import('./app').then((module) => ({ default: module.App })))
const pending = (
  <p className="p-8 text-center text-muted-foreground" role="status">
    Checking your session…
  </p>
)

function Authorized({
  identity,
  id,
  leave,
}: {
  identity: Identity
  id: string
  leave: () => void
}) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { mutations: { retry: false } } }),
  )
  const profile = useQuery(
    {
      queryKey: [id, 'profile'],
      queryFn: ({ signal }) => identity.profile(id, signal),
      retry: false,
    },
    client,
  )
  useEffect(
    () => () => {
      client.clear()
    },
    [client],
  )
  if (profile.isPending) return pending
  if (profile.isError)
    return (
      <Frame>
        <h1 className="page-title">Workspace unavailable</h1>
        <p className="my-4">
          We couldn’t verify your profile. Check your connection or sign in again.
        </p>
        <Button onClick={() => void profile.refetch()}>Retry</Button>
        <Button className="ml-4" variant="ghost" onClick={leave}>
          Sign out
        </Button>
      </Frame>
    )
  return (
    <QueryClientProvider client={client}>
      <Suspense fallback={pending}>
        <Workspace
          profile={profile.data}
          wallets={identity.wallets}
          labels={identity.labels}
          activity={identity.activity}
          overview={identity.overview}
          budgets={identity.budgets}
          savings={identity.savings}
          bills={identity.bills}
          onSignOut={leave}
        />
      </Suspense>
    </QueryClientProvider>
  )
}

function Gate({ identity }: { identity: Identity }) {
  const [user, setUser] = useState<string | null>()
  const [leaving, setLeaving] = useState(false)
  const [expired, setExpired] = useState(false)
  const { pathname } = useLocation()
  useEffect(
    () =>
      identity.subscribe((id) => {
        setUser(id)
        if (id) setExpired(true)
      }),
    [identity],
  )
  function leave() {
    // Unmount the private tree immediately. Let only this transition redirect.
    setLeaving(true)
    void identity
      .signOut()
      .then((confirmed) => location.replace(confirmed ? '/sign-in' : '/sign-in?local=1'))
  }
  if (leaving)
    return (
      <p className="p-8 text-center" role="status">
        Signing out…
      </p>
    )
  if (user === undefined) return pending
  if (!user || pathname === '/auth/callback' || pathname === '/reset-password')
    return <Access identity={identity} expired={expired} />
  if (['/sign-in', '/register', '/forgot-password', '/verify'].includes(pathname))
    return <Navigate replace to="/home" />
  return <Authorized leave={leave} key={user} identity={identity} id={user} />
}

export function Root({ identity }: { identity: Identity | null }) {
  if (!identity)
    return (
      <Frame>
        <h1 className="page-title">Setup required</h1>
        <p className="mt-3">
          Allow site storage in this browser. Start Money Tracker with the verified development
          project or a running local Supabase stack.
        </p>
      </Frame>
    )
  return <Gate identity={identity} />
}
