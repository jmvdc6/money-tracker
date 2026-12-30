import { expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthForm } from './auth-form'
import type { Identity } from './service'

it('labels fields, offers password visibility and blocks invalid input', async () => {
  const signIn = vi.fn()
  const identity = {
    signIn,
    register: vi.fn(),
    recover: vi.fn(),
    changePassword: vi.fn(),
  } satisfies Pick<Identity, 'signIn' | 'register' | 'recover' | 'changePassword'>
  render(
    <MemoryRouter>
      <AuthForm identity={identity} mode="sign-in" onSent={() => {}} />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
  expect(screen.getByLabelText('Password').getAttribute('type')).toBe('text')
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
  expect(screen.getByText('Use at least 12 characters.')).toBeTruthy()
  expect(signIn).not.toHaveBeenCalled()
})
