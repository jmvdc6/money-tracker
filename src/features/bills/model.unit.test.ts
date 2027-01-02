import { describe, expect, it } from 'vitest'
import { makeRule, previewDates, type Rule } from './model'

const base: Rule = { anchor: '2024-01-31', finish: null, cadence: 'months', step: 1, weekdays: [] }

describe('recurrence preview', () => {
  it('clamps month-end while retaining the day of the anchor', () => {
    expect(previewDates(base, '2024-02-01')).toEqual(['2024-02-29', '2024-03-31', '2024-04-30'])
    expect(previewDates({ ...base, anchor: '2023-01-31' }, '2023-02-01')).toEqual([
      '2023-02-28',
      '2023-03-31',
      '2023-04-30',
    ])
  })
  it('uses the original leap-day anchor for future years', () => {
    expect(previewDates({ ...base, anchor: '2024-02-29', cadence: 'years' }, '2026-01-01')).toEqual(
      ['2026-02-28', '2027-02-28', '2028-02-29'],
    )
  })
  it('uses selected weekdays within the original interval and includes the end date', () => {
    expect(
      previewDates(
        {
          ...base,
          anchor: '2024-01-03',
          cadence: 'weeks',
          step: 2,
          weekdays: [1, 5],
          finish: '2024-01-15',
        },
        '2024-01-01',
      ),
    ).toEqual(['2024-01-05', '2024-01-15'])
    expect(
      previewDates({ ...base, anchor: '2024-01-02', cadence: 'days', step: 5 }, '2024-01-08'),
    ).toEqual(['2024-01-12', '2024-01-17', '2024-01-22'])
  })
  it('validates the interval and dates and omits expired one-time dates', () => {
    expect(() => makeRule({ ...base, finish: '2024-01-30' })).toThrow()
    expect(() => makeRule({ ...base, anchor: '2027-02-29' })).toThrow()
    expect(() => makeRule({ ...base, step: 0 })).toThrow()
    expect(previewDates({ ...base, cadence: 'once' }, '2024-02-01')).toEqual([])
  })
})
