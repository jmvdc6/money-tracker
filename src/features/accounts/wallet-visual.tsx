import {
  Banknote,
  Clock3,
  CreditCard,
  Landmark,
  PiggyBank,
  Smartphone,
  TrendingUp,
  WalletCards,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Wallet } from './model'

const icons = {
  cash: Banknote,
  bank: Landmark,
  e_wallet: Smartphone,
  savings: PiggyBank,
  investment: TrendingUp,
  credit_card: CreditCard,
  time_deposit: Clock3,
  custom: WalletCards,
}

export function WalletIcon({ kind, className }: { kind: Wallet['kind']; className?: string }) {
  const Icon = icons[kind]
  return (
    <span className={cn('row-icon', className)}>
      <Icon size={20} aria-hidden />
    </span>
  )
}
