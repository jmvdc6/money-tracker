import { expect, it } from 'vitest'
import { findDuplicate, labelSchema, nameSchema, positionSchema, type Label } from './model'

const category: Label = {
  id: '4c6a283a-cfc2-4e30-aae0-8b1efa0f2dc1',
  kind: 'expense',
  name: 'Food',
  parentId: null,
  icon: 'food',
  position: 10,
  version: 1,
  archived: true,
  usage: '0',
}
it('suggests existing names case-insensitively within one kind and parent', () => {
  expect(findDuplicate([category], 'expense', null, ' food ')).toEqual(category)
  expect(findDuplicate([category], 'income', null, 'food')).toBeUndefined()
  expect(findDuplicate([category], 'expense', category.id, 'food')).toBeUndefined()
  expect(findDuplicate([category], 'expense', null, 'food', category.id)).toBeUndefined()
})
it('rejects malformed names, order and usage', () => {
  expect(nameSchema.parse('  Weekend  ')).toBe('Weekend')
  expect(nameSchema.safeParse('new\nlabel').success).toBe(false)
  expect(nameSchema.safeParse(' ').success).toBe(false)
  expect(positionSchema.safeParse('10000').success).toBe(false)
  expect(positionSchema.parse('018')).toBe(18)
  expect(labelSchema.safeParse({ ...category, usage: -1 }).success).toBe(false)
})
