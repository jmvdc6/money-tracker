import { expect } from '@playwright/test'
import { z } from 'zod'
import type { confirmedUser } from './local'

export async function activityFixture(user: Awaited<ReturnType<typeof confirmedUser>>) {
  async function wallet(name: string, kind: string, amount: string) {
    const result = await user.client.rpc('wallet_command', {
      operation: crypto.randomUUID(),
      request: {
        action: 'create',
        kind,
        name,
        amount,
        available: kind === 'bank',
        date: '2025-01-01',
      },
    })
    expect(result.error).toBeNull()
    return z.uuid().parse(result.data)
  }
  const bank = await wallet('Daily bank', 'bank', '100000')
  const savings = await wallet('Trip savings', 'savings', '0')
  const card = await wallet('Travel card', 'credit_card', '-5000')
  const result = await user.client.rpc('label_list')
  expect(result.error).toBeNull()
  const labels = z.array(z.object({ id: z.uuid(), name: z.string() })).parse(result.data)
  const food = labels.find((label) => label.name === 'Food & drinks')
  const travel = labels.find((label) => label.name === 'Transport')
  if (!food || !travel) throw Error('Missing default categories')
  return { bank, savings, card, food: food.id, travel: travel.id }
}
