import { expect, it } from 'vitest'
import { describeFailure, emailSchema, passwordSchema } from './validation'

it('normalizes surrounding email whitespace only', () => {
  expect(emailSchema.parse('  reader@example.test ')).toBe('reader@example.test')
  expect(emailSchema.safeParse('missing-domain').success).toBe(false)
})
it('preserves password whitespace within the configured length range', () => {
  expect(passwordSchema.safeParse('x'.repeat(11)).success).toBe(false)
  expect(passwordSchema.safeParse('x'.repeat(129)).success).toBe(false)
  const value = ' ' + 'x'.repeat(11)
  expect(passwordSchema.parse(value)).toBe(value)
})
it('does not reveal if an account exists in sign-in errors', () => {
  expect(describeFailure(400, 'sign-in')).toBe(describeFailure(401, 'sign-in'))
  expect(describeFailure(429, 'sign-in')).toContain('wait')
})
