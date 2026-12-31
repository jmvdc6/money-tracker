import { useId, useState } from 'react'
import { useForm, useStore } from '@tanstack/react-form'
import { Button } from '@/components/ui/button'
import {
  findDuplicate,
  icons,
  iconSchema,
  nameSchema,
  positionSchema,
  type Kind,
  type Label,
  type LabelCommand,
} from './model'

const control =
  'block min-h-11 w-full min-w-0 rounded-control border border-muted-foreground/60 bg-card px-3 py-2 font-normal'
export function LabelForm({
  kind,
  labels,
  editing,
  initialParent,
  detailed,
  pending,
  error,
  save,
  cancel,
}: {
  kind: Kind
  labels: Label[]
  editing?: Label
  initialParent: string | null
  detailed: boolean
  pending: boolean
  error: string | undefined
  save: (request: LabelCommand) => void
  cancel: () => void
}) {
  const id = useId()
  const [problem, setProblem] = useState('')
  const [version] = useState(editing?.version)
  const subject = kind === 'tag' ? 'tag' : 'category'
  const parents = labels.filter(
    (label) => label.kind === kind && !label.parentId && !label.archived,
  )
  const form = useForm({
    defaultValues: {
      name: editing?.name ?? '',
      parentId: initialParent ?? '',
      icon: editing?.icon ?? '',
      position: editing?.position.toString() ?? '0',
    },
    onSubmit: ({ value }) => {
      setProblem('')
      const name = nameSchema.safeParse(value.name)
      const position = positionSchema.safeParse(value.position)
      if (!name.success || !position.success) {
        setProblem('Use a name of 1 to 48 characters and a display order from 0 to 9999.')
        return
      }
      if (editing && (editing.version !== version || editing.archived)) {
        setProblem('This label changed. Reopen it before saving.')
        return
      }
      const parentId = editing ? editing.parentId : value.parentId || null
      if (!editing && parentId && !parents.some((parent) => parent.id === parentId)) {
        setProblem('Choose an active parent category.')
        return
      }
      const existing = findDuplicate(labels, kind, parentId, name.data, editing?.id)
      if (existing) {
        setProblem(
          existing.archived
            ? 'That name belongs to an archived label. Restore it or choose another name.'
            : 'That name is already used in this group.',
        )
        return
      }
      const details = {
        name: name.data,
        icon: value.icon ? iconSchema.parse(value.icon) : null,
        position: position.data,
      }
      if (editing) save({ action: 'edit', id: editing.id, version: editing.version, ...details })
      else save({ action: 'create', kind, parentId, ...details })
    },
  })
  const fields = useStore(form.store, (state) => state.values)
  const similar = fields.name.trim()
    ? findDuplicate(
        labels,
        kind,
        editing?.parentId ?? (fields.parentId || null),
        fields.name,
        editing?.id,
      )
    : undefined
  const nameLabel = editing
    ? 'Name'
    : fields.parentId
      ? 'Subcategory name'
      : kind === 'tag'
        ? 'Tag name'
        : 'Category name'
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!pending) void form.handleSubmit()
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor={id + '-name'} className="font-medium">
          {nameLabel}
        </label>
        <input
          id={id + '-name'}
          className={control}
          value={fields.name}
          maxLength={48}
          required
          aria-describedby={similar ? id + '-match' : undefined}
          onChange={(event) => form.setFieldValue('name', event.target.value)}
        />
        {similar && (
          <p id={id + '-match'} className="text-sm text-warning">
            Already used by {similar.archived ? 'archived ' : ''}
            {similar.name}.
          </p>
        )}
      </div>
      {kind !== 'tag' && !editing && parents.length > 0 && (
        <label className="grid gap-1.5 font-medium">
          Parent category
          <select
            className={control}
            value={fields.parentId}
            onChange={(e) => form.setFieldValue('parentId', e.target.value)}
          >
            <option value="">None</option>
            {parents.map((parent) => (
              <option key={parent.id} value={parent.id}>
                {parent.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {detailed && (
        <div className="grid gap-4 @min-[28rem]:grid-cols-2">
          {kind !== 'tag' && (
            <label className="grid gap-1.5 font-medium">
              Icon
              <select
                className={control}
                value={fields.icon}
                onChange={(e) => form.setFieldValue('icon', e.target.value)}
              >
                <option value="">Default</option>
                {iconSchema.options.map((icon) => (
                  <option key={icon} value={icon}>
                    {icons[icon]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1.5 font-medium">
            Display order
            <input
              className={control}
              inputMode="numeric"
              maxLength={4}
              value={fields.position}
              onChange={(e) => form.setFieldValue('position', e.target.value)}
            />
          </label>
          <p className="text-sm text-muted-foreground @min-[28rem]:col-span-2">
            Lower numbers appear first.
          </p>
        </div>
      )}
      {(problem || error) && (
        <p className="text-expense" role="alert">
          {problem || error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" disabled={pending} onClick={cancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending
            ? 'Saving…'
            : editing
              ? 'Save changes'
              : 'Create ' + (fields.parentId ? 'subcategory' : subject)}
        </Button>
      </div>
    </form>
  )
}
