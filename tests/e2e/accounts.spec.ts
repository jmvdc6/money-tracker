import { expect, test, type Page } from '@playwright/test'
import { confirmedUser, login } from './local'

async function create(page: Page, name: string, amount: string, kind = 'cash') {
  await page.goto('/accounts/new')
  await page.getByLabel('Account name').fill(name)
  await page.getByLabel('Account type').selectOption(kind)
  await page.getByLabel('Opening date').fill('2025-01-01')
  await page.getByLabel(/Opening balance \(PHP\)|Amount owed \(PHP\)/).fill(amount)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

test('asset opening, correction, history, edit, archive and restore', async ({ page }) => {
  test.setTimeout(60000)
  await login(page, (await confirmedUser()).account)
  await page.getByRole('link', { name: 'Accounts', exact: true }).click()
  await expect(page.getByText('Where do you keep your money?')).toBeVisible()
  await create(page, 'Travel cash', '1,205.50')
  await expect(page.getByRole('listitem')).toContainText('Balance ₱1,205.50')
  await expect(page.getByRole('button', { name: 'Archive account' })).toBeDisabled()
  await page.getByRole('link', { name: 'Edit account' }).click()
  await page.getByLabel('Account name').fill('Travel fund')
  await page.getByLabel('Group (optional)').fill('Trips')
  await page.getByLabel('Include in available balance').uncheck()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Excluded from available balance')).toBeVisible()
  await page.getByRole('link', { name: 'Correct balance' }).click()
  await page.getByLabel('Correction date').fill('2025-01-02')
  await page.getByLabel('Closing balance').fill('0')
  await page.getByRole('button', { name: 'Save correction' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(2)
  await page.getByLabel('Through').fill('2025-01-01')
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'Archive account' }).click()
  await page.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page).toHaveURL(/accounts\/archived$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Trips' })).toBeVisible()
  await page.getByRole('link', { name: /Travel fund/ }).click()
  await page.getByRole('button', { name: 'Restore account' }).click()
  await page.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Correct balance' })).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(2)
})

test('debt signs, hidden ledger and foreign history denial', async ({ page }) => {
  test.setTimeout(45000)
  const user = await confirmedUser()
  await login(page, user.account)
  await create(page, 'Travel card', '350.87', 'credit_card')
  await expect(page.getByText('Amount owed')).toBeVisible()
  await expect(page.getByRole('listitem')).toContainText('Balance −₱350.87')
  const id = page.url().split('/').pop()
  if (!id) throw Error('Missing account')
  const peer = await confirmedUser()
  expect((await peer.client.rpc('wallet_list')).data).toEqual([])
  expect((await peer.client.rpc('wallet_history', { wallet_id: id })).error?.code).toBe('P0002')
  expect(
    (
      await peer.client.rpc('wallet_command', {
        operation: crypto.randomUUID(),
        request: { action: 'archive', id, version: 1 },
      })
    ).error?.code,
  ).toBe('P0002')
  await create(page, 'Long investment', '0', 'investment')
  await expect(page.getByText('Excluded from available balance')).toBeVisible()
})

test('same operation is safe to retry concurrently, custom type and responsive layout', async ({
  page,
}) => {
  test.setTimeout(45000)
  const user = await confirmedUser()
  const command = {
    operation: crypto.randomUUID(),
    request: {
      action: 'create',
      kind: 'custom',
      class: 'asset',
      customType: 'Petty cash',
      name: 'Office cash',
      available: true,
      amount: '5025',
      date: '2025-01-01',
    },
  }
  const [first, second] = await Promise.all([
    user.client.rpc('wallet_command', command),
    user.client.rpc('wallet_command', command),
  ])
  expect(first.error).toBeNull()
  expect(second.data).toBe(first.data)
  await login(page, user.account)
  await page.goto('/accounts')
  await expect(page.getByText('₱50.25')).toHaveCount(1)
  await expect(page.getByText(/Petty cash/)).toBeVisible()
  for (const route of ['/accounts', '/accounts/' + first.data, '/accounts/new']) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (const width of [320, 390, 820, 1440]) {
      await page.setViewportSize({ width, height: 820 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
  }
})
