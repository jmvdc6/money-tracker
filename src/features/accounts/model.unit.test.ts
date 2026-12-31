import { expect, it } from 'vitest'
import { kindSchema, liquid, parseAmount, pesos } from './model'

it('handles exact centavos and the reversible bigint range', () => {
  expect(parseAmount('9,007,199,254,740,993.07')).toBe('900719925474099307')
  expect(pesos('-900719925474099307')).toBe('−₱9,007,199,254,740,993.07')
  expect(parseAmount('-0.5')).toBe('-50')
  expect(parseAmount('0')).toBe('0')
  expect(parseAmount('92233720368547758.07')).toBe('9223372036854775807')
})
it('rejects lossy amounts, malformed decimals and overflow', () => {
  for (const raw of [
    '',
    '₱2',
    '2e3',
    '+10',
    '1,20',
    '1.005',
    '1.',
    '-92233720368547758.08',
    '92233720368547758.08',
  ])
    expect(parseAmount(raw)).toBeNull()
})
it('excludes credit limits, investments and time deposits', () => {
  expect(kindSchema.options.filter(liquid)).toEqual([
    'cash',
    'bank',
    'e_wallet',
    'savings',
    'custom',
  ])
})
