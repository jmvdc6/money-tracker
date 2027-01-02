import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import {
  freeFunds,
  goalFields,
  positiveAmount,
  toDecimal,
  type Contribution,
  type Goal,
  type Position,
  type SavingsCommand,
} from './model'

type Submit = {
  save: (command: SavingsCommand) => void
  pending: boolean
  error: string | undefined
}
const field = 'grid min-w-0 gap-1 text-sm font-semibold'

function readText(fields: FormData, name: string) {
  const value = fields.get(name)
  return typeof value === 'string' ? value : ''
}

function Form({
  children,
  onSubmit,
  pending,
  error,
  label,
  back,
}: Omit<Submit, 'save'> & {
  children: ReactNode
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  label: string
  back: string
}) {
  return (
    <form className="panel max-w-xl" onSubmit={onSubmit}>
      <fieldset className="grid min-w-0 gap-4" disabled={pending} aria-busy={pending}>
        {children}
        {error && (
          <p className="wrap-anywhere text-sm text-expense" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{pending ? 'Saving…' : label}</Button>
          <Button asChild variant="outline" aria-disabled={pending} tabIndex={pending ? -1 : 0}>
            <Link to={back} onClick={(event) => pending && event.preventDefault()}>
              Cancel
            </Link>
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

export function GoalEditor({
  goal,
  wallets,
  save,
  pending,
  error,
}: Submit & { goal: Goal | undefined; wallets: Position[] }) {
  const [invalid, setInvalid] = useState('')
  const back = goal ? '/goals/' + goal.id : '/goals'
  const available = wallets.filter((wallet) => !wallet.archived || wallet.id === goal?.walletId)
  return (
    <Form
      back={back}
      label="Save goal"
      pending={pending}
      error={invalid || error}
      onSubmit={(event) => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        try {
          const command = goalFields(
            readText(fields, 'name'),
            readText(fields, 'target'),
            readText(fields, 'due'),
            readText(fields, 'wallet'),
          )
          setInvalid('')
          save(
            goal
              ? { ...command, action: 'edit', id: goal.id, version: goal.version }
              : { ...command, action: 'create' },
          )
        } catch (cause) {
          setInvalid(cause instanceof Error ? cause.message : 'Check the goal details.')
        }
      }}
    >
      <label className={field}>
        Goal name
        <input
          className="field-input"
          name="name"
          maxLength={64}
          required
          defaultValue={goal?.name}
        />
      </label>
      <label className={field}>
        Target (PHP)
        <input
          className="field-input"
          name="target"
          inputMode="decimal"
          maxLength={32}
          required
          defaultValue={goal ? toDecimal(goal.target) : ''}
        />
      </label>
      <label className={field}>
        Target date (optional)
        <input
          className="field-input w-full"
          type="date"
          name="due"
          min="0001-01-01"
          max="9999-12-31"
          defaultValue={goal?.due ?? ''}
        />
      </label>
      <label className={field}>
        Preferred wallet (optional)
        <select className="field-input" name="wallet" defaultValue={goal?.walletId ?? ''}>
          <option value="">Choose when contributing</option>
          {available.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name}
              {wallet.archived ? ' (archived)' : ''}
            </option>
          ))}
        </select>
      </label>
    </Form>
  )
}

function WalletSelect({
  wallets,
  value,
  change,
  children,
}: {
  wallets: Position[]
  value: string
  change: (value: string) => void
  children: ReactNode
}) {
  return (
    <label className={field}>
      {children}
      <select
        className="field-input"
        required
        value={value}
        onChange={(event) => change(event.target.value)}
      >
        <option value="">Choose a wallet</option>
        {wallets.map((wallet) => (
          <option key={wallet.id} value={wallet.id}>
            {wallet.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function FundGoal({
  goal,
  wallets,
  save,
  pending,
  error,
}: Submit & { goal: Goal; wallets: Position[] }) {
  const [move, setMove] = useState(false)
  const [walletId, setWallet] = useState(
    wallets.some((wallet) => wallet.id === goal.walletId) ? (goal.walletId ?? '') : '',
  )
  const [sourceId, setSource] = useState('')
  const [raw, setAmount] = useState('')
  const [invalid, setInvalid] = useState('')
  const destination = wallets.find((wallet) => wallet.id === walletId)
  const source = wallets.find((wallet) => wallet.id === sourceId)
  const paying = move ? source : destination
  const amount = positiveAmount(raw)
  const usableDestination =
    destination && (!move || BigInt(destination.balance) >= BigInt(destination.reserved))
  const afterTransfer =
    move &&
    amount &&
    paying &&
    paying.id !== walletId &&
    destination &&
    usableDestination &&
    BigInt(amount) <= freeFunds(paying)
      ? [
          { wallet: paying, balance: BigInt(paying.balance) - BigInt(amount) },
          {
            wallet: destination,
            balance: BigInt(destination.balance) + BigInt(amount),
          },
        ]
      : []

  return (
    <Form
      label={move ? 'Move and earmark' : 'Earmark funds'}
      back={'/goals/' + goal.id}
      pending={pending}
      error={invalid || error}
      onSubmit={(event) => {
        event.preventDefault()
        if (!amount) return setInvalid('Enter a positive amount with up to two decimal places.')
        if (!destination || !paying || (move && walletId === sourceId))
          return setInvalid('Choose the wallets for this contribution.')
        if (!usableDestination) return setInvalid('Resolve the destination wallet shortfall first.')
        if (BigInt(amount) > freeFunds(paying))
          return setInvalid('The amount exceeds unreserved funds.')
        setInvalid('')
        save(
          move
            ? { action: 'move', id: goal.id, amount, walletId, sourceId }
            : { action: 'reserve', id: goal.id, amount, walletId },
        )
      }}
    >
      <label className={field}>
        Contribution method
        <select
          className="field-input"
          value={move ? 'move' : 'reserve'}
          onChange={(event) => setMove(event.target.value === 'move')}
        >
          <option value="reserve">Earmark in a wallet</option>
          {wallets.length > 1 && <option value="move">Move and earmark</option>}
        </select>
      </label>
      <p className="text-sm text-muted-foreground">
        {move
          ? 'This records a transfer and reserves the funds in the destination wallet.'
          : 'This reserves funds in the selected wallet. The wallet balance stays the same.'}
      </p>
      {move && (
        <WalletSelect
          wallets={wallets.filter((wallet) => wallet.id !== walletId)}
          value={sourceId}
          change={setSource}
        >
          From wallet
        </WalletSelect>
      )}
      <WalletSelect
        wallets={wallets.filter((wallet) => !move || wallet.id !== sourceId)}
        value={walletId}
        change={setWallet}
      >
        {move ? 'Destination wallet' : 'Wallet'}
      </WalletSelect>
      {paying && (
        <p className="wrap-anywhere text-sm text-muted-foreground">
          Available to earmark or move <Amount value={freeFunds(paying).toString()} />
        </p>
      )}
      <label className={field}>
        Amount (PHP)
        <input
          className="field-input"
          inputMode="decimal"
          maxLength={32}
          required
          value={raw}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      {afterTransfer.length > 0 && (
        <dl className="grid gap-2 text-sm">
          {afterTransfer.map(({ wallet, balance }) => (
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1" key={wallet.id}>
              <dt className="min-w-0 wrap-anywhere">{wallet.name} after transfer</dt>
              <dd className="font-semibold">
                <Amount value={balance.toString()} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Form>
  )
}

export function ReleaseFunds({
  goal,
  contribution,
  save,
  pending,
  error,
}: Submit & { goal: Goal; contribution: Contribution }) {
  const [invalid, setInvalid] = useState('')
  const remaining = contribution.remaining ?? '0'
  return (
    <Form
      back={'/goals/' + goal.id}
      label="Release funds"
      pending={pending}
      error={invalid || error}
      onSubmit={(event) => {
        event.preventDefault()
        const amount = positiveAmount(readText(new FormData(event.currentTarget), 'amount'))
        if (!amount || BigInt(amount) > BigInt(remaining))
          return setInvalid('Enter a positive amount within what remains in this contribution.')
        setInvalid('')
        save({ action: 'release', id: goal.id, contributionId: contribution.id, amount })
      }}
    >
      <p className="min-w-0 wrap-anywhere text-sm">
        Available to release in {contribution.wallet}{' '}
        <strong>
          <Amount value={remaining} />
        </strong>
      </p>
      <p className="text-sm text-muted-foreground">
        Releasing reduces the reservation. It leaves the wallet balance and any original transfer
        intact.
      </p>
      <label className={field}>
        Amount (PHP)
        <input
          className="field-input"
          name="amount"
          inputMode="decimal"
          maxLength={32}
          required
          defaultValue={toDecimal(remaining)}
        />
      </label>
    </Form>
  )
}
