import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'ui-button inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-center text-sm font-semibold transition-[background-color,box-shadow,transform] active:translate-y-px disabled:opacity-45 disabled:pointer-events-none [&_svg]:size-[1.125rem] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
        outline: 'glass-control border text-foreground hover:bg-muted',
        danger: 'bg-expense text-card hover:bg-expense/90',
      },
      size: {
        default: 'px-4 py-2.5',
        icon: 'size-11 shrink-0 p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ asChild = false, variant, size, className, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />
}
