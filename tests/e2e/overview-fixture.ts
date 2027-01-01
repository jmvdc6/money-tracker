import { expect, type Page } from '@playwright/test'
import { z } from 'zod'
import type { confirmedUser } from './local'

export async function openMonthPicker(page: Page) {
  const trigger = page.getByRole('button', { name: /^Choose reporting month/ })
  await expect(trigger).toBeVisible({ timeout: 15000 })
  await trigger.click()
  await expect(page.getByRole('dialog', { name: 'Reporting month' })).toBeVisible()
}

export async function chooseJanuary(page: Page) {
  await openMonthPicker(page)
  await expect(page.getByLabel('Month', { exact: true })).toBeVisible()
  await page.getByLabel('Month', { exact: true }).fill('2025-01')
  await page.getByRole('button', { name: 'Apply month' }).click()
  // Selecting a period loads a new ledger report before the heading appears.
  await expect(page.getByRole('heading', { name: 'January 2025', exact: true })).toBeVisible({
    timeout: 15000,
  })
}

export async function overviewFixture(user: Awaited<ReturnType<typeof confirmedUser>>) {
  async function wallet(name: string, amount: string) {
    const result = await user.client.rpc('wallet_command', {
      operation: crypto.randomUUID(),
      request: {
        action: 'create',
        kind: 'bank',
        name,
        amount,
        available: true,
        date: '2024-12-31',
      },
    })
    expect(result.error).toBeNull()
    return z.uuid().parse(result.data)
  }
  const bank = await wallet('Daily bank', '100000')
  const savings = await wallet('Holiday fund', '0')
  const result = await user.client.rpc('label_list')
  expect(result.error).toBeNull()
  const labels = z.array(z.object({ id: z.uuid(), name: z.string() })).parse(result.data)
  function label(name: string) {
    const found = labels.find((row) => row.name === name)
    if (!found) throw Error('Missing fixture category')
    return found.id
  }
  const post = async (request: Record<string, unknown>) => {
    const saved = await user.client.rpc('activity_command', {
      operation: crypto.randomUUID(),
      request: { action: 'create', date: '2025-01-10', walletId: bank, ...request },
    })
    expect(saved.error).toBeNull()
    return z.uuid().parse(saved.data)
  }
  await post({
    kind: 'income',
    amount: '50000',
    note: 'January pay',
    parts: [{ labelId: label('Salary'), amount: '50000' }],
  })
  const expense = await post({
    kind: 'expense',
    amount: '12000',
    date: '2025-01-11',
    note: 'Groceries and train',
    parts: [
      { labelId: label('Food & drinks'), amount: '9000' },
      { labelId: label('Transport'), amount: '3000' },
    ],
  })
  await post({
    kind: 'transfer',
    amount: '20000',
    date: '2025-01-12',
    note: 'Holiday reserve',
    destinationId: savings,
  })
  return { bank, savings, expense }
}
