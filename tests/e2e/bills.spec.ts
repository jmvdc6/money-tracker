import { expect, test } from '@playwright/test'
import { z } from 'zod'
import { today } from '../../src/features/accounts/model'
import { activityFixture } from './activity-fixture'
import { anonymous, confirmedUser, login } from './local'

const response = z.object({
  rows: z.array(z.object({ id: z.uuid(), version: z.number(), status: z.string() })),
})

test('create a subscription, reschedule and match a payment through the upcoming reminder', async ({
  page,
}) => {
  test.setTimeout(65_000)
  const user = await confirmedUser()
  const { bank, food } = await activityFixture(user)
  await login(page, user.account)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Bills and schedules' }).click()
  await page.getByRole('link', { name: 'Add schedule' }).click()
  await page
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Internet and mobile subscription')
  await page.getByRole('combobox', { name: 'Schedule type' }).selectOption('subscription')
  await page.getByRole('textbox', { name: 'Amount (PHP)' }).fill('45.50')
  await page.getByRole('combobox', { name: 'Wallet', exact: true }).selectOption(bank)
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption(food)
  await page.getByRole('button', { name: 'Save schedule' }).click()
  await expect(
    page.getByRole('heading', { name: 'Internet and mobile subscription' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  const reminder = page.getByRole('region', { name: 'Upcoming bills' })
  await expect(reminder).toContainText('₱45.50')
  await reminder.getByRole('link', { name: /Internet and mobile subscription/ }).click()
  const url = page.url()
  await expect(page.getByText('Due today', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Action', exact: true }).selectOption('reschedule')
  const tomorrow = new Date(Date.parse(today() + 'T00:00:00Z') + 86400000)
    .toISOString()
    .slice(0, 10)
  await page.getByLabel('New due date').fill(tomorrow)
  await page.getByRole('button', { name: 'Save due date' }).click()
  await expect(page.getByText('Originally due', { exact: false })).toBeVisible()
  await expect(page).toHaveURL(url)
  const manual = await user.client.rpc('activity_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'expense',
      walletId: bank,
      date: today(),
      amount: '4550',
      note: 'Existing internet payment',
      parts: [{ labelId: food, amount: '4550' }],
    },
  })
  expect(manual.error).toBeNull()
  await page.reload()
  await page.getByRole('combobox', { name: 'Action', exact: true }).selectOption('match')
  await page
    .getByRole('combobox', { name: 'Matching transaction' })
    .selectOption(z.uuid().parse(manual.data))
  await page.getByRole('button', { name: 'Match transaction' }).click()
  await expect(page.getByText('Paid', { exact: true })).toBeVisible()
  const payment = page.getByRole('link', { name: /View payment/ })
  await expect(payment).toHaveAttribute('href', '/transactions/' + z.uuid().parse(manual.data))
  const report = await user.client.rpc('overview', { month_start: today().slice(0, 7) + '-01' })
  expect(report.data).toMatchObject({ expenses: '4550', income: '0' })
  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await expect(page.getByRole('main')).not.toContainText('₱45.50')
  await page.goto('/bills')
  await page.getByRole('combobox', { name: 'Show', exact: true }).selectOption('subscriptions')
  await expect(page.getByRole('link', { name: /Internet and mobile subscription/ })).toBeVisible()
  for (const [width, colorScheme] of [
    [320, 'light'],
    [390, 'dark'],
    [820, 'light'],
    [1440, 'dark'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ colorScheme })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
})

test('two tabs and retries can only record one payment per occurrence', async () => {
  const owner = await confirmedUser()
  const other = await confirmedUser()
  const { bank, food } = await activityFixture(owner)
  const request = {
    action: 'create',
    name: 'Concurrent bill',
    kind: 'expense',
    category: 'bill',
    walletId: bank,
    labelId: food,
    amount: '2500',
    anchor: today(),
    cadence: 'once',
    step: 1,
    weekdays: [],
    auto: false,
  }
  const created = await owner.client.rpc('bill_command', {
    operation: crypto.randomUUID(),
    request,
  })
  expect(created.error).toBeNull()
  const id = z.uuid().parse(created.data)
  const detail = await owner.client.rpc('bill_detail', { schedule_id: id })
  const row = response.parse(detail.data).rows[0]
  if (!row) throw Error('Missing bill occurrence')
  const payment = { action: 'pay', id, occurrenceId: row.id, version: row.version, date: today() }
  const operations = [crypto.randomUUID(), crypto.randomUUID()]
  const results = await Promise.all(
    operations.map((operation) =>
      owner.client.rpc('bill_command', { operation, request: payment }),
    ),
  )
  expect(results.filter((result) => !result.error)).toHaveLength(1)
  expect(
    results.filter((result) => result.error?.code === '40001' || result.error?.code === 'PT409'),
  ).toHaveLength(1)
  const winner = operations[results.findIndex((result) => !result.error)]
  expect(
    (await owner.client.rpc('bill_command', { operation: winner, request: payment })).data,
  ).toBe(id)
  const report = await owner.client.rpc('overview', { month_start: today().slice(0, 7) + '-01' })
  expect(report.data).toMatchObject({ expenses: '2500' })
  const automatic = await owner.client.rpc('bill_command', {
    operation: crypto.randomUUID(),
    request: { ...request, name: 'Automatic bill', amount: '2600', auto: true },
  })
  expect(automatic.error).toBeNull()
  const syncs = await Promise.all([owner.client.rpc('bill_sync'), owner.client.rpc('bill_sync')])
  const posted = syncs.map((result) => {
    expect(result.error).toBeNull()
    return z.object({ posted: z.number() }).parse(result.data).posted
  })
  expect(posted.sort((a, b) => a - b)).toEqual([0, 1])
  const finalReport = await owner.client.rpc('overview', {
    month_start: today().slice(0, 7) + '-01',
  })
  expect(finalReport.data).toMatchObject({ expenses: '5100' })
  expect((await other.client.rpc('bill_detail', { schedule_id: id })).error?.code).toBe('P0002')
  expect(
    (await anonymous().rpc('bill_list', { view_name: 'reminders', page_no: 0 })).error,
  ).toBeTruthy()
})

test('older hosted schema keeps Bills dormant and Savings accessible', async ({ page }) => {
  await page.route('**/rest/v1/rpc/bill_*', (route) =>
    route.fulfill({
      status: 404,
      json: { code: 'PGRST202', message: 'RPC unavailable' },
    }),
  )
  const user = await confirmedUser()
  await login(page, user.account)
  await expect(page.getByRole('region', { name: 'Upcoming bills' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Savings', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Bills and schedules' })).toHaveCount(0)
  await page.goto('/recurring/new')
  await expect(page.getByText('Bills will be available after the database update.')).toBeVisible()
})
