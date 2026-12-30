import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import type { Identity } from './service'
import { describeFailure } from './validation'

const AuthForm = lazy(() => import('./auth-form').then((m) => ({ default: m.AuthForm })))

export function Frame({ children }: { children: ReactNode }) {
  return (
    <main
      tabIndex={-1}
      className="focus:outline-none mx-auto flex min-h-dvh max-w-[68rem] flex-col justify-center gap-8 px-5 py-[max(2rem,env(safe-area-inset-top),env(safe-area-inset-bottom))] lg:flex-row lg:items-center lg:gap-16 lg:px-10"
    >
      <div className="hidden w-1/2 rounded-3xl bg-hero py-16 lg:block">
        <img width="500" height="320" className="mx-auto w-full" src="/wallet.svg" alt="" />
      </div>
      <div className="mx-auto w-full max-w-[25rem]">
        <div className="mb-9 flex items-center gap-3 text-lg font-semibold tracking-tight">
          <img src="/mark.svg" width="40" height="40" alt="" />
          Money Tracker
        </div>
        {children}
      </div>
    </main>
  )
}

function Verify({ identity, email, reset }: { identity: Identity; email: string; reset: boolean }) {
  const [seconds, setSeconds] = useState(60)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  useEffect(() => {
    if (seconds === 0) return
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [seconds])
  async function resend() {
    setSending(true)
    try {
      const error = reset ? await identity.recover(email) : await identity.resend(email)
      setMessage(
        error ? describeFailure(error.status, 'verify') : 'Check your inbox for a new link.',
      )
    } catch {
      setMessage(describeFailure(undefined, 'verify'))
    } finally {
      setSeconds(60)
      setSending(false)
    }
  }
  return (
    <>
      <h1 className="text-3xl font-semibold">Check your email</h1>
      <p className="my-4">
        {reset
          ? 'If an account matches, you’ll receive a password reset link.'
          : 'Use the confirmation link sent to your email.'}{' '}
        Open the latest link in this browser within 15 minutes.
      </p>
      {email && (
        <Button className="w-full" onClick={() => void resend()} disabled={sending || seconds > 0}>
          {sending ? 'Sending…' : seconds ? 'Resend in ' + seconds + 's' : 'Resend email'}
        </Button>
      )}
      <p role="status" className="text-sm">
        {message}
      </p>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Link className="auth-link" to={reset ? '/forgot-password' : '/register'}>
          Change email
        </Link>
        <Link className="auth-link" to="/sign-in">
          Back to sign in
        </Link>
      </div>
    </>
  )
}

const notices = {
  confirmed: 'Email confirmed. You can now sign in.',
  updated: 'Password updated. Sign in again.',
  expired: 'Session ended. Please sign in again.',
  local: 'Signed out here. The server could not confirm sign-out.',
}

export function Access({ identity, expired }: { identity: Identity; expired: boolean }) {
  const route = useLocation()
  const { pathname } = route
  const state: unknown = route.state
  const [email, setEmail] = useState('')
  const navigate = useNavigate()
  const notice =
    typeof state === 'object' && state !== null && 'notice' in state ? String(state.notice) : ''
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    document.title = 'Account · Money Tracker'
    document.querySelector('main')?.focus()
  }, [pathname])
  useEffect(() => {
    if (pathname !== '/auth/callback') return
    let current = true
    void (identity.exchange ?? Promise.resolve('invalid')).then((result) => {
      if (!current) return
      if (result === 'invalid') setInvalid(true)
      else if (result === 'recovery') void navigate('/reset-password', { replace: true })
      else void navigate('/sign-in', { replace: true, state: { notice: 'confirmed' } })
    })
    return () => {
      current = false
    }
  }, [identity, navigate, pathname])

  if (pathname === '/auth/callback' || (pathname === '/reset-password' && !identity.canReset())) {
    return (
      <Frame>
        {!invalid && pathname === '/auth/callback' ? (
          <p role="status">Checking your link…</p>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">This link is unavailable</h1>
            <p className="my-4">
              It may have expired or already been used. Open the latest link in the browser where
              you requested it.
            </p>
            <Link className="auth-link" to="/forgot-password">
              Request a password reset
            </Link>
            <br />
            <Link className="auth-link" to="/sign-in">
              Back to sign in
            </Link>
          </>
        )}
      </Frame>
    )
  }
  if (pathname === '/verify')
    return (
      <Frame>
        <Verify identity={identity} email={email} reset={notice === 'reset'} />
      </Frame>
    )
  const mode = pathname.slice(1)
  if (
    mode !== 'sign-in' &&
    mode !== 'register' &&
    mode !== 'forgot-password' &&
    mode !== 'reset-password'
  )
    return <Navigate replace to="/sign-in" />
  const feedback =
    route.search === '?local=1'
      ? notices.local
      : Object.hasOwn(notices, notice)
        ? notices[notice as keyof typeof notices]
        : expired
          ? notices.expired
          : ''
  return (
    <Frame>
      {mode === 'sign-in' && feedback && (
        <p role="status" className="mb-4 rounded-control bg-muted p-3">
          {feedback}
        </p>
      )}
      <Suspense fallback={<p role="status">Loading…</p>}>
        <AuthForm key={mode} identity={identity} mode={mode} onSent={setEmail} />
      </Suspense>
    </Frame>
  )
}
