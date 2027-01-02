import { expect, it } from 'vitest'
import { freeFunds, goalFields, progress, type Goal } from './model'

const goal: Goal = {
  id: '00000000-0000-4000-8000-000000000008',
  name: 'Emergency fund',
  target: '100001',
  due: '2027-04-10',
  walletId: null,
  version: 1,
  archived: false,
  reserved: '50000',
  shortfalls: [],
}

it('keeps goal inputs in exact integer centavos and validates the optional date', () => {
  expect(goalFields(' Emergency fund ', '9,999.99', '', '')).toEqual({
    name: 'Emergency fund',
    target: '999999',
    walletId: null,
    due: null,
  })
  expect(() => goalFields('Emergency fund', '0.001', '', '')).toThrow('positive target')
  expect(() => goalFields('Emergency fund', '1', '2027-02-29', '')).toThrow('target date')
  expect(() => goalFields('Bad\nName', '1', '', '')).toThrow('Enter a name')
})

it('rounds the monthly plan up to the nearest centavo and hides estimates with shortfalls', () => {
  expect(progress(goal, '2027-01-10')).toEqual({
    remaining: '50001',
    percent: 49.9,
    monthly: '16667',
    overdue: false,
  })
  expect(progress({ ...goal, target: '100002' }, '2027-01-10').monthly).toBe('16668')
  expect(progress(goal, '2027-04-11')).toMatchObject({ overdue: true, monthly: null })
  expect(progress({ ...goal, reserved: '100002' }, '2027-01-10')).toMatchObject({
    percent: 100,
    remaining: '0',
    monthly: null,
  })
  expect(
    progress({ ...goal, shortfalls: [{ id: goal.id, amount: '50', name: 'Bank' }] }, '2027-01-10')
      .monthly,
  ).toBeNull()
})

it('calculates available funds without floating point or negative spendable amounts', () => {
  const position = { id: goal.id, name: 'Bank', archived: false, reserved: '9007199254740993' }
  expect(freeFunds({ ...position, balance: '9007199254740994' })).toBe(1n)
  expect(freeFunds({ ...position, balance: '-1' })).toBe(0n)
})
