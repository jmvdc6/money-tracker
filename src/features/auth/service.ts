import { billsStore } from '@/features/bills/store'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { walletStore } from '@/features/accounts/store'
import { labelStore } from '@/features/classification/store'
import { activityStore } from '@/features/activity/store'
import { overviewStore } from '@/features/overview/store'
import { savingsStore } from '@/features/savings/store'
import { budgetStore } from '@/features/budgets/store'

export type Profile = Database['api']['Views']['profiles']['Row']

export function createIdentity(url: string, key: string) {
  const endpoint = new URL(url)
  const sessionKey = 'money-tracker.session.' + (endpoint.port || endpoint.hostname)
  const linkKey = sessionKey + '.link'
  const callback = location.origin + '/auth/callback'
  let store = window.sessionStorage
  if (!store.getItem(sessionKey) && window.localStorage.getItem(sessionKey))
    store = window.localStorage
  const client = createClient<Database, 'api'>(url, key, {
    db: { schema: 'api' },
    auth: {
      storageKey: sessionKey,
      detectSessionInUrl: false,
      flowType: 'pkce',
      storage: {
        getItem: (name) => store.getItem(name),
        setItem: (name, value) => store.setItem(name, value),
        removeItem: (name) => store.removeItem(name),
      },
    },
  })

  // Email flows share only the one-time verifier across tabs. A recovery
  // token is never stored on disk or accepted by the workspace client.
  const transient = new Map<string, string>()
  const links = createClient<Database, 'api'>(url, key, {
    db: { schema: 'api' },
    auth: {
      storageKey: linkKey,
      flowType: 'pkce',
      detectSessionInUrl: false,
      autoRefreshToken: false,
      storage: {
        getItem(name) {
          if (name.startsWith(linkKey + '-code-verifier')) return localStorage.getItem(name)
          return transient.get(name) ?? null
        },
        setItem(name, value) {
          if (name.startsWith(linkKey + '-code-verifier')) localStorage.setItem(name, value)
          else transient.set(name, value)
        },
        removeItem(name) {
          if (name.startsWith(linkKey + '-code-verifier')) localStorage.removeItem(name)
          transient.delete(name)
        },
      },
    },
  })
  let recovering = false

  async function consumeLink(code: string | null) {
    if (!code) return 'invalid' as const
    let recoveryEvent = false
    const { data: listener } = links.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') recoveryEvent = true
    })
    try {
      const { data, error } = await links.auth.exchangeCodeForSession(code)
      if (error || !data.session) return 'invalid' as const
      if (recoveryEvent) {
        recovering = true
        return 'recovery' as const
      }
      await links.auth.signOut({ scope: 'local' })
      return 'confirmed' as const
    } catch {
      return 'invalid' as const
    } finally {
      listener.subscription.unsubscribe()
    }
  }
  // Do this once, before mounting StrictMode or the router.
  let exchange
  if (location.pathname === '/auth/callback') {
    const code = new URLSearchParams(location.search).get('code')
    history.replaceState(null, '', location.pathname)
    exchange = consumeLink(code)
  }
  return {
    exchange,
    wallets: walletStore(client),
    labels: labelStore(client),
    activity: activityStore(client),
    overview: overviewStore(client),
    budgets: budgetStore(client),
    savings: savingsStore(client),
    bills: billsStore(client),
    canReset: () => recovering,
    subscribe(notify: (user: string | null) => void) {
      let active = true
      let version = 0
      const { data } = client.auth.onAuthStateChange((event) => {
        if (
          ![
            'INITIAL_SESSION',
            'SIGNED_IN',
            'SIGNED_OUT',
            'TOKEN_REFRESHED',
            'USER_UPDATED',
          ].includes(event)
        )
          return
        const ticket = ++version
        // Re-read this tab's session outside the SDK auth lock. Another tab
        // broadcasting its session must never authenticate a session-only tab.
        setTimeout(() => {
          if (!active || version !== ticket) return
          void client.auth
            .getSession()
            .then(({ data }) => {
              if (active && version === ticket) notify(data.session?.user.id ?? null)
            })
            .catch(() => {
              if (active && version === ticket) notify(null)
            })
        }, 0)
      })
      return () => {
        active = false
        data.subscription.unsubscribe()
      }
    },
    async profile(id: string, signal: AbortSignal) {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('user_id', id)
        .abortSignal(signal)
        .single()
      if (error || data.user_id !== id) throw Error('Unable to verify profile')
      return data
    },
    async signIn(email: string, password: string, remember: boolean) {
      store = remember ? localStorage : sessionStorage
      return (await client.auth.signInWithPassword({ email, password })).error
    },
    async register(email: string, password: string) {
      return (await links.auth.signUp({ email, password, options: { emailRedirectTo: callback } }))
        .error
    },
    async resend(email: string) {
      return (
        await links.auth.resend({ email, type: 'signup', options: { emailRedirectTo: callback } })
      ).error
    },
    async recover(email: string) {
      return (await links.auth.resetPasswordForEmail(email, { redirectTo: callback })).error
    },
    async changePassword(password: string) {
      if (!recovering) throw Error('Invalid recovery')
      const { error } = await links.auth.updateUser({ password })
      if (!error) {
        recovering = false
        try {
          await links.auth.signOut({ scope: 'global' })
        } finally {
          transient.clear()
        }
      }
      return error
    },
    async signOut() {
      try {
        const { error } = await client.auth.signOut({ scope: 'local' })
        return !error
      } catch {
        return false
      } finally {
        store.removeItem(sessionKey)
      }
    },
  }
}

export type Identity = ReturnType<typeof createIdentity>

declare const __MONEY_TRACKER_TARGET__: { url: string; key: string; origin?: string } | null

export function configuredIdentity() {
  const target = __MONEY_TRACKER_TARGET__
  if (!target || (target.origin && target.origin !== location.origin)) return null
  try {
    return createIdentity(target.url, target.key)
  } catch {
    return null
  }
}
