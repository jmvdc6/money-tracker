import { useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { kinds } from '@/features/accounts/model'
import type { WalletStore } from '@/features/accounts/store'
import { WalletIcon } from '@/features/accounts/wallet-visual'

export function WalletDeck({ owner, store }: { owner: string; store: WalletStore }) {
  const [selected, setSelected] = useState<string>()
  const list = useQuery({
    queryKey: [owner, 'wallets'],
    queryFn: ({ signal }) => store.list(signal),
    retry: false,
  })
  const wallets = list.data?.filter((item) => !item.archived) ?? []
  const primary =
    wallets.find((item) => item.available && (item.kind === 'cash' || item.kind === 'bank')) ??
    wallets.find((item) => item.available) ??
    wallets[0]
  const selectedIndex = wallets.findIndex((item) => item.id === selected)
  const index =
    selectedIndex >= 0 ? selectedIndex : wallets.findIndex((item) => item.id === primary?.id)
  const active = wallets[index]
  const layers = Math.min(3, Math.max(0, wallets.length - 1))

  function move(direction: number) {
    setSelected(wallets[(index + direction + wallets.length) % wallets.length]?.id)
  }

  return (
    <section className="min-w-0" aria-labelledby="overview-wallets">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="overview-wallets" className="section-title">
          Your wallets
        </h2>
        <Button asChild variant="ghost" className="px-2 text-primary">
          <Link to="/accounts">
            View accounts <ArrowUpRight aria-hidden />
          </Link>
        </Button>
      </div>
      {list.isPending ? (
        <p className="panel text-sm text-muted-foreground" role="status">
          Loading wallets…
        </p>
      ) : list.isError ? (
        <div className="panel" role="alert">
          <p className="text-sm">Couldn’t load wallets.</p>
          <Button className="mt-2" variant="outline" onClick={() => void list.refetch()}>
            Retry wallets
          </Button>
        </div>
      ) : active ? (
        <>
          <div className="wallet-deck" style={{ '--wallet-layers': layers } as CSSProperties}>
            {Array.from({ length: layers }, (_, layer) => (
              <div
                key={layer}
                className="wallet-layer"
                aria-hidden="true"
                style={{ '--layer': layer } as CSSProperties}
              />
            ))}
            <div aria-live="polite">
              <Link className="wallet-front glass" to={'/accounts/' + active.id}>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 font-semibold">
                    <WalletIcon kind={active.kind} />
                    {active.name}
                  </span>
                  <span className="text-xs text-muted-foreground">PHP</span>
                </span>
                <span className="min-w-0">
                  <strong className="balance-number block">
                    <Amount value={active.balance} splitDecimals />
                  </strong>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {active.customType ?? kinds[active.kind]}
                  </span>
                </span>
              </Link>
            </div>
          </div>
          {wallets.length > 1 && (
            <div className="wallet-control">
              {wallets.length <= 5 ? (
                <div className="flex flex-wrap" role="group" aria-label="Select wallet">
                  {wallets.map((item) => (
                    <button
                      key={item.id}
                      className="wallet-dot"
                      type="button"
                      aria-label={item.name}
                      aria-pressed={active.id === item.id}
                      onClick={() => setSelected(item.id)}
                    />
                  ))}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  {index + 1} of {wallets.length}
                </span>
              )}
              <div className="flex gap-1.5">
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Previous wallet"
                  onClick={() => move(-1)}
                >
                  <ChevronLeft aria-hidden />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Next wallet"
                  onClick={() => move(1)}
                >
                  <ChevronRight aria-hidden />
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="panel">
          <p className="mb-3 text-sm text-muted-foreground">No active wallets.</p>
          <Button asChild>
            <Link to="/accounts/new">
              <Plus aria-hidden />
              Add account
            </Link>
          </Button>
        </div>
      )}
    </section>
  )
}
