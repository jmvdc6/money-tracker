import { pesos } from '@/features/accounts/model'
import { usePrivacy } from '@/features/settings/privacy'

export function Amount({ value, plus = false }: { value: string; plus?: boolean }) {
  const masked = usePrivacy((state) => state.masked)
  if (masked) return <span aria-label="Amount hidden">••••</span>
  return (
    <>
      {plus && BigInt(value) > 0n ? '+' : ''}
      {pesos(value)}
    </>
  )
}
