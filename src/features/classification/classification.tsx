import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  Archive,
  ArrowLeft,
  Folder,
  Gift,
  HeartPulse,
  House,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Train,
  Utensils,
  Wallet,
  BriefcaseBusiness,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { LabelForm } from './label-form'
import { kinds, normalize, type Kind, type Label, type LabelCommand } from './model'
import type { LabelStore } from './store'

const glyphs = {
  food: Utensils,
  house: House,
  travel: Train,
  shopping: ShoppingBag,
  health: HeartPulse,
  work: BriefcaseBusiness,
  gift: Gift,
  money: Wallet,
}
const chip = 'inline-flex min-h-11 items-center rounded-control px-3 text-sm font-semibold'
const selection = (active: boolean) =>
  cn(chip, active ? 'bg-muted text-primary' : 'text-muted-foreground hover:bg-muted')

function LabelRow({
  label,
  parentName,
  nested,
  editTo,
  addChild,
  changeStatus,
}: {
  label: Label
  parentName: string | undefined
  nested: boolean
  editTo: string
  addChild: (id: string) => void
  changeStatus: (label: Label) => void
}) {
  const Symbol = label.icon ? glyphs[label.icon] : label.kind === 'tag' ? Tag : Folder
  const count = BigInt(label.usage)
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:px-4',
        nested && 'ml-4 border-l sm:ml-8',
      )}
    >
      <div className="grid size-10 shrink-0 place-items-center rounded-control bg-muted text-primary">
        <Symbol size={19} aria-hidden />
      </div>
      <div className="min-w-0 flex-[1_1_7rem]">
        <p className="font-semibold">{label.name}</p>
        <p className="text-sm text-muted-foreground">
          {parentName && parentName + ' · '}
          {count.toLocaleString('en-PH')} {count === 1n ? 'use' : 'uses'}
        </p>
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
        {!label.archived && !label.parentId && label.kind !== 'tag' && (
          <Button
            variant="ghost"
            onClick={() => addChild(label.id)}
            aria-label={'Add subcategory to ' + label.name}
            title="Add subcategory"
          >
            <Plus aria-hidden />
          </Button>
        )}
        {!label.archived && (
          <Link className={selection(false)} to={editTo} aria-label={'Edit ' + label.name}>
            Edit
          </Link>
        )}
        <Button
          variant="ghost"
          className="px-2"
          onClick={() => changeStatus(label)}
          aria-label={(label.archived ? 'Restore ' : 'Archive ') + label.name}
        >
          {label.archived ? 'Restore' : 'Archive'}
        </Button>
      </div>
    </li>
  )
}

function Labels({
  owner,
  store,
  labels,
  tags,
  routeId,
}: {
  owner: string
  store: LabelStore
  labels: Label[]
  tags: boolean
  routeId: string | undefined
}) {
  const [tab, setTab] = useState<'income' | 'expense'>('expense')
  const [word, setWord] = useState('')
  const [archived, setArchived] = useState(false)
  const [draft, setDraft] = useState<{ parentId: string | null } | null>(null)
  const [statusLabel, setStatusLabel] = useState<Label | null>(null)
  const operation = useRef<{ key: string; request: string } | null>(null)
  const quickForm = useRef<HTMLElement>(null)
  const navigate = useNavigate()
  const cache = useQueryClient()
  const base = tags ? '/settings/tags' : '/settings/categories'
  const editing = labels.find((label) => label.id === routeId && (label.kind === 'tag') === tags)
  const kind: Kind = tags ? 'tag' : tab
  const queryKey = [owner, 'labels']
  const mutation = useMutation({
    mutationFn: (request: LabelCommand) => {
      const serialized = JSON.stringify(request)
      if (operation.current?.request !== serialized)
        operation.current = { request: serialized, key: crypto.randomUUID() }
      return store.save(operation.current.key, request)
    },
    onSuccess: async (_, request) => {
      await cache.invalidateQueries({ queryKey })
      setDraft(null)
      setStatusLabel(null)
      operation.current = null
      if (request.action === 'create') {
        setWord('')
        setArchived(false)
      }
      if (routeId) void navigate(base, { replace: true })
    },
  })
  const error = mutation.error?.message
  const busy = mutation.isPending
  function addChild(parentId: string | null) {
    mutation.reset()
    setDraft({ parentId })
    // Focus the newly inserted form for keyboard and assistive technology users.
    requestAnimationFrame(() => quickForm.current?.querySelector('input')?.focus())
  }
  function changeStatus(label: Label) {
    mutation.reset()
    setStatusLabel(label)
  }
  function cancelEdit() {
    mutation.reset()
    setDraft(null)
    if (routeId) void navigate(base)
  }

  const names = new Map(labels.map((label) => [label.id, label.name]))
  const matched = labels.filter(
    (label) =>
      label.kind === kind &&
      label.archived === archived &&
      normalize(label.name + ' ' + (names.get(label.parentId ?? '') ?? '')).includes(
        normalize(word),
      ),
  )
  const childrenByParent = new Map<string, Label[]>()
  const visibleIds = new Set(matched.map((label) => label.id))
  const top: Label[] = []
  for (const label of matched) {
    if (!label.parentId || !visibleIds.has(label.parentId)) top.push(label)
    else
      childrenByParent.set(label.parentId, [...(childrenByParent.get(label.parentId) ?? []), label])
  }
  const visible = top.flatMap((label) => [label, ...(childrenByParent.get(label.id) ?? [])])
  const confirmAction = statusLabel?.archived ? 'restore' : 'archive'
  const statusBlocked =
    statusLabel &&
    (statusLabel.archived
      ? labels.some((label) => label.id === statusLabel.parentId && label.archived)
      : labels.some((label) => label.parentId === statusLabel.id && !label.archived))
  const newRoute = routeId === 'new' && !tags
  return (
    <section className="max-w-3xl">
      <Link className="auth-link gap-2" to="/settings/appearance">
        <ArrowLeft size={18} aria-hidden />
        Settings
      </Link>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{tags ? 'Tags' : 'Categories'}</h1>
        <Button disabled={busy} onClick={() => addChild(null)}>
          <Plus aria-hidden />
          {tags ? 'Add tag' : 'Add category'}
        </Button>
      </header>

      {!tags && (
        <div
          className="mb-4 flex w-fit rounded-control border bg-card p-1"
          aria-label="Category kind"
          role="group"
        >
          {(['expense', 'income'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={selection(tab === item)}
              aria-pressed={tab === item}
              onClick={() => {
                setTab(item)
                setDraft(null)
                mutation.reset()
              }}
            >
              {kinds[item]}
            </button>
          ))}
        </div>
      )}
      {(draft || newRoute) && (
        <section ref={quickForm} className="mb-5 rounded-panel border bg-card p-4 sm:p-5">
          <h2 className="mb-3 text-lg font-semibold">
            {draft?.parentId ? 'New subcategory' : tags ? 'New tag' : 'New category'}
          </h2>
          <LabelForm
            key={kind + (draft?.parentId ?? '')}
            kind={kind}
            labels={labels}
            initialParent={draft?.parentId ?? null}
            detailed={false}
            pending={busy}
            error={error}
            save={mutation.mutate}
            cancel={cancelEdit}
          />
        </section>
      )}

      <div className="my-4 flex flex-wrap items-end justify-between gap-3">
        <label className="min-w-0 flex-[1_1_12rem]">
          <span className="font-medium">Search {tags ? 'tags' : 'categories'}</span>
          <span className="mt-1.5 flex min-h-11 items-center gap-2 rounded-control border bg-card px-3">
            <Search size={18} className="shrink-0 text-muted-foreground" aria-hidden />
            <input
              className="min-w-0 flex-1 bg-transparent py-2"
              type="search"
              value={word}
              onChange={(e) => setWord(e.target.value)}
            />
          </span>
        </label>
        <div
          className="flex rounded-control border bg-card p-1"
          aria-label="Label status"
          role="group"
        >
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              className={selection(archived === value)}
              aria-pressed={archived === value}
              onClick={() => setArchived(value)}
            >
              {value ? 'Archived' : 'Active'}
            </button>
          ))}
        </div>
      </div>

      {visible.length ? (
        <ul
          aria-label={tags ? 'Tags' : 'Categories'}
          className="divide-y rounded-panel border bg-card"
        >
          {visible.map((label) => (
            <LabelRow
              key={label.id}
              label={label}
              parentName={names.get(label.parentId ?? '')}
              nested={!!label.parentId && visibleIds.has(label.parentId)}
              editTo={base + '/' + label.id}
              addChild={addChild}
              changeStatus={changeStatus}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-panel bg-hero p-6">
          <p role="status" className="font-medium">
            {word
              ? 'No matching labels.'
              : archived
                ? 'No archived labels.'
                : tags
                  ? 'No tags yet.'
                  : 'No active categories.'}
          </p>
          {!word && !archived && tags && (
            <p className="mt-1 text-sm text-muted-foreground">
              Use tags to find related transactions across categories.
            </p>
          )}
        </div>
      )}

      <Dialog
        open={!!routeId && !newRoute}
        onOpenChange={(open) => {
          if (!open && !busy) cancelEdit()
        }}
      >
        <DialogContent
          title={editing && !editing.archived ? 'Edit ' + editing.name : 'Label unavailable'}
          description={
            editing && !editing.archived
              ? 'Changes apply to future selections. Existing journal labels keep their names.'
              : 'Return to the list to choose an active label.'
          }
        >
          <div className="mt-4">
            {editing && !editing.archived ? (
              <LabelForm
                key={editing.id}
                editing={editing}
                kind={editing.kind}
                labels={labels}
                initialParent={editing.parentId}
                detailed
                pending={busy}
                error={error}
                save={mutation.mutate}
                cancel={cancelEdit}
              />
            ) : (
              <Button onClick={cancelEdit}>Back to list</Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!statusLabel}
        onOpenChange={(open) => {
          if (!open && !busy) setStatusLabel(null)
        }}
      >
        <DialogContent
          title={
            (confirmAction === 'restore' ? 'Restore ' : 'Archive ') +
            (statusLabel?.name ?? 'label') +
            '?'
          }
          description={
            confirmAction === 'restore'
              ? 'This label will be available for new entries.'
              : 'This label will be hidden from new entries. Existing journal entries keep it.'
          }
        >
          <div className="mt-4 grid gap-4">
            {statusBlocked && (
              <p role="status" className="text-warning">
                {statusLabel.archived
                  ? 'Restore the parent category first.'
                  : 'Archive active subcategories first.'}
              </p>
            )}
            {error && (
              <p role="alert" className="text-expense">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <DialogClose asChild>
                <Button variant="ghost" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                disabled={busy || !!statusBlocked}
                onClick={() => {
                  if (statusLabel)
                    mutation.mutate({
                      action: confirmAction,
                      id: statusLabel.id,
                      version: statusLabel.version,
                    })
                }}
              >
                <Archive aria-hidden />
                {busy ? 'Saving…' : confirmAction === 'restore' ? 'Restore' : 'Archive'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export default function Classification({
  owner,
  store,
  tags = false,
}: {
  owner: string
  store: LabelStore
  tags?: boolean
}) {
  const { pathname } = useLocation()
  const [, , , routeId] = pathname.split('/')
  const labels = useQuery({
    queryKey: [owner, 'labels'],
    queryFn: ({ signal }) => store.list(signal),
    retry: false,
  })
  if (labels.isPending) return <p role="status">Loading labels…</p>
  if (labels.isError)
    return (
      <section>
        <h1 className="text-2xl font-semibold">Couldn’t load labels</h1>
        <Button className="mt-4" onClick={() => void labels.refetch()}>
          Retry
        </Button>
        <Link className="auth-link ml-4" to="/settings/appearance">
          Back to settings
        </Link>
      </section>
    )
  return (
    <Labels
      key={tags ? 'tags' : 'categories'}
      owner={owner}
      store={store}
      labels={labels.data}
      tags={tags}
      routeId={routeId}
    />
  )
}
