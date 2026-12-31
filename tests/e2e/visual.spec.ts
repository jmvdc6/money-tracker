import { test, expect } from '@playwright/test'
import { confirmedUser, login, type credentials } from './local'
import { activityFixture } from './activity-fixture'
import { chooseJanuary, overviewFixture } from './overview-fixture'
let account: ReturnType<typeof credentials>
test.beforeAll(async () => {
  account = (await confirmedUser()).account
})

for (const [width, height, colorScheme] of [
  [390, 844, 'light'],
  [390, 844, 'dark'],
  [820, 1180, 'dark'],
  [820, 1180, 'light'],
  [1440, 900, 'light'],
  [1440, 900, 'dark'],
] as const) {
  test('overview ' + width + ' ' + colorScheme, async ({ page }) => {
    const user = await confirmedUser()
    await overviewFixture(user)
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await login(page, user.account)
    await page.clock.setFixedTime(new Date('2026-12-30T02:00:00Z'))
    await page.goto('/home')
    await chooseJanuary(page)
    await expect(page.getByTestId('available-balance')).toHaveText('₱1,380.00')
    await page.mouse.move(0, 0)
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    await expect(page).toHaveScreenshot('overview-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
    if (width === 390) {
      const chart = page.getByRole('region', { name: 'Daily totals' })
      await chart.evaluate((element) => element.scrollIntoView({ block: 'center' }))
      await expect(chart).toHaveScreenshot('chart-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
    }
  })
}

for (const [width, height, colorScheme] of [
  [390, 844, 'light'],
  [820, 1180, 'dark'],
  [1440, 900, 'light'],
] as const) {
  test('activity ' + width, async ({ page }) => {
    const user = await confirmedUser()
    const { bank, savings, food, travel } = await activityFixture(user)
    for (const request of [
      {
        kind: 'expense',
        walletId: bank,
        date: '2025-01-12',
        amount: '45020',
        note: 'Saturday groceries',
        parts: [{ labelId: food, amount: '45020' }],
      },
      {
        kind: 'transfer',
        walletId: bank,
        destinationId: savings,
        date: '2025-01-12',
        amount: '35000',
        note: 'Set aside for the trip',
      },
      {
        kind: 'expense',
        walletId: bank,
        date: '2025-01-11',
        amount: '7625',
        note: 'Train ticket',
        parts: [{ labelId: travel, amount: '7625' }],
      },
    ]) {
      const result = await user.client.rpc('activity_command', {
        operation: crypto.randomUUID(),
        request: { action: 'create', ...request },
      })
      expect(result.error).toBeNull()
    }
    await login(page, user.account)
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await page.goto('/transactions')
    await expect(page.getByText('Saturday groceries', { exact: true })).toBeVisible()
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    await expect(page).toHaveScreenshot('activity-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
  })
}

for (const [width, height, colorScheme] of [
  [390, 844, 'light'],
  [820, 1180, 'dark'],
  [1440, 900, 'light'],
] as const) {
  test('categories ' + width, async ({ page }) => {
    await login(page, account)
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await page.goto('/settings/categories')
    await expect(page.getByText('Food & drinks', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Add subcategory to Food & drinks' }).click()
    await page.getByLabel('Subcategory name').fill('Groceries')
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    await expect(page).toHaveScreenshot('categories-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
  })
}

for (const [width, height] of [
  [390, 844],
  [820, 1180],
  [1440, 900],
] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test('home ' + width + ' ' + colorScheme, async ({ page }) => {
      await login(page, account)
      await page.clock.setFixedTime(new Date('2026-12-30T02:00:00Z'))
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme })
      await page.goto('/home')
      await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.addStyleTag({
        content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
      })
      await expect(page).toHaveScreenshot('home-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
    })
  }
}

for (const [width, height, colorScheme] of [
  [390, 844, 'light'],
  [820, 1180, 'dark'],
  [1440, 900, 'light'],
] as const) {
  test('sign-in ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await page.goto('/sign-in')
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    await expect(page).toHaveScreenshot('sign-in-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
  })
}

for (const [width, height, colorScheme] of [
  [390, 844, 'light'],
  [820, 1180, 'dark'],
  [1440, 900, 'light'],
] as const) {
  test('accounts ' + width, async ({ page }) => {
    const user = await confirmedUser()
    for (const [name, kind, amount, available] of [
      ['Daily cash', 'cash', '230050', true],
      ['Main bank', 'bank', '4350000', true],
      ['Travel card', 'credit_card', '-375025', false],
      ['Emergency fund', 'savings', '1200000', false],
    ] as const) {
      const { error } = await user.client.rpc('wallet_command', {
        operation: crypto.randomUUID(),
        request: { action: 'create', name, kind, amount, available, date: '2025-01-01' },
      })
      expect(error).toBeNull()
    }
    await login(page, user.account)
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await page.goto('/accounts')
    await expect(page.getByText('Travel card')).toBeVisible()
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    await expect(page).toHaveScreenshot('accounts-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
  })
}

for (const [width, height] of [
  [390, 844],
  [820, 1180],
  [1440, 900],
] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test('settings and data download ' + width + ' ' + colorScheme, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme })
      await login(page, account)
      await page.goto('/settings/appearance')
      await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
      await page.addStyleTag({
        content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
      })
      await expect(page).toHaveScreenshot('settings-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
      await page.getByRole('link', { name: 'Download personal data' }).click()
      await page.getByRole('button', { name: 'Download JSON' }).click()
      await expect(page.getByRole('dialog', { name: 'Download personal data?' })).toBeVisible()
      if (width !== 820) {
        await expect(page).toHaveScreenshot('data-dialog-' + width + '-' + colorScheme + '.png', {
          animations: 'disabled',
          maxDiffPixelRatio: 0.001,
        })
      }
    })
  }
}

for (const [width, height, colorScheme] of [
  [390, 844, 'dark'],
  [820, 1180, 'light'],
  [1440, 900, 'dark'],
] as const) {
  test('forms and details ' + width, async ({ page }) => {
    const user = await confirmedUser()
    const { bank, expense } = await overviewFixture(user)
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await login(page, user.account)
    await page.clock.setFixedTime(new Date('2026-12-30T02:00:00Z'))
    for (const [name, path] of [
      ['wallet-detail', '/accounts/' + bank],
      ['new-wallet', '/accounts/new'],
      ['entry-detail', '/transactions/' + expense],
      ['edit-entry', '/transactions/' + expense + '/edit'],
    ] as const) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.addStyleTag({
        content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
      })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      await expect(page).toHaveScreenshot(name + '-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
    }
  })
}
