import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { expect, type Page } from '@playwright/test'
import { z } from 'zod'

const env = parseEnv(readFileSync('.env.local', 'utf8'))
const local = z.string().regex(/^http:\/\/127\.0\.0\.1:\d+$/)
export const api = local.parse(env.VITE_SUPABASE_URL)
const mail = local.parse(env.MAILPIT_URL)
const key = z.string().startsWith('sb_publishable_').parse(env.VITE_SUPABASE_PUBLISHABLE_KEY)

export function credentials() {
  return { email: randomUUID() + '@example.test', password: randomUUID() }
}

export function anonymous() {
  return createClient(api, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { schema: 'api' },
  })
}

export async function messageLink(email: string, type: 'signup' | 'recovery') {
  let target: string | undefined
  await expect
    .poll(
      async () => {
        const messages = z
          .object({ messages: z.array(z.object({ ID: z.string() })) })
          .parse(
            await (
              await fetch(mail + '/api/v1/search?query=' + encodeURIComponent('to:' + email))
            ).json(),
          )
        for (const { ID } of messages.messages) {
          const { HTML } = z
            .object({ HTML: z.string() })
            .parse(await (await fetch(mail + '/api/v1/message/' + ID)).json())
          const href = HTML.match(/href="([^"]+\/verify\?[^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
          if (!href) continue
          const url = new URL(href)
          if (url.origin === api && url.searchParams.get('type') === type) {
            target = url.href
            return true
          }
        }
        return false
      },
      { timeout: 10000, message: 'Expected a local confirmation link' },
    )
    .toBe(true)
  if (!target) throw Error('Missing local message')
  return target
}

export async function confirmedUser() {
  const account = credentials()
  const client = anonymous()
  const { error } = await client.auth.signUp(account)
  if (error) throw Error('Local signup failed: ' + error.code)
  const response = await fetch(await messageLink(account.email, 'signup'), { redirect: 'manual' })
  if (response.status !== 302 && response.status !== 303)
    throw Error('Could not verify local email')
  const session = await client.auth.signInWithPassword(account)
  if (!session.data.user) throw Error('Local sign-in failed')
  return { account, client, id: session.data.user.id }
}

export async function login(page: Page, account: ReturnType<typeof credentials>, remember = false) {
  await page.goto('/sign-in')
  await page.getByLabel('Email', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  if (remember) await page.getByLabel('Remember this device').check()
  await page.getByRole('button', { name: 'Sign in' }).click()
  // Auth, the profile request and the split workspace bundle all precede Home.
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible({ timeout: 15000 })
}
