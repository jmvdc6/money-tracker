import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { MaskButton } from '@/features/overview/overview'
import type { Profile } from '@/features/auth/service'
import { usePrivacy } from './privacy'

export function AccountSettings({ profile }: { profile: Profile }) {
  const sessionOnly = usePrivacy((state) => state.sessionOnly)
  return (
    <section className="panel" aria-labelledby="account-settings">
      <h2 id="account-settings" className="section-title mb-3">
        Workspace and privacy
      </h2>
      <div className="text-sm">
        <dl className="divide-y">
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <dt>Currency</dt>
            <dd className="text-muted-foreground">Philippine peso ({profile.currency})</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <dt>Time zone</dt>
            <dd className="text-muted-foreground">{profile.time_zone}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-1 border-t pt-2">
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
