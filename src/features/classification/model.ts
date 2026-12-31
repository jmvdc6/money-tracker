import { z } from 'zod'

export const kinds = {
  expense: 'Expenses',
  income: 'Income',
  tag: 'Tags',
} as const
export const icons = {
  food: 'Food',
  house: 'Home',
  travel: 'Travel',
  shopping: 'Shopping',
  health: 'Health',
  work: 'Work',
  gift: 'Gift',
  money: 'Money',
} as const

export const kindSchema = z.enum(Object.keys(kinds) as (keyof typeof kinds)[])
export const iconSchema = z.enum(Object.keys(icons) as (keyof typeof icons)[])
export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[^\p{Cc}]+$/u)
export const positionSchema = z
  .string()
  .regex(/^\d{1,4}$/)
  .transform(Number)

export const labelSchema = z.object({
  id: z.uuid(),
  kind: kindSchema,
  parentId: z.uuid().nullable(),
  name: nameSchema,
  icon: iconSchema.nullable(),
  position: z.number().int().min(0).max(9999),
  version: z.number().int().positive(),
  archived: z.boolean(),
  usage: z.string().regex(/^\d+$/),
})
export const listSchema = z.array(labelSchema)
export type Label = z.infer<typeof labelSchema>
export type Kind = Label['kind']
export type Icon = NonNullable<Label['icon']>
export type Details = Pick<Label, 'name' | 'position' | 'icon'>
export type LabelCommand =
  | ({ action: 'create'; kind: Kind; parentId: string | null } & Details)
  | ({ action: 'edit'; id: string; version: number } & Details)
  | { action: 'archive' | 'restore'; id: string; version: number }

export const normalize = (text: string) => text.trim().toLowerCase()

export function findDuplicate(
  labels: Label[],
  kind: Kind,
  parentId: string | null,
  name: string,
  currentId?: string,
) {
  return labels.find(
    (label) =>
      label.id !== currentId &&
      label.kind === kind &&
      label.parentId === parentId &&
      normalize(label.name) === normalize(name),
  )
}

export function commandError(code: string) {
  if (code === '23505') return 'That name is already used in this group. Check archived labels too.'
  if (code === 'P0002') return 'This label or parent is unavailable.'
  if (code === '40001') return 'This label changed. Reload it before saving.'
  if (code === 'PT409') return 'Archive active children first or restore their parent first.'
  if (['22023', '22P02', '23514'].includes(code)) return 'Check the label details and try again.'
  return 'Could not confirm the change. Check your connection and retry.'
}
