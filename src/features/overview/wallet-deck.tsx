import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { kinds, type Wallet } from '@/features/accounts/model'
import type { WalletStore } from '@/features/accounts/store'
import { WalletIcon } from '@/features/accounts/wallet-visual'

const reducedMotion = '(prefers-reduced-motion: reduce)'
type Direction = 'next' | 'previous'
type Selection = { id: string; shuffle?: { from: string; direction: Direction } }
type QueuedWallet = { id: string; direction: Direction }

function WalletFace({ wallet }: { wallet: Wallet }) {
  return (
    <>
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          <WalletIcon kind={wallet.kind} />
          {wallet.name}
        </span>
        <span className="text-xs text-muted-foreground">PHP</span>
      </span>
      <span className="min-w-0">
        <strong className="balance-number block">
          <Amount value={wallet.balance} splitDecimals />
        </strong>
        <span className="mt-1 block text-sm text-muted-foreground">
          {wallet.customType ?? kinds[wallet.kind]}
        </span>
      </span>
    </>
  )
}

export function WalletDeck({ owner, store }: { owner: string; store: WalletStore }) {
  const [selected, setSelected] = useState<Selection>()
  const queued = useRef<QueuedWallet | null>(null)
  const swipe = useRef<{ pointer: number; x: number; y: number } | null>(null)
  const blockClick = useRef(false)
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
  const selectedIndex = wallets.findIndex((item) => item.id === selected?.id)
  const index =
    selectedIndex >= 0 ? selectedIndex : wallets.findIndex((item) => item.id === primary?.id)
  const active = wallets[index]
  const layers = Math.min(3, Math.max(0, wallets.length - 1))
  const shuffle = active?.id === selected?.id ? selected?.shuffle : undefined
  const departing = shuffle && wallets.find((wallet) => wallet.id === shuffle.from)

  useEffect(() => {
    const preference = window.matchMedia(reducedMotion)
    function stopMotion({ matches }: MediaQueryListEvent) {
      if (!matches) return
      const next = queued.current
      queued.current = null
      setSelected((current) => (current?.shuffle ? { id: next?.id ?? current.id } : current))
    }
    preference.addEventListener('change', stopMotion)
    return () => preference.removeEventListener('change', stopMotion)
  }, [])

  function select(wallet: Wallet, direction: Direction) {
    if (!active) return
    const reduce = window.matchMedia(reducedMotion).matches
    // Finish the handoff already on screen, then follow the latest requested wallet.
    if (departing && !reduce) {
      queued.current = wallet.id === active.id ? null : { id: wallet.id, direction }
      return
    }
    queued.current = null
    if (active.id === wallet.id) return
    setSelected(
      reduce ? { id: wallet.id } : { id: wallet.id, shuffle: { from: active.id, direction } },
    )
  }

  function move(direction: Direction) {
    const offset = direction === 'next' ? 1 : -1
    const pendingIndex = wallets.findIndex((wallet) => wallet.id === queued.current?.id)
    const from = pendingIndex < 0 ? index : pendingIndex
    const wallet = wallets[(from + offset + wallets.length) % wallets.length]
    if (wallet) select(wallet, direction)
  }

  function finishShuffle() {
    const next = queued.current
    queued.current = null
    const nextVisible = next && wallets.some((wallet) => wallet.id === next.id)
    setSelected((current) => {
      if (!current || current.shuffle !== shuffle) return current
      return nextVisible
        ? { id: next.id, shuffle: { from: current.id, direction: next.direction } }
        : { id: current.id }
    })
  }

  function startSwipe(event: PointerEvent) {
    if (!event.isPrimary) {
      swipe.current = null
      return
    }
    blockClick.current = false
    swipe.current =
      event.pointerType === 'touch' && layers > 0
        ? { pointer: event.pointerId, x: event.clientX, y: event.clientY }
        : null
  }

  function finishSwipe(event: PointerEvent) {
    const start = swipe.current
    if (start?.pointer !== event.pointerId) return
    swipe.current = null
    const x = event.clientX - start.x
    const y = event.clientY - start.y
    if (Math.abs(x) < 44 || Math.abs(x) <= Math.abs(y) * 1.25) return
    blockClick.current = true
    move(x < 0 ? 'next' : 'previous')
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
          <div
            className="wallet-deck"
            style={{ '--wallet-layers': layers } as CSSProperties}
            data-browse={layers > 0 || undefined}
            data-shuffle={departing ? shuffle?.direction : undefined}
            onPointerDown={startSwipe}
            onPointerUp={finishSwipe}
            onPointerCancel={() => {
              swipe.current = null
            }}
            onClickCapture={(event) => {
              if (!blockClick.current || event.detail === 0) return
              blockClick.current = false
              event.preventDefault()
              event.stopPropagation()
            }}
          >
            {Array.from({ length: layers }, (_, layer) => (
              <div
                key={active.id + ':' + layer}
                className="wallet-layer"
                data-nearest={layer === layers - 1 || undefined}
                aria-hidden="true"
                style={{ '--layer': layer } as CSSProperties}
              />
            ))}
            <div className="wallet-stage">
              {wallets
                .filter((wallet) => wallet.id !== active.id)
                .map((wallet) => (
                  <div
                    className="wallet-front glass wallet-sizer"
                    key={wallet.id}
                    aria-hidden="true"
                  >
                    <WalletFace wallet={wallet} />
                  </div>
                ))}
              <div className="wallet-slot" aria-live="polite">
                <Link key={active.id} className="wallet-front glass" to={'/accounts/' + active.id}>
                  <WalletFace wallet={active} />
                </Link>
              </div>
              {departing && (
                <div
                  key={departing.id}
                  className="wallet-front glass wallet-departing"
                  aria-hidden="true"
                  onAnimationEnd={(event) => {
                    if (event.target === event.currentTarget) finishShuffle()
                  }}
                >
                  <WalletFace wallet={departing} />
                </div>
              )}
            </div>
          </div>
          {wallets.length > 1 && (
            <div className="wallet-control">
              {wallets.length <= 5 ? (
                <div
                  className="wallet-dots"
                  role="group"
                  aria-label="Select wallet"
                  style={
                    { '--wallet-count': wallets.length, '--wallet-index': index } as CSSProperties
                  }
                >
                  <span className="wallet-indicator" aria-hidden="true" />
                  {wallets.map((item, position) => (
                    <button
                      key={item.id}
                      className="wallet-dot"
                      type="button"
                      aria-label={item.name}
                      aria-pressed={active.id === item.id}
                      onClick={() => {
                        const distance = (position - index + wallets.length) % wallets.length
                        select(item, distance <= wallets.length / 2 ? 'next' : 'previous')
                      }}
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
                  onClick={() => move('previous')}
                >
                  <ChevronLeft aria-hidden />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Next wallet"
                  onClick={() => move('next')}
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
