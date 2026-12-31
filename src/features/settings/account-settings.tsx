import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { MaskButton } from '@/features/overview/overview'
import type { Profile } from '@/features/auth/service'
import { usePrivacy } from './privacy'

export function AccountSettings({ profile }: { profile: Profile }) {
  const sessionOnly = usePrivacy((state) => state.sessionOnly)
  return (
    <section className="mt-8 max-w-3xl" aria-labelledby="account-settings">
      <h2 id="account-settings" className="mb-3 text-xl font-semibold">
        Workspace and privacy
      </h2>
      <div className="rounded-panel border bg-card px-4 py-2">
        <dl className="divide-y">
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <dt>Currency</dt>
            <dd>Philippine peso ({profile.currency})</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <dt>Time zone</dt>
            <dd>{profile.time_zone}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 border-t py-2">
          <MaskButton />
          <Button asChild variant="ghost" className="px-3">
            <Link to="/data/export">Download personal data</Link>
          </Button>
        </div>
        {sessionOnly && (
          <p role="status" className="mb-2 text-sm text-warning">
            Display masking lasts until you reload.
          </p>
        )}
      </div>
    </section>
  )
}
