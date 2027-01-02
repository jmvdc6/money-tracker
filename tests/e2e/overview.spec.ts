import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { z } from 'zod'
import { anonymous, confirmedUser, login } from './local'
import { chooseJanuary, openMonthPicker, overviewFixture } from './overview-fixture'

test('MVP overview reconciles, traces a split edit, masks on reload and exports owner data', async ({
  page,
}) => {
  test.setTimeout(85000)
  await page.setViewportSize({ width: 390, height: 844 })
  const user = await confirmedUser()
  const { expense, bank, savings } = await overviewFixture(user)
  await login(page, user.account)
  await chooseJanuary(page)
  await expect(page.getByTestId('available-balance')).toHaveText('₱1,380.00')
  await expect(page.getByRole('button', { name: /^Income ₱500.00$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Spending ₱120.00$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Net cash movement ₱380.00$/ })).toBeVisible()
  await page.getByRole('button', { name: /^Transport ₱30.00$/ }).click()
  const drill = page.getByRole('dialog', { name: 'Transport' })
  await expect(drill.getByRole('link', { name: /Groceries and train/ })).toContainText('₱30.00')
  await drill.getByRole('link', { name: /Groceries and train/ }).click()
  await page.getByRole('link', { name: 'Edit transaction' }).click()
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible()
  await page.getByLabel('Amount (PHP)', { exact: true }).fill('110')
  await page.getByLabel('Split amount 2').fill('20')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL('/transactions/' + expense)
  await page.getByRole('link', { name: 'View history' }).click()
  await expect(page.getByRole('heading', { name: /Reversal/ })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Home', exact: true })
    .click()
  await chooseJanuary(page)
  await expect(page.getByTestId('available-balance')).toHaveText('₱1,390.00')
  await expect(page.getByRole('button', { name: /^Spending ₱110.00$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Daily', exact: true }).click()
  await page.getByText('Daily amounts', { exact: true }).click()
  await expect(page.getByRole('table', { name: 'Cash movement by date' })).toBeVisible()
  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await expect(page.getByTestId('available-balance')).toHaveText('••••')
  await expect(page.getByRole('table', { name: 'Cash movement by date' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('available-balance')).toHaveText('••••')
  await page.goto('/accounts/' + bank)
  await expect(page.getByRole('heading', { name: 'Daily bank' })).toBeVisible()
  await expect(page.getByText('₱1,190.00', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Amount hidden').first()).toBeVisible()
  await page.goto('/data/export')
  await page.getByRole('button', { name: 'Download JSON' }).click()
  const event = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download file' }).click()
  const file = await event
  const path = await file.path()
  if (!path) throw Error('Missing generated test download')
  const data = z
    .object({
      format: z.literal('money-tracker-personal-data'),
      counts: z.object({ wallets: z.literal(2), activity: z.literal(3) }),
      data: z.object({
        postings: z.array(z.object({ account_id: z.uuid(), amount_minor: z.string() })),
        activityEvents: z.array(z.object({ reverses: z.uuid().nullable() })),
      }),
    })
    .parse(JSON.parse(await readFile(path, 'utf8')))
  expect(data.data.activityEvents.some((row) => row.reverses !== null)).toBe(true)
  const balance = (id: string) =>
    data.data.postings
      .filter((row) => row.account_id === id)
      .reduce((result, row) => result + BigInt(row.amount_minor), 0n)
  expect(balance(bank)).toBe(119000n)
  expect(balance(savings)).toBe(20000n)
  expect(data.data.postings.reduce((result, row) => result + BigInt(row.amount_minor), 0n)).toBe(0n)
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/sign-in')
})

test('overview and export are owner-only and a past month leaves today balances unchanged', async ({
  page,
}) => {
  test.setTimeout(60000)
  const user = await confirmedUser()
  await overviewFixture(user)
  const peer = await confirmedUser()
  const other = await peer.client.rpc('overview', { month_start: '2025-01-01' })
  expect(other.error).toBeNull()
  expect(other.data).toMatchObject({ available: '0', expenses: '0', walletCount: 0 })
  const exported = await peer.client.rpc('personal_export')
  expect(exported.error).toBeNull()
  expect(exported.data).toMatchObject({ counts: { wallets: 0, postings: 0, activity: 0 } })
  expect((await anonymous().rpc('overview', { month_start: '2025-01-01' })).error).toBeTruthy()
  await login(page, user.account)
  await chooseJanuary(page)
  await openMonthPicker(page)
  await page.getByRole('button', { name: 'Previous month' }).click()
  await expect(page.getByRole('heading', { name: 'December 2024' })).toBeVisible()
  await expect(page.getByTestId('available-balance')).toHaveText('₱1,380.00')
  await expect(page.getByRole('button', { name: /^Spending ₱0.00$/ })).toBeVisible()
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const picker = await page.getByRole('button', { name: /^Choose reporting month/ }).boundingBox()
    const add = await page.getByRole('link', { name: 'Add transaction' }).boundingBox()
    expect(picker).not.toBeNull()
    expect(add).not.toBeNull()
    expect(Math.abs((picker?.y ?? 0) - (add?.y ?? 0))).toBeLessThan(1)
    expect(Math.abs((picker?.height ?? 0) - (add?.height ?? 0))).toBeLessThan(1)
    expect((picker?.x ?? 0) + (picker?.width ?? 0)).toBeLessThan(add?.x ?? 0)
    await openMonthPicker(page)
    const month = await page.getByLabel('Month', { exact: true }).boundingBox()
    for (const name of ['Previous month', 'Next month']) {
      const arrow = await page.getByRole('button', { name }).boundingBox()
      expect(arrow).not.toBeNull()
      expect(Math.abs((arrow?.y ?? 0) - (month?.y ?? 0))).toBeLessThan(2)
    }
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: /^Choose reporting month/ })).toBeFocused()
  }
})

test('the signed chart supports keyboard, hover and masking without exposing its points', async ({
  page,
}) => {
  const user = await confirmedUser()
  await overviewFixture(user)
  await login(page, user.account)
  await chooseJanuary(page)

  await page.getByRole('button', { name: 'Daily', exact: true }).click()
  const plot = page.getByRole('group', { name: 'Cash movement plot' })
  const income = plot.getByRole('button', { name: /, ₱500\.00$/ })
  const expense = plot.getByRole('button', { name: /, −₱120\.00$/ })
  const readout = page.getByLabel('Selected day')
  await expect(income).toHaveAttribute('tabindex', '0')
  await readout.getByRole('button', { name: 'Next day' }).click()
  await expect(readout).toContainText('−₱120.00')
  await readout.getByRole('button', { name: 'Previous day' }).click()
  await expect(readout).toContainText('₱500.00')
  await expense.hover()
  await expect(readout).toContainText('−₱120.00')
  await expense.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(income).toBeFocused()
  await expect(readout).toContainText('₱500.00')
  await page.keyboard.press('End')
  await expect(readout.locator('time')).toHaveAttribute('datetime', '2025-01-31')
  await expense.click()
  await expect(expense).toHaveAttribute('aria-pressed', 'true')
  await page
    .getByRole('group', { name: 'Chart measure' })
    .getByRole('button', { name: 'Spending' })
    .click()
  await expect(page.getByRole('group', { name: 'Spending plot' })).toBeVisible()
  await expect(readout).toContainText('₱120.00')
  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await expect(page.getByRole('group', { name: 'Spending plot' })).toHaveCount(0)
  await expect(readout).toHaveCount(0)
})

test('weekly cash flow and the wallet deck use the current ledger values', async ({ page }) => {
  test.setTimeout(60000)
  const user = await confirmedUser()
  const { bank, savings } = await overviewFixture(user)
  await login(page, user.account)
  await chooseJanuary(page)

  const deck = page.getByRole('region', { name: 'Your wallets' })
  await deck.getByRole('button', { name: 'Daily bank', exact: true }).click()
  await expect(deck.getByRole('link', { name: /Daily bank/ })).toContainText('₱1,180.00')
  await expect(deck.getByRole('link', { name: /Daily bank/ })).toHaveAttribute(
    'href',
    '/accounts/' + bank,
  )
  await deck.getByRole('button', { name: 'Next wallet' }).click()
  await expect(deck.getByRole('link', { name: /Holiday fund/ })).toContainText('₱200.00')
  await expect(deck.getByRole('link', { name: /Holiday fund/ })).toHaveAttribute(
    'href',
    '/accounts/' + savings,
  )
  const weeks = page.getByRole('group', { name: 'Weekly income and spending' })
  const second = weeks.getByRole('button', { name: /Week 2, income ₱500.00, spending ₱120.00/ })
  await second.focus()
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Selected week')).toContainText('₱500.00')
  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await expect(weeks).toHaveCount(0)
  await expect(
    deck.getByRole('link', { name: /Holiday fund/ }).getByLabel('Amount hidden'),
  ).toBeVisible()
})

test('wallet cards shuffle in both directions and keep a stable layout', async ({ page }) => {
  test.setTimeout(60000)
  const user = await confirmedUser()
  await overviewFixture(user)
  const added = await user.client.rpc('wallet_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'bank',
      name: 'Reserve wallet for household bills and emergency travel',
      date: '2025-01-01',
      amount: '0',
      available: true,
    },
  })
  expect(added.error).toBeNull()
  await page.setViewportSize({ width: 320, height: 700 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await login(page, user.account)
  const deck = page.getByRole('region', { name: 'Your wallets' })
  const stack = deck.locator('.wallet-deck')
  const indicator = deck.locator('.wallet-indicator')
  const next = deck.getByRole('button', { name: 'Next wallet' })
  const previous = deck.getByRole('button', { name: 'Previous wallet' })
  await expect(deck.getByRole('link', { name: /Daily bank/ })).toBeVisible()
  const height = await stack.evaluate((element) => element.getBoundingClientRect().height)
  await page.addStyleTag({
    content:
      '.wallet-stage .wallet-front, .wallet-deck .wallet-layer { animation-play-state: paused !important; }',
  })
  await indicator.evaluate((element) => {
    element.addEventListener('transitionrun', (event) => {
      if (event instanceof TransitionEvent && event.propertyName === 'transform')
        element.setAttribute('data-indicator-slid', 'true')
    })
  })

  async function checkShuffle(direction: 'next' | 'previous', angleSign: number) {
    await expect(stack).toHaveAttribute('data-shuffle', direction)
    const crossing = await stack.evaluate((element) => {
      const outgoing = element.querySelector('.wallet-departing')!
      const incoming = element.querySelector('.wallet-slot > .wallet-front')!
      const departure = outgoing.getAnimations()[0]!
      const arrival = incoming.getAnimations()[0]!
      if (!departure || !arrival) throw Error('Both cards must animate')
      departure.currentTime = 168
      arrival.currentTime = 168
      const layers = Array.from(element.querySelectorAll('.wallet-layer'), (layer) => {
        const movement = layer.getAnimations()[0]
        if (!movement) throw Error('Every rear layer must animate')
        movement.currentTime = 145
        return new DOMMatrixReadOnly(getComputedStyle(layer).transform).m42
      })
      return {
        outgoingX: new DOMMatrixReadOnly(getComputedStyle(outgoing).transform).m41,
        incomingX: new DOMMatrixReadOnly(getComputedStyle(incoming).transform).m41,
        layers,
        height: element.getBoundingClientRect().height,
      }
    })
    expect(crossing.outgoingX * angleSign).toBeGreaterThan(0)
    expect(crossing.incomingX * angleSign).toBeLessThan(0)
    expect(crossing.layers).toHaveLength(2)
    expect(crossing.layers.every((offset) => Math.abs(offset) > 1)).toBe(true)
    const shiftingLayer = direction === 'next' ? crossing.layers.at(-1)! : crossing.layers[0]!
    expect(shiftingLayer * angleSign).toBeGreaterThan(0)
    expect(crossing.height).toBe(height)
  }

  await next.focus()
  await page.keyboard.press('Enter')
  await expect(next).toBeFocused()
  await expect(deck.getByRole('link', { name: /Holiday fund/ })).toBeAttached()
  await checkShuffle('next', -1)
  await expect(indicator).toHaveAttribute('data-indicator-slid', 'true')
  await next.click()
  await expect(deck.getByRole('link', { name: /Holiday fund/ })).toBeVisible()
  await stack.locator('.wallet-departing').evaluate((el) => el.getAnimations()[0]!.finish())
  await expect(deck.getByRole('link', { name: /Reserve wallet/ })).toBeVisible()
  await checkShuffle('next', -1)
  await stack.locator('.wallet-departing').evaluate((el) => el.getAnimations()[0]!.finish())
  await expect(stack.locator('.wallet-departing')).toHaveCount(0)
  await previous.click()
  await checkShuffle('previous', 1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(stack.locator('.wallet-departing')).toHaveCount(0)
  await expect(deck.getByRole('link', { name: /Holiday fund/ })).toBeVisible()
  await expect(indicator).toHaveCSS('transition-duration', '0s')
  await next.click()
  await expect(deck.getByRole('link', { name: /Reserve wallet/ })).toBeVisible()
  await expect(stack).not.toHaveAttribute('data-shuffle')
  expect(await stack.evaluate((element) => element.getBoundingClientRect().height)).toBe(height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('wallet swipes change selection without swallowing vertical scroll or subsequent taps', async ({
  page,
}) => {
  const user = await confirmedUser()
  const { bank } = await overviewFixture(user)
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, user.account)
  const deck = page.getByRole('region', { name: 'Your wallets' })
  const stack = deck.locator('.wallet-deck')
  const bankLink = deck.getByRole('link', { name: /Daily bank/ })
  const holiday = deck.getByRole('link', { name: /Holiday fund/ })
  await expect(bankLink).toBeVisible()
  await expect(stack).toHaveCSS('touch-action', /pan-y/)

  async function gesture(x: number, y: number, end: 'pointerup' | 'pointercancel' = 'pointerup') {
    const pointer = { pointerId: 1, pointerType: 'touch', isPrimary: true }
    await stack.dispatchEvent('pointerdown', { ...pointer, clientX: 180, clientY: 120 })
    await stack.dispatchEvent(end, { ...pointer, clientX: x, clientY: y })
  }

  await gesture(80, 124)
  await expect(holiday).toBeVisible()
  await holiday.dispatchEvent('click', { detail: 1 })
  await expect(page).toHaveURL(/\/home$/)
  await gesture(110, 250)
  await expect(holiday).toBeVisible()
  await gesture(270, 120, 'pointercancel')
  await expect(holiday).toBeVisible()
  await gesture(275, 121)
  await expect(bankLink).toBeVisible()
  await gesture(183, 121)
  await bankLink.dispatchEvent('click', { detail: 1 })
  await expect(page).toHaveURL(new RegExp('/accounts/' + bank + '$'))
})
