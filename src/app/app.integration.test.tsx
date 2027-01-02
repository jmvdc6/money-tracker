import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './app'
import { usePreferences } from '@/features/settings/preferences'

function open(path = '/') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App
          profile={{
            user_id: 'synthetic',
            currency: 'PHP',
            locale: 'en-PH',
            minor_digits: 2,
            time_zone: 'Asia/Manila',
          }}
          onSignOut={() => {}}
          wallets={{ list: vi.fn(), history: vi.fn(), save: vi.fn() }}
          labels={{ list: vi.fn(), save: vi.fn() }}
          activity={{ list: vi.fn(), detail: vi.fn(), save: vi.fn() }}
          budgets={{ list: vi.fn().mockResolvedValue(null), detail: vi.fn(), save: vi.fn() }}
          savings={{
            list: vi.fn().mockResolvedValue(null),
            detail: vi.fn(),
            wallets: vi.fn(),
            save: vi.fn(),
          }}
          bills={{
            list: vi.fn().mockResolvedValue(null),
            detail: vi.fn(),
            sync: vi.fn().mockResolvedValue(null),
            save: vi.fn(),
          }}
          overview={{
            report: vi.fn().mockResolvedValue({
              walletCount: 0,
              recent: [],
              cash: { adjustments: '0' },
              netWorth: '0',
            }),
            detail: vi.fn(),
            download: vi.fn(),
          }}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  usePreferences.setState({ mode: 'system', sessionOnly: false })
})

it('routes through the shell and remembers just the selected appearance', async () => {
  open()
  await screen.findByRole('heading', { name: 'Home' })
  expect(screen.getByText('Philippine peso (PHP)')).toBeTruthy()
  expect(screen.getByText('Asia/Manila')).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: /Appearance/ }))
  const dark = await screen.findByRole('radio', { name: 'Dark' })
  fireEvent.click(dark)
  expect(dark.getAttribute('aria-checked')).toBe('true')
  expect(localStorage.length).toBe(1)
  expect(localStorage.getItem('money-tracker.theme')).toBe('dark')
  fireEvent.click(screen.getByRole('link', { name: 'Home' }))
  expect(await screen.findByRole('link', { name: /Appearance, Dark/ })).toBeTruthy()
})

it('remains usable with storage disabled', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Blocked', 'SecurityError')
  })
  open('/settings/appearance')
  fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
  expect((await screen.findByRole('status')).textContent).toContain('until you reload')
  expect(usePreferences.getState().mode).toBe('light')
})

it('opens an accessible preview explanation without a backend', async () => {
  open('/home')
  fireEvent.click(await screen.findByRole('button', { name: 'About this app' }))
  const dialog = await screen.findByRole('dialog', { name: 'About Money Tracker' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Got it' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('recovers from an unknown deep link', async () => {
  open('/missing')
  fireEvent.click(screen.getByRole('link', { name: 'Return home' }))
  expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy()
})

it('keeps the workspace usable when the budgets RPC is unavailable', async () => {
  open('/budgets')
  expect(
    await screen.findByText('Budgets will be available after the database update.'),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  await screen.findByRole('heading', { name: 'Settings' })
  expect(screen.queryByRole('link', { name: 'Budgets' })).toBeNull()
})
