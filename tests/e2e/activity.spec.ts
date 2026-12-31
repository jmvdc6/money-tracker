import { expect, test } from '@playwright/test'
import { z } from 'zod'
import { anonymous, confirmedUser, login } from './local'
import { activityFixture } from './activity-fixture'

test('post a split expense, edit it, inspect revisions, void and restore', async ({ page }) => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank, travel } = await activityFixture(user)
  await login(page, user.account)
  await page.getByRole('link', { name: 'Add transaction', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Add transaction', exact: true })).toBeVisible()
  await page.getByLabel('Wallet', { exact: true }).selectOption(bank)
  await page.getByLabel('Date', { exact: true }).fill('2025-01-02')
  await page.getByLabel('Amount (PHP)', { exact: true }).fill('125.50')
  await page.getByRole('button', { name: 'Add split' }).click()
  await page.getByLabel('Category 1', { exact: true }).selectOption(travel)
  await page.getByLabel('Split amount 1').fill('75.50')
  await page.getByRole('button', { name: 'Create category for line 2' }).click()
  await page.getByRole('dialog').getByLabel('Category name').fill('Fixture meals')
  await page.getByRole('button', { name: 'Create category', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Assign remainder' }).click()
  await expect(page.getByLabel('Split amount 2')).toHaveValue('50.00')
  await page.getByLabel('Note (optional)').fill('Trip expense')
  await page.getByRole('button', { name: 'Save transaction' }).click()
  await expect(page.getByRole('heading', { name: 'Expense', exact: true })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Category lines' })).toContainText('Fixture meals')
  await page.getByRole('link', { name: 'Edit transaction' }).click()
  await page.getByLabel('Date', { exact: true }).fill('2025-01-03')
  await page.getByLabel('Note (optional)').fill('Updated trip expense')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Updated trip expense', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'View history' }).click()
  await expect(page.getByRole('heading', { name: /Reversal ·/ })).toHaveCount(1)
  await page.getByRole('link', { name: 'Transaction', exact: true }).click()
  await page.getByRole('button', { name: 'Void transaction' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Restore transaction' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore transaction' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Edit transaction' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Activity' })
    .click()
  await page.getByRole('searchbox', { name: 'Search activity' }).fill('updated trip')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByText('1 matching transactions')).toBeVisible()
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('transfer fee and linked reimbursement update wallet balances on refocus', async ({
  page,
}) => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank, savings, card, travel } = await activityFixture(user)
  await login(page, user.account)
  await page.goto('/transactions/new')
  await page.getByLabel('Transaction type').selectOption('transfer')
  await page.getByLabel('From wallet').selectOption(bank)
  await page.getByLabel('To wallet').selectOption(savings)
  await page.getByLabel('Date', { exact: true }).fill('2025-01-02')
  await page.getByLabel('Amount (PHP)', { exact: true }).fill('200')
  await page.getByText('Add a fee', { exact: true }).click()
  await page.getByLabel('Fee (PHP)', { exact: true }).fill('5')
  await page.getByLabel('Fee category').selectOption(travel)
  await page.getByRole('button', { name: 'Save transaction' }).click()
  await expect(page.getByRole('heading', { name: 'Transfer', exact: true })).toBeVisible()
  await expect(page.getByText('Fee ₱5.00')).toBeVisible()

  const expense = await user.client.rpc('activity_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'expense',
      walletId: card,
      amount: '5500',
      date: '2025-01-03',
      parts: [{ labelId: travel, amount: '5500' }],
      tags: [],
      note: 'Card transport',
    },
  })
  expect(expense.error).toBeNull()
  const id = z.uuid().parse(expense.data)
  await page.goto('/transactions/' + id + '/refund')
  await page.getByLabel('Transaction type').selectOption('reimbursement')
  await page.getByLabel('Receiving wallet').selectOption(bank)
  await page.getByLabel('Date', { exact: true }).fill('2025-01-04')
  await page.getByLabel('Amount (PHP)', { exact: true }).fill('10')
  await page.getByRole('button', { name: 'Save transaction' }).click()
  await expect(page.getByRole('heading', { name: 'Reimbursement', exact: true })).toBeVisible()
  await page.goto('/accounts/' + bank)
  await expect(page.getByText('₱805.00', { exact: true })).toBeVisible()
  await expect(page.getByText('Reimbursement', { exact: true })).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    window.dispatchEvent(new Event('visibilitychange'))
  })
  const external = await user.client.rpc('activity_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'card_payment',
      walletId: bank,
      destinationId: card,
      amount: '2500',
      date: '2025-01-05',
      note: 'Card payment',
    },
  })
  expect(external.error).toBeNull()
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByText('₱780.00', { exact: true })).toBeVisible()
  await expect(page.getByText('Card payment', { exact: true })).toBeVisible()
})

test('concurrent retries and edits stay atomic and other users cannot read or change transactions', async () => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank, food } = await activityFixture(user)
  const body = {
    action: 'create',
    kind: 'expense',
    walletId: bank,
    date: '2025-01-10',
    amount: '1000',
    parts: [{ labelId: food, amount: '1000' }],
    tags: [],
    note: 'Race fixture',
  }
  const args = { operation: crypto.randomUUID(), request: body }
  const [one, two] = await Promise.all([
    user.client.rpc('activity_command', args),
    user.client.rpc('activity_command', args),
  ])
  expect(one.error).toBeNull()
  expect(two.error).toBeNull()
  expect(two.data).toBe(one.data)
  const id = z.uuid().parse(one.data)
  const edits = await Promise.all(
    ['First edit', 'Second edit'].map((note) =>
      user.client.rpc('activity_command', {
        operation: crypto.randomUUID(),
        request: { ...body, action: 'edit', id, version: 1, note },
      }),
    ),
  )
  expect(edits.filter((edit) => !edit.error)).toHaveLength(1)
  expect(edits.find((edit) => edit.error)?.error?.code).toBe('40001')
  const peer = await confirmedUser()
  expect((await peer.client.rpc('activity_list', { filters: {} })).data).toEqual({
    rows: [],
    count: '0',
    more: false,
  })
  expect((await peer.client.rpc('activity_detail', { activity_id: id })).error?.code).toBe('P0002')
  expect(
    (
      await peer.client.rpc('activity_command', {
        operation: crypto.randomUUID(),
        request: { action: 'void', id, version: 2 },
      })
    ).error?.code,
  ).toBe('P0002')
  expect((await anonymous().rpc('activity_list', { filters: {} })).error).toBeTruthy()
})
