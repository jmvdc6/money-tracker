import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import type { OverviewStore } from './store'

export default function PersonalExport({ store }: { store: OverviewStore }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState(false)
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])
  async function download() {
    const controller = new AbortController()
    current.current = controller
    setPending(true)
    setError('')
    setCompleted(false)
    try {
      const data = await store.download(controller.signal)
      if (controller.signal.aborted) return
      const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'money-tracker-' + data.generatedAt.slice(0, 10) + '.json'
      document.body.append(anchor)
      try {
        anchor.click()
      } finally {
        anchor.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setOpen(false)
      setCompleted(true)
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Download failed.')
    } finally {
      if (!controller.signal.aborted) setPending(false)
    }
  }
  return (
    <section className="max-w-xl">
      <Link to="/settings/appearance" className="auth-link gap-2">
        <ArrowLeft size={18} aria-hidden />
        Settings
      </Link>
      <h1 className="mb-4 text-3xl font-semibold tracking-tight">Your data</h1>
      <div className="rounded-panel border bg-card p-5 sm:p-7">
        <h2 className="text-xl font-semibold">Personal data download</h2>
        <p className="mt-2 text-muted-foreground">
          Download your profile, wallets, labels and journal history as a JSON file. Amounts are
          stored in centavos.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Keep the file in a private place. It contains your notes and amounts.
        </p>
        <Dialog
          open={open}
          onOpenChange={(next) => {
            if (!pending) {
              setOpen(next)
              setError('')
            }
          }}
        >
          <DialogTrigger asChild>
            <Button className="mt-5">
              <Download aria-hidden />
              Download JSON
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Download personal data?"
            description="Your file includes unmasked amounts even while display masking is on."
          >
            {error && (
              <p role="alert" className="mt-4 text-expense">
                {error}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <DialogClose asChild>
                <Button variant="ghost" disabled={pending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button disabled={pending} onClick={() => void download()}>
                {pending ? 'Preparing…' : 'Download file'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        {completed && (
          <p role="status" className="mt-4 text-income">
            Download prepared.
          </p>
        )}
      </div>
    </section>
  )
}
