import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control text-sm font-semibold transition-[background-color,box-shadow,transform] active:translate-y-px disabled:opacity-45 disabled:pointer-events-none [&_svg]:size-[1.125rem] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 px-4 py-2.5 shadow-sm',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground px-2.5',
        outline: 'border border-border bg-card text-foreground hover:bg-muted px-3.5',
        danger: 'bg-expense text-card px-4 py-2.5 hover:bg-expense/90',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ asChild = false, variant, className, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp className={cn(buttonVariants({ variant, className }))} {...props} />
}
