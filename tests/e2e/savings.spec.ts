import { expect, test } from '@playwright/test'
import { z } from 'zod'
import { today } from '../../src/features/accounts/model'
import { activityFixture } from './activity-fixture'
import { anonymous, confirmedUser, login } from './local'

const savingsRequest = { action: 'create', name: 'Emergency fund', target: '100000' }

test('earmarks, moves and releases funds with ledger-backed progress', async ({ page }) => {
  test.setTimeout(65000)
  const user = await confirmedUser()
  const { bank, savings, food } = await activityFixture(user)
  await login(page, user.account)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Savings', exact: true }).click()
  await page.getByRole('link', { name: 'Add goal' }).click()
  await page.getByLabel('Goal name').fill('Emergency fund')
  await page.getByLabel('Target (PHP)').fill('1000')
  await page
    .getByRole('combobox', { name: 'Preferred wallet (optional)', exact: true })
    .selectOption(savings)
  await page.getByRole('button', { name: 'Save goal' }).click()
  await expect(page.getByRole('heading', { name: 'Emergency fund' })).toBeVisible()
  const goalURL = page.url()

  const before = await user.client.rpc('wallet_list')
  await page.getByRole('link', { name: 'Contribute' }).click()
  await expect(page.getByRole('combobox', { name: 'Wallet', exact: true })).toHaveValue(savings)
  await page.getByRole('combobox', { name: 'Wallet', exact: true }).selectOption(bank)
  await page.getByLabel('Amount (PHP)').fill('200')
  await page.getByRole('button', { name: 'Earmark funds' }).click()
  await expect(page.getByText('₱200.00 reserved')).toBeVisible()
  expect((await user.client.rpc('wallet_list')).data).toEqual(before.data)

  await page.getByRole('link', { name: 'Contribute' }).click()
  await page
    .getByRole('combobox', { name: 'Contribution method', exact: true })
    .selectOption('move')
  await page.getByRole('combobox', { name: 'From wallet', exact: true }).selectOption(bank)
  await page.getByLabel('Amount (PHP)').fill('300')
  await expect(page.getByText('Daily bank after transfer')).toBeVisible()
  await expect(page.getByText('₱700.00', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Move and earmark' }).click()
  await expect(page.getByText('₱500.00 reserved')).toBeVisible()
  await expect(page.getByRole('link', { name: 'View transfer' })).toBeVisible()

  const month = today().slice(0, 7) + '-01'
  const report = await user.client.rpc('overview', { month_start: month })
  expect(report.data).toMatchObject({
    assets: '100000',
    netWorth: '95000',
    income: '0',
    expenses: '0',
    cash: { movement: '0' },
  })
  const spent = await user.client.rpc('activity_command', {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'expense',
      date: today(),
      amount: '5000',
      walletId: savings,
      parts: [{ labelId: food, amount: '5000' }],
    },
  })
  expect(spent.error).toBeNull()

  await page.getByRole('link', { name: 'Home', exact: true }).click()
  const progress = page.getByRole('region', { name: 'Savings progress' })
  await expect(progress).toContainText('Trip savings has a wallet shortfall of ₱50.00.')
  await progress.getByRole('link', { name: 'Emergency fund' }).click()
  const moved = page.getByRole('listitem').filter({ hasText: 'Moved and earmarked' })
  await moved.getByRole('link', { name: 'Release funds' }).click()
  await page.getByLabel('Amount (PHP)').fill('50')
  await page.getByRole('button', { name: 'Release funds' }).click()
  await expect(page).toHaveURL(goalURL)
  await expect(page.getByText('₱450.00 reserved')).toBeVisible()
  await expect(page.getByText('wallet shortfall')).toHaveCount(0)
  await expect(page.getByText('₱250.00 still reserved')).toBeVisible()
  const after = await user.client.rpc('overview', { month_start: month })
  expect(after.data).toMatchObject({
    assets: '95000',
    netWorth: '90000',
    income: '0',
    expenses: '5000',
    cash: { movement: '-5000' },
  })

  await page.getByRole('link', { name: 'Edit goal' }).click()
  await page.getByLabel('Target (PHP)').fill('1200')
  await page.getByRole('button', { name: 'Save goal' }).click()
  await expect(page.getByText('₱1,200.00 target')).toBeVisible()
  await page.getByRole('button', { name: 'Mask amounts' }).click()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(page.getByRole('main')).not.toContainText('₱')
  await page.getByRole('link', { name: 'Edit goal' }).click()
  await expect(page.getByText('Show amounts to manage this goal.')).toBeVisible()
})

test('concurrent contributions cannot reserve the same cash or reach another owner', async () => {
  const owner = await confirmedUser()
  const other = await confirmedUser()
  const { bank } = await activityFixture(owner)
  const ids = await Promise.all(
    ['First goal', 'Second goal'].map(async (name) => {
      const result = await owner.client.rpc('savings_command', {
        operation: crypto.randomUUID(),
        request: { ...savingsRequest, name },
      })
      expect(result.error).toBeNull()
      return z.uuid().parse(result.data)
    }),
  )
  const requests = ids.map((id) => ({
    operation: crypto.randomUUID(),
    request: { action: 'reserve', id, walletId: bank, amount: '60000' },
  }))
  const results = await Promise.all(
    requests.map((request) => owner.client.rpc('savings_command', request)),
  )
  expect(results.filter(({ error }) => error?.code === 'PT409')).toHaveLength(1)
  const winner = results.findIndex(({ error }) => !error)
  expect(winner).toBeGreaterThanOrEqual(0)
  const retry = requests[winner]
  if (!retry) throw Error('Missing winning contribution')
  expect((await owner.client.rpc('savings_command', retry)).data).toBe(retry.request.id)
  const detail = await owner.client.rpc('savings_detail', { goal_id: retry.request.id, page_no: 0 })
  expect(detail.data).toMatchObject({ goal: { reserved: '60000' }, rows: [{ amount: '60000' }] })
  const foreign = await other.client.rpc('savings_detail', {
    goal_id: retry.request.id,
    page_no: 0,
  })
  expect(foreign.error?.code).toBe('P0002')
  const foreignWallet = await other.client.rpc('savings_command', {
    operation: crypto.randomUUID(),
    request: { ...savingsRequest, walletId: bank },
  })
  expect(foreignWallet.error?.code).toBe('P0002')
  const blocked = await anonymous().rpc('savings_wallets')
  expect(blocked.error).toBeTruthy()
})

test('the hosted pre-Savings schema keeps the current workspace accessible', async ({ page }) => {
  await page.route('**/rest/v1/rpc/savings_*', (route) =>
    route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'RPC unavailable' } }),
  )
  const user = await confirmedUser()
  await login(page, user.account)
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Savings progress' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Budgets', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Savings', exact: true })).toHaveCount(0)
  await page.goto('/goals/new')
  await expect(page.getByText('Savings will be available after the database update.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save goal' })).toHaveCount(0)
})
