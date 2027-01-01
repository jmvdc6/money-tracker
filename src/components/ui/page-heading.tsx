import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageHeading({
  children,
  actions,
  className,
}: {
  children: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('page-heading', className)}>
      <h1 className="page-title min-w-0">{children}</h1>
      {actions && <div className="page-heading-actions">{actions}</div>}
    </header>
  )
}
