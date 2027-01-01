import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { dayLabel } from '@/features/accounts/model'
import { Amount } from '@/components/ui/amount'
import { isMovement, kindNames, type Command, type Detail, type Revision } from './model'

function LineSummary({ entry }: { entry: Revision }) {
  return (
    <>
      {entry.categories.length > 0 && (
        <ul className="divide-y" aria-label="Category lines">
          {entry.categories.map((item) => (
            <li className="flex flex-wrap justify-between gap-2 py-2" key={item.line}>
              <span>
                {item.name}
                {item.group !== item.name ? ' · ' + item.group : ''}
              </span>
              <strong>
                <Amount value={item.amount} />
              </strong>
            </li>
          ))}
        </ul>
      )}
      {entry.tags.length > 0 && (
        <ul aria-label="Tags" className="mt-3 flex flex-wrap gap-2">
          {entry.tags.map((tag) => (
            <li className="rounded-control bg-muted px-2.5 py-1 text-sm" key={tag.id}>
              {tag.name}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function ActivityDetail({
  detail,
  save,
  pending,
  error,
  historyOnly,
}: {
  detail: Detail
  save: (command: Command) => void
  pending: boolean
  error: string | undefined
  historyOnly: boolean
}) {
  const [open, setOpen] = useState(false)
  const { hash } = useLocation()
  useEffect(() => {
    if (!historyOnly || !hash.startsWith('#posting-')) return
    const posting = document.getElementById(hash.slice(1))
    if (!posting) return
    const frame = requestAnimationFrame(() => {
      posting.focus({ preventScroll: true })
      posting.scrollIntoView?.({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [detail.id, hash, historyOnly])
  const path = '/transactions/' + detail.id
  const data = detail.current.payload
  const blocked = detail.refunds.some((link) => !link.voided)
  const credit = detail.refundable.some((line) => BigInt(line.remaining) > 0n)
  const verb = detail.voided ? 'Restore' : 'Void'
  return (
    <section className="max-w-3xl">
      <Link className="auth-link gap-2" to={historyOnly ? path : '/transactions'}>
        <ArrowLeft size={18} aria-hidden />
        {historyOnly ? 'Transaction' : 'Activity'}
      </Link>
      <h1 className="page-title mb-5">
        {historyOnly ? 'Revision history' : kindNames[detail.kind]}
      </h1>
      {!historyOnly && (
        <>
          <div className="balance-surface glass p-[var(--panel-padding)]">
            <p className="text-sm font-medium">
              {detail.voided ? 'Voided · ' : ''}
              {dayLabel(detail.current.date)}
            </p>
            <p className="balance-number mt-2">
              <Amount value={data.amount} />
            </p>
            <p className="mt-2">
              {data.walletName}
              {data.destinationName ? ' → ' + data.destinationName : ''}
            </p>
            {isMovement(detail.kind) && data.fee !== '0' && (
              <p className="mt-1 text-sm">
                Fee <Amount value={data.fee} />
              </p>
            )}
            {data.note && <p className="mt-4 whitespace-pre-wrap">{data.note}</p>}
          </div>
          <div className="activity-actions my-5">
            {!detail.voided && !blocked && (
              <Button asChild>
                <Link to={path + '/edit'}>Edit transaction</Link>
              </Button>
            )}
            {!detail.voided && credit && (
              <Button asChild variant="outline">
                <Link to={path + '/refund'}>Refund or reimburse</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to={path + '/history'}>View history</Link>
            </Button>
            {!blocked && (
              <Dialog
                open={open}
                onOpenChange={(next) => {
                  if (!pending) setOpen(next)
                }}
              >
                <DialogTrigger asChild>
                  <Button variant="outline">{verb} transaction</Button>
                </DialogTrigger>
                <DialogContent
                  title={verb + ' this transaction?'}
                  description={
                    detail.voided
                      ? 'This posts the previous entry again and keeps its history.'
                      : 'This reverses the wallet movements on the original date. The original entry stays in history.'
                  }
                >
                  <div className="mt-4 grid gap-3">
                    <p className="text-sm">
                      {data.walletName}
                      {data.destinationName ? ' and ' + data.destinationName : ''} ·{' '}
                      <Amount value={data.amount} />
                      {data.fee !== '0' && (
                        <>
                          {' '}
                          plus <Amount value={data.fee} /> fee
                        </>
                      )}
                    </p>
                    {error && (
                      <p role="alert" className="text-expense">
                        {error}
                      </p>
                    )}
                    <div className="flex flex-wrap justify-end gap-3">
                      <DialogClose asChild>
                        <Button variant="ghost" disabled={pending}>
                          Cancel
                        </Button>
                      </DialogClose>
                      <Button
                        variant={detail.voided ? 'default' : 'danger'}
                        disabled={pending}
                        onClick={() =>
                          save({
                            action: detail.voided ? 'undo' : 'void',
                            id: detail.id,
                            version: detail.version,
                          })
                        }
                      >
                        {pending ? 'Saving…' : verb}
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </div>
          {blocked && (
            <p className="mb-4 text-sm text-muted-foreground">
              Resolve active refunds or reimbursements before editing or voiding this transaction.
            </p>
          )}
          <div className="grid gap-4 @min-[38rem]:grid-cols-2">
            {(detail.current.categories.length > 0 || detail.current.tags.length > 0) && (
              <section className="panel">
                <h2 className="mb-2 text-lg font-semibold">Classification</h2>
                <LineSummary entry={detail.current} />
              </section>
            )}
            {(detail.refunds.length > 0 || detail.originId) && (
              <section className="panel">
                <h2 className="mb-2 text-lg font-semibold">Linked activity</h2>
                {detail.originId && (
                  <Link className="auth-link" to={'/transactions/' + detail.originId}>
                    Original expense
                  </Link>
                )}
                {detail.refunds.map((link) => (
                  <Link
                    key={link.id}
                    className="auth-link flex flex-wrap justify-between gap-2"
                    to={'/transactions/' + link.id}
                  >
                    <span>
                      {kindNames[link.kind]} · {dayLabel(link.date)}
                      {link.voided ? ' · Voided' : ''}
                    </span>
                    <strong>
                      <Amount value={link.amount} />
                    </strong>
                  </Link>
                ))}
              </section>
            )}
          </div>
        </>
      )}
      {historyOnly && (
        <ol className="grid gap-4">
          {detail.history.map((entry) => (
            <li className="panel" id={'posting-' + entry.entryId} tabIndex={-1} key={entry.entryId}>
              <div className="flex flex-wrap justify-between gap-2 font-semibold">
                <h2>
                  {entry.reversal
                    ? 'Reversal'
                    : entry.entryId === detail.current.entryId && !detail.voided
                      ? 'Current posting'
                      : 'Posting'}{' '}
                  · {dayLabel(entry.date)}
                </h2>
                <span>
                  <Amount value={entry.payload.amount} />
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {entry.payload.walletName}
                {entry.payload.destinationName ? ' → ' + entry.payload.destinationName : ''}
              </p>
              {entry.payload.note && (
                <p className="mt-2 whitespace-pre-wrap">{entry.payload.note}</p>
              )}
              <LineSummary entry={entry} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
