import { expect, it } from 'vitest'
import { decimal, draftFrom, entryCommand, newPart, positive } from './model'

it('converts display balances without floating point rounding', () => {
  expect(positive('9,007,199,254,740,993.07')).toBe('900719925474099307')
  expect(decimal('900719925474099307')).toBe('9007199254740993.07')
  expect(decimal('-1')).toBe('-0.01')
  expect(positive('1.005')).toBeNull()
  expect(positive('-1')).toBeNull()
})
it('posts a divisible split using centavos and rejects a mismatch', () => {
  const draft = {
    ...draftFrom('fixture-wallet'),
    amount: '10.01',
    date: '2025-01-03',
    parts: [newPart('food', '3.32'), newPart('transit', '6.69')],
  }
  expect(entryCommand(draft)).toMatchObject({
    action: 'create',
    amount: '1001',
    parts: [
      { labelId: 'food', amount: '332' },
      { labelId: 'transit', amount: '669' },
    ],
  })
  expect(() => entryCommand({ ...draft, amount: '10' })).toThrow(
    'Split amounts must equal the total.',
  )
})
it('requires a separate destination and an expense category for a fee', () => {
  const draft = {
    ...draftFrom('bank'),
    kind: 'transfer' as const,
    date: '2025-01-03',
    amount: '100',
    destinationId: 'bank',
  }
  expect(() => entryCommand(draft)).toThrow('Choose a different destination wallet.')
  expect(() => entryCommand({ ...draft, destinationId: 'savings', fee: '1' })).toThrow(/fee/)
  expect(
    entryCommand({ ...draft, destinationId: 'savings', fee: '1', feeCategory: 'transport' }),
  ).toMatchObject({ fee: '100', amount: '10000' })
})
