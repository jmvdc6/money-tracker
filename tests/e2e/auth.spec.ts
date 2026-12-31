import { test, expect } from '@playwright/test'
import { anonymous, confirmedUser, credentials, login, messageLink } from './local'

test('email confirmation, remembered sign-in, logout, recovery and reauthentication', async ({
  page,
}) => {
  test.setTimeout(60000)
  const account = credentials()
  await page.goto('/home')
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page.getByRole('heading', { name: 'Create an account', exact: true })).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Check your email')).toBeVisible()
  await page.goto(await messageLink(account.email, 'signup'))
  await expect(page.getByText(/Email confirmed/)).toBeVisible()
  await expect(page).toHaveURL(/\/sign-in$/)
  await login(page, account, true)
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).some((key) => key.startsWith('money-tracker.session.')),
    ),
  ).toBe(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.goto('/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill(account.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByText('Check your email')).toBeVisible()
  await page.goto(await messageLink(account.email, 'recovery'))
  await expect(page).toHaveURL(/\/reset-password$/)
  const next = credentials().password
  await page.getByLabel('New password', { exact: true }).fill(next)
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByText(/Password updated/)).toBeVisible()
  expect((await anonymous().auth.signInWithPassword(account)).error).toBeTruthy()
  await login(page, { ...account, password: next })
})

test('anonymous and foreign users cannot access or mutate another profile', async () => {
  const alice = await confirmedUser()
  const bob = await confirmedUser()
  const own = await alice.client.from('profiles').select('*')
  expect(own.data).toEqual([
    {
      user_id: alice.id,
      currency: 'PHP',
      minor_digits: 2,
      time_zone: 'Asia/Manila',
      locale: 'en-PH',
    },
  ])
  expect((await bob.client.from('profiles').select().eq('user_id', alice.id)).data).toEqual([])
  expect((await anonymous().from('profiles').select()).error).toBeTruthy()
  expect(
    (await bob.client.from('profiles').update({ locale: 'en-PH' }).eq('user_id', alice.id)).error,
  ).toBeTruthy()
  expect((await alice.client.from('profiles').insert({ user_id: bob.id })).error).toBeTruthy()
  expect((await alice.client.from('profiles').delete().eq('user_id', alice.id)).error).toBeTruthy()
  expect((await alice.client.schema('ledger').from('postings').select()).error).toBeTruthy()
})

test('expired session without a valid refresh token returns to sign in', async ({ page }) => {
  await login(page, (await confirmedUser()).account)
  await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find((key) => key.startsWith('money-tracker.session.'))
    if (!key) throw Error('Session should be tab-scoped')
    const raw = sessionStorage.getItem(key)
    if (!raw) throw Error('No session')
    const session: unknown = JSON.parse(raw)
    if (!session || typeof session !== 'object') throw Error('Invalid session')
    sessionStorage.setItem(
      key,
      JSON.stringify({ ...session, expires_at: 1, refresh_token: 'expired' }),
    )
  })
  await page.reload()
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.getByRole('heading', { name: 'Home' })).toHaveCount(0)
})

test('invalid recovery and callback links do not open the workspace', async ({ page }) => {
  await page.goto('/reset-password')
  await expect(page.getByText('This link is unavailable')).toBeVisible()
  await page.goto('/auth/callback?code=invalid&next=https://example.invalid')
  await expect(page.getByText('This link is unavailable')).toBeVisible()
  await expect(page).toHaveURL(/\/auth\/callback$/)
})
