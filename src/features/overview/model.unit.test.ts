import { expect, it } from 'vitest'
import { barPercent, monthInput, moveMonth, peak } from './model'

it('only permits a valid current or previous calendar month', () => {
  expect(monthInput('2025-01', '2025-12-01')).toBe('2025-01-01')
  expect(monthInput('2026-01', '2025-12-01')).toBeNull()
  expect(monthInput('2025-13', '2025-12-01')).toBeNull()
  expect(moveMonth('2025-01-01', -1)).toBe('2024-12-01')
  expect(moveMonth('2024-12-01', 1)).toBe('2025-01-01')
})

it('converts only bounded bigint ratios into chart coordinates', () => {
  const max = peak(['-18014398509481986', '9007199254740993', '0'])
  expect(max).toBe(18014398509481986n)
  expect(barPercent('9007199254740993', max)).toBe(50)
  expect(barPercent('-18014398509481986', max)).toBe(100)
  expect(barPercent('0', 0n)).toBe(0)
})
