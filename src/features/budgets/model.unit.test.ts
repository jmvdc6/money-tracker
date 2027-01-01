import { expect, it } from 'vitest'
import { budgetPeriod, limitValues, usage } from './model'

it('uses an exclusive end for calendar months and inclusive custom date inputs', () => {
  expect(budgetPeriod({ kind: 'monthly', month: '2028-02', start: '', last: '' })).toEqual({
    start: '2028-02-01',
    end: '2028-03-01',
  })
  expect(
    budgetPeriod({ kind: 'custom', month: '', start: '2028-02-29', last: '2028-02-29' }),
  ).toEqual({
    start: '2028-02-29',
    end: '2028-03-01',
  })
  expect(
    budgetPeriod({ kind: 'custom', month: '', start: '2028-02-29', last: '2030-01-01' }),
  ).toEqual({
    start: '2028-02-29',
    end: '2030-01-02',
  })
  for (const last of ['2027-02-29', '2027-05-30'])
    expect(budgetPeriod({ kind: 'custom', month: '', start: '2028-02-29', last })).toBeNull()
})

it('validates exact positive centavos and percentage inputs', () => {
  expect(limitValues.parse({ amount: '9,007.01', warning: '80' })).toEqual({
    amount: '900701',
    warning: 80,
  })
  for (const amount of ['0', '-2', '1.001', '90000000000000000000000'])
    expect(limitValues.safeParse({ amount, warning: '80' }).success).toBe(false)
  expect(limitValues.safeParse({ amount: '1', warning: '101' }).success).toBe(false)
})

it('clamps the bar while keeping signed usage and calculating with integers', () => {
  expect(usage({ spent: '12500', limit: '10000' })).toEqual({ percent: 100, label: '125%' })
  expect(usage({ spent: '-125', limit: '1000' })).toEqual({ percent: 0, label: '−12.5%' })
  expect(usage({ spent: '9223372036854775800', limit: '9223372036854775807' })).toEqual({
    percent: 99.9,
    label: '99.9%',
  })
})
