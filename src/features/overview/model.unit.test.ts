import { expect, it } from 'vitest'
import { barPercent, monthInput, moveMonth, peak, weeklyTotals } from './model'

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

it('groups reported dates and keeps exact signed weekly movements', () => {
  expect(weeklyTotals([])).toEqual([])
  expect(
    weeklyTotals([
      { date: '2025-01-07', income: '12', expenses: '24', movement: '-12' },
      { date: '2025-01-08', income: '0', expenses: '-50', movement: '50' },
      {
        date: '2025-01-22',
        income: '9007199254740993',
        expenses: '0',
        movement: '9007199254740993',
      },
      { date: '2025-01-29', income: '2', expenses: '0', movement: '2' },
    ]),
  ).toEqual([
    { week: 1, start: '2025-01-07', end: '2025-01-07', income: '12', expenses: '24' },
    { week: 2, start: '2025-01-08', end: '2025-01-08', income: '0', expenses: '-50' },
    { week: 4, start: '2025-01-22', end: '2025-01-29', income: '9007199254740995', expenses: '0' },
  ])
})
