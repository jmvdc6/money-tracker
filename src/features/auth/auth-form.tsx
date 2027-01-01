import { useForm } from '@tanstack/react-form'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Identity } from './service'
import { describeFailure, emailSchema, passwordSchema } from './validation'

const copy = {
  'sign-in': ['Welcome back', '', 'Sign in'],
  register: ['Create an account', 'We’ll send a link to confirm your email.', 'Create account'],
  'forgot-password': [
    'Forgot password?',
    'Enter your email to request a reset link.',
    'Send reset link',
  ],
  'reset-password': [
    'Set a new password',
    'Choose a password you haven’t used before.',
    'Save password',
  ],
} as const
type Mode = keyof typeof copy

const input = 'field-input mt-1.5'
export function AuthForm({
  identity,
  mode,
  onSent,
}: {
  identity: Pick<Identity, 'signIn' | 'register' | 'recover' | 'changePassword'>
  mode: Mode
  onSent: (email: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  const [title, summary, action] = copy[mode]
  const signingIn = mode === 'sign-in'
  const resetting = mode === 'reset-password'
  const forgot = mode === 'forgot-password'
  const form = useForm({
    defaultValues: { email: '', password: '', remember: false },
    onSubmit: async ({ value }) => {
      setFailure('')
      const email = value.email.trim()
      try {
        const error = signingIn
          ? await identity.signIn(email, value.password, value.remember)
          : resetting
            ? await identity.changePassword(value.password)
            : forgot
              ? await identity.recover(email)
              : await identity.register(email, value.password)
        if (error && !(forgot && error.status && error.status >= 400 && error.status < 429)) {
          setFailure(describeFailure(error.status, mode))
          return
        }
        if (resetting) {
          void navigate('/sign-in', { replace: true, state: { notice: 'updated' } })
        } else if (!signingIn) {
          onSent(email)
          void navigate('/verify', {
            replace: true,
            state: { notice: forgot ? 'reset' : 'signup' },
          })
        }
      } catch {
        setFailure(describeFailure(undefined, mode))
      }
    },
  })
  return (
    <>
      <h1 className="page-title">{title}</h1>
      {summary && <p className="mt-2 text-muted-foreground">{summary}</p>}
      <form
        className="mt-6 grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!form.state.isSubmitting) void form.handleSubmit()
        }}
      >
        {!resetting && (
          <form.Field name="email" validators={{ onSubmit: emailSchema }}>
            {(field) => (
              <div>
                <label htmlFor="email" className="font-medium">
                  Email
                </label>
                <input
                  id="email"
                  className={input}
                  type="email"
                  autoComplete="email"
                  required
                  name="email"
                  value={field.state.value}
                  aria-invalid={!field.state.meta.isValid}
                  aria-describedby="email-error"
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <p id="email-error" role="alert" className="text-sm text-expense">
                  {field.state.meta.errors[0]?.message}
                </p>
              </div>
            )}
          </form.Field>
        )}
        {!forgot && (
          <form.Field name="password" validators={{ onSubmit: passwordSchema }}>
            {(field) => (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="font-medium" htmlFor="password">
                    {resetting ? 'New password' : 'Password'}
                  </label>
                  {signingIn && (
                    <Link
                      className="auth-link shrink-0 text-sm whitespace-nowrap"
                      to="/forgot-password"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="password"
                    className={input + ' pr-14'}
                    type={visible ? 'text' : 'password'}
                    required
                    autoComplete={signingIn ? 'current-password' : 'new-password'}
                    name="password"
                    value={field.state.value}
                    aria-invalid={!field.state.meta.isValid}
                    aria-describedby="password-message"
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <Button
                    variant="ghost"
                    type="button"
                    size="icon"
                    className="absolute right-0.5 bottom-0"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  </Button>
                </div>
                <p
                  id="password-message"
                  aria-live="polite"
                  className={
                    field.state.meta.isValid
                      ? 'mt-1 text-sm text-muted-foreground'
                      : 'mt-1 text-sm text-expense'
                  }
                >
                  {field.state.meta.errors[0]?.message ??
                    (!signingIn ? 'Use 12 to 128 characters.' : '')}
                </p>
              </div>
            )}
          </form.Field>
        )}
        {signingIn && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
            <form.Field name="remember">
              {(field) => (
                <label className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    className="size-4 accent-primary"
                    type="checkbox"
                    checked={field.state.value}
                    onChange={(event) => field.handleChange(event.target.checked)}
                  />
                  Remember this device
                </label>
              )}
            </form.Field>
          </div>
        )}
        {failure && (
          <p role="alert" className="text-sm text-expense">
            {failure}
          </p>
        )}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(pending) => (
            <Button type="submit" className="min-h-12 text-base" disabled={pending}>
              {pending ? 'Please wait…' : action}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <div className="mt-4 text-center text-sm">
        {signingIn ? (
          <>
            <span className="text-muted-foreground">New here? </span>
            <Link className="auth-link" to="/register">
              Create an account
            </Link>
          </>
        ) : (
          <Link className="auth-link" to="/sign-in">
            Back to sign in
          </Link>
        )}
      </div>
    </>
  )
}
