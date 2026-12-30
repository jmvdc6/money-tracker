import { z } from 'zod'

export const emailSchema = z.string().trim().max(254).pipe(z.email('Enter a valid email address.'))
export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(128, 'Use at most 128 characters.')
export function describeFailure(status: number | undefined, mode: string) {
  if (!navigator.onLine) return 'You’re offline. Connect and try again.'
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.'
  if (!status || status >= 500)
    return 'Cannot reach the service. Check your connection and try again.'
  if (mode === 'sign-in') return 'Check your email and password, or confirm your email first.'
  if (mode === 'reset-password') return 'Choose a different password or request a fresh link.'
  return 'Unable to complete this request. Please try again.'
}
