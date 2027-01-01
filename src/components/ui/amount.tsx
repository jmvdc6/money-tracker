import { pesos } from '@/features/accounts/model'
import { usePrivacy } from '@/features/settings/privacy'

export function Amount({
  value,
  plus = false,
  splitDecimals = false,
}: {
  value: string
  plus?: boolean
  splitDecimals?: boolean
}) {
  const masked = usePrivacy((state) => state.masked)
  if (masked) return <span aria-label="Amount hidden">••••</span>
  const formatted = pesos(value)
  return (
    <>
      {plus && BigInt(value) > 0n ? '+' : ''}
      {splitDecimals ? (
        <>
          {formatted.slice(0, -3)}
          <span className="minor-digits">{formatted.slice(-3)}</span>
        </>
      ) : (
        formatted
      )}
    </>
  )
}
