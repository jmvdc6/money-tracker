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
      <Primitive.Overlay className="dialog-overlay" />
      <Primitive.Content className="dialog-sheet glass">
        <Primitive.Title className="section-title pr-12">{title}</Primitive.Title>
        <Primitive.Description className="mt-2 pr-6 text-sm text-muted-foreground">
          {description}
        </Primitive.Description>
        {children}
        <Primitive.Close asChild>
          <Button variant="ghost" aria-label="Close" className="absolute top-2 right-2">
            <X aria-hidden />
          </Button>
        </Primitive.Close>
      </Primitive.Content>
    </Primitive.Portal>
  )
}
