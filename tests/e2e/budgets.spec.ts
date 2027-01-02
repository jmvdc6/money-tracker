import { expect, test } from '@playwright/test'
import { z } from 'zod'
import { today } from '../../src/features/accounts/model'
import { moveMonth } from '../../src/features/overview/model'
import { activityFixture } from './activity-fixture'
import { anonymous, confirmedUser, login } from './local'

test('budget tracks posted splits, warns, preserves revisions and drills into an exact posting', async ({
  page,
}) => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank, food, travel } = await activityFixture(user)
  await login(page, user.account)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Budgets', exact: true }).click()
  await page.getByRole('link', { name: 'Add budget' }).click()
  await page.getByLabel('Budget name').fill('Food limit')
  await page.getByLabel('Limit (PHP)').fill('90')
  await page.getByRole('checkbox', { name: 'Food & drinks', exact: true }).check()
  await page.getByRole('button', { name: 'Save budget' }).click()
  await expect(page.getByRole('heading', { name: 'Food limit' })).toBeVisible()
  const budgetURL = page.url()

  const posted = await user.client.rpc('activity_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'expense',
      date: today(),
      walletId: bank,
      amount: '10000',
      note: 'Budget split purchase',
      parts: [
        { labelId: food, amount: '7500' },
        { labelId: travel, amount: '2500' },
      ],
    },
  })
  expect(posted.error).toBeNull()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  const progress = page.getByRole('region', { name: 'Budget progress' })
  await expect(progress).toContainText('Warning threshold reached')
  await expect(progress).toContainText('₱15.00 remaining')

  await progress.getByRole('link', { name: /Food limit/ }).click()
  await expect(page.getByText('1 posted line')).toBeVisible()
  const line = page.getByRole('link', { name: /Budget split purchase/ })
  await expect(line).toContainText('₱75.00')
  await expect(line).not.toContainText('Transport')
  await line.click()
  await expect(page).toHaveURL(/\/transactions\/[^/]+\/history#posting-/)
  await expect(page.getByRole('heading', { name: 'Revision history' })).toBeVisible()
  await expect(
    page.locator('[id^="posting-"]').filter({ hasText: 'Budget split purchase' }),
  ).toBeFocused()
  await page.goto(budgetURL)
  await page.getByRole('link', { name: 'Edit limit' }).click()
  await page.getByLabel('Limit (PHP)').fill('60')
  await page.getByRole('button', { name: 'Save budget' }).click()
  await expect(page.getByRole('heading', { name: 'Food limit', exact: true })).toBeVisible({
    timeout: 15000,
  })
  await expect(page.getByText('Over budget', { exact: true })).toBeVisible()
  await expect(page.getByText('₱15.00 over', { exact: true })).toBeVisible()
  await expect(page.getByText('Prior limit', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(page.getByRole('main')).not.toContainText('₱90.00')
  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await page.getByRole('link', { name: 'Add next period' }).click()
  await expect(page.getByLabel('Limit (PHP)')).toHaveValue('60.00')
  await page.getByRole('button', { name: 'Save budget' }).click()
  await expect(page.getByRole('heading', { name: 'Food limit' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Other periods' })).toBeVisible()
  await page.getByRole('link', { name: 'Budgets', exact: true }).click()
  await page.getByRole('combobox', { name: 'Period', exact: true }).selectOption('upcoming')
  await expect(page.getByRole('link', { name: /Food limit/ })).toHaveCount(1)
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

test('concurrent limits cannot overlap and other identities cannot access them', async () => {
  const owner = await confirmedUser()
  const other = await confirmedUser()
  const { food } = await activityFixture(owner)
  const start = today().slice(0, 7) + '-01'
  const request = {
    action: 'create',
    kind: 'monthly',
    name: 'API budget',
    start,
    end: moveMonth(start, 1),
    labels: [food],
    limit: '10000',
    warning: 80,
  }
  const first = crypto.randomUUID()
  const second = crypto.randomUUID()
  const commands = await Promise.all(
    [first, second].map((operation) => owner.client.rpc('budget_command', { operation, request })),
  )
  const id = z.uuid().parse(commands.find((result) => !result.error)?.data)
  expect(commands.filter((result) => result.error?.code === 'PT409')).toHaveLength(1)
  const winner = commands[0]?.error ? second : first
  const retry = await owner.client.rpc('budget_command', { operation: winner, request })
  expect(retry.data).toBe(id)
  const hidden = await other.client.rpc('budget_detail', { budget_id: id, page_no: 0 })
  expect(hidden.error?.code).toBe('P0002')
  const foreign = await other.client.rpc('budget_command', {
    operation: crypto.randomUUID(),
    request,
  })
  expect(foreign.error?.code).toBe('22023')
  const blocked = await anonymous().rpc('budget_list', { period_status: 'all', page_no: 0 })
  expect(blocked.error).toBeTruthy()
})

test('the pre-migration backend still serves Home and Settings', async ({ page }) => {
  await page.route('**/rest/v1/rpc/budget_*', (route) =>
    route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'RPC unavailable' } }),
  )
  const user = await confirmedUser()
  await login(page, user.account)
  await expect(page.getByRole('region', { name: 'Budget progress' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Download personal data' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Budgets', exact: true })).toHaveCount(0)
  await page.goto('/budgets/new')
  await expect(page.getByText('Budgets will be available after the database update.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save budget' })).toHaveCount(0)
})
