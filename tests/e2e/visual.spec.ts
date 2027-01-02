import { test, expect } from '@playwright/test'
import { z } from 'zod'
import { confirmedUser, login, type credentials } from './local'
import { activityFixture } from './activity-fixture'
import { chooseJanuary, overviewFixture } from './overview-fixture'
let account: ReturnType<typeof credentials>
test.beforeAll(async () => {
  account = (await confirmedUser()).account
})

async function stackFixture(user: Awaited<ReturnType<typeof confirmedUser>>) {
  let bank = ''
  for (const [name, kind, amount, available] of [
    ['Everyday bank', 'bank', '2166265', true],
    ['Reserve savings', 'savings', '5200000', true],
    ['Digital wallet', 'e_wallet', '1402735', true],
    ['Credit card', 'credit_card', '-845000', false],
  ] as const) {
    const result = await user.client.rpc('wallet_command', {
      operation: crypto.randomUUID(),
      request: { action: 'create', name, kind, amount, available, date: '2024-12-31' },
    })
    expect(result.error).toBeNull()
    if (kind === 'bank') bank = z.uuid().parse(result.data)
  }
  const result = await user.client.rpc('label_list')
  expect(result.error).toBeNull()
  const labels = z.array(z.object({ id: z.uuid(), name: z.string() })).parse(result.data)
  for (const [day, kind, amount, note, label] of [
    ['02', 'income', '4200000', 'Payroll', 'Salary'],
    ['04', 'expense', '1850000', 'January rent', 'Housing'],
    ['06', 'expense', '343075', 'Weekend market', 'Food & drinks'],
    ['09', 'expense', '328050', 'Electric bill', 'Housing'],
    ['10', 'expense', '68000', 'Train fare', 'Transport'],
    ['14', 'expense', '489900', 'Running shoes', 'Shopping'],
    ['15', 'income', '4200000', 'Payroll', 'Salary'],
    ['17', 'expense', '165000', 'Dinner with friends', 'Food & drinks'],
    ['19', 'expense', '272000', 'Bus to Tagaytay', 'Transport'],
    ['21', 'expense', '59000', 'Pharmacy', 'Health'],
    ['24', 'expense', '169900', 'Home internet', 'Housing'],
    ['25', 'expense', '560415', 'Household supplies', 'Shopping'],
    ['27', 'expense', '119825', 'Fuel', 'Transport'],
    ['28', 'income', '240000', 'Project invoice', 'Other income'],
    ['29', 'expense', '136100', 'Supermarket', 'Food & drinks'],
  ] as const) {
    const category = labels.find((item) => item.name === label)
    if (!category) throw Error('Missing visual fixture category ' + label)
    const saved = await user.client.rpc('activity_command', {
      operation: crypto.randomUUID(),
      request: {
        action: 'create',
        kind,
        walletId: bank,
        amount,
        date: '2025-01-' + day,
        note,
        parts: [{ labelId: category.id, amount }],
      },
    })
    expect(saved.error).toBeNull()
  }
}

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
    await stackFixture(user)
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await login(page, user.account)
    await page.clock.setFixedTime(new Date('2026-12-30T02:00:00Z'))
    await page.goto('/home')
    await chooseJanuary(page)
    await expect(page.getByTestId('available-balance')).toHaveText('₱128,477.35')
    const wallets = page.getByRole('region', { name: 'Your wallets' })
    await expect(wallets.getByRole('link', { name: /Everyday bank/ })).toContainText('₱62,450.00')
    await expect(page.getByRole('group', { name: 'Weekly income and spending' })).toBeVisible()
    await page.mouse.move(0, 0)
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    const summaryLines = await page.locator('.summary-cell strong').evaluateAll((amounts) =>
      amounts.map((amount) => {
        const range = document.createRange()
        range.selectNodeContents(amount)
        return new Set(
          [...range.getClientRects()]
            .filter((box) => box.width && box.height)
            .map((box) => box.top),
        ).size
      }),
    )
    expect(summaryLines).toEqual([1, 1, 1, 1, 1, 1])
    await expect(page).toHaveScreenshot('overview-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
    if (width === 390) {
      const chart = page.getByRole('region', { name: 'Cash flow' })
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
      await expect(page.getByRole('link', { name: 'Budgets', exact: true })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Savings', exact: true })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Bills and schedules' })).toBeVisible()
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

test('budget period and exact lines in both themes', async ({ page }) => {
  const user = await confirmedUser()
  const { bank, travel } = await activityFixture(user)
  const budget = await user.client.rpc('budget_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'monthly',
      name: 'Transport budget',
      start: '2025-01-01',
      end: '2025-02-01',
      limit: '400000',
      warning: 80,
      labels: [travel],
    },
  })
  expect(budget.error).toBeNull()
  const posting = await user.client.rpc('activity_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'expense',
      date: '2025-01-17',
      amount: '338000',
      walletId: bank,
      note: 'Monthly train pass',
      parts: [{ amount: '338000', labelId: travel }],
    },
  })
  expect(posting.error).toBeNull()
  await login(page, user.account)
  await page.goto('/budgets/' + budget.data)
  await expect(page.getByRole('link', { name: /Monthly train pass/ })).toBeVisible()
  await page.addStyleTag({
    content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
  })
  for (const [width, height, colorScheme] of [
    [390, 844, 'dark'],
    [820, 1180, 'light'],
    [1440, 900, 'light'],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await expect(page).toHaveScreenshot('budget-' + width + '-' + colorScheme + '.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
    })
  }
})

test('savings goal and contribution form on phone, tablet and desktop', async ({ page }) => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank } = await activityFixture(user)
  const goal = await user.client.rpc('savings_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      name: 'Travel reserve and emergency fund',
      target: '150000',
      walletId: bank,
    },
  })
  expect(goal.error).toBeNull()
  const id = z.uuid().parse(goal.data)
  const reserve = await user.client.rpc('savings_command', {
    operation: crypto.randomUUID(),
    request: { action: 'reserve', id, walletId: bank, amount: '62750' },
  })
  expect(reserve.error).toBeNull()
  await login(page, user.account)
  for (const [width, height, colorScheme] of [
    [390, 844, 'dark'],
    [820, 1180, 'light'],
    [1440, 900, 'light'],
    [320, 780, 'light'],
    [820, 1180, 'dark'],
    [1440, 900, 'dark'],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    const path = '/goals/' + id
    await page.goto(path)
    await expect(page.getByRole('progressbar', { name: 'Savings progress' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    await page
      .locator('main li')
      .filter({ hasText: 'Earmarked' })
      .getByText(/Daily bank ·/)
      .evaluate((element) => {
        element.textContent = 'Daily bank · 2 Jan 2027'
      })
    if (width !== 320) {
      await expect(page).toHaveScreenshot('savings-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
    }
    await page.getByRole('link', { name: 'Contribute' }).click()
    await expect(page.getByRole('button', { name: 'Earmark funds' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
})

test('bill details keep the Stack controls aligned on phone, tablet and desktop', async ({
  page,
}) => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank, travel } = await activityFixture(user)
  const scheduled = await user.client.rpc('bill_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'expense',
      category: 'subscription',
      name: 'Public transit subscription',
      amount: '85000',
      walletId: bank,
      labelId: travel,
      anchor: '2025-01-31',
      cadence: 'once',
      step: 1,
      weekdays: [],
      auto: false,
    },
  })
  expect(scheduled.error).toBeNull()
  const id = z.uuid().parse(scheduled.data)
  const detail = await user.client.rpc('bill_detail', { schedule_id: id })
  const row = z.object({ rows: z.array(z.object({ id: z.uuid() })).min(1) }).parse(detail.data)
    .rows[0]
  if (!row) throw Error('Missing scheduled date')
  await login(page, user.account)
  await page.clock.setFixedTime(new Date('2027-01-02T02:00:00Z'))
  for (const [width, height, colorScheme] of [
    [390, 844, 'dark'],
    [820, 1180, 'light'],
    [1440, 900, 'dark'],
    [320, 780, 'light'],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await page.goto('/bills/' + id + '/occurrences/' + row.id)
    await expect(page.getByRole('heading', { name: 'Public transit subscription' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Record payment' })).toBeVisible()
    await page.addStyleTag({
      content: 'body { font-family: "Liberation Sans", Arial, sans-serif }',
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    if (width !== 320)
      await expect(page).toHaveScreenshot('bills-' + width + '-' + colorScheme + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      })
  }
})
