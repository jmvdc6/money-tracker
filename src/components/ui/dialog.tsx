import type { ReactNode } from 'react'
import { Dialog as Primitive } from 'radix-ui'
import { X } from 'lucide-react'
import { Button } from './button'

export const Dialog = Primitive.Root
export const DialogTrigger = Primitive.Trigger
export const DialogClose = Primitive.Close

export function DialogContent({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-20 bg-black/40" />
      <Primitive.Content className="fixed inset-x-0 bottom-0 z-30 mx-auto max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:top-1/2 md:bottom-auto md:max-w-md md:-translate-y-1/2 md:rounded-panel">
        <Primitive.Title className="pr-10 text-xl font-semibold">{title}</Primitive.Title>
        <Primitive.Description className="mt-2 text-muted-foreground">
          {description}
        </Primitive.Description>
        {children}
        <Primitive.Close asChild>
          <Button variant="ghost" aria-label="Close" className="absolute top-4 right-3">
            <X aria-hidden />
          </Button>
        </Primitive.Close>
      </Primitive.Content>
    </Primitive.Portal>
  )
}
