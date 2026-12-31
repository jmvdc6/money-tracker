import { create } from 'zustand'

const storageKey = 'money-tracker.mask-amounts'
function readMask() {
  try {
    return localStorage.getItem(storageKey) === 'true'
  } catch {
    return false
  }
}
export const usePrivacy = create<{
  masked: boolean
  sessionOnly: boolean
  setMasked: (next: boolean) => void
}>((set) => ({
  masked: readMask(),
  sessionOnly: false,
  setMasked(next) {
    try {
      localStorage.setItem(storageKey, String(next))
      set({ masked: next, sessionOnly: false })
    } catch {
      set({ masked: next, sessionOnly: true })
    }
  },
}))

export function watchPrivacy() {
  function sync(event: StorageEvent) {
    if (event.key === storageKey || event.key === null)
      usePrivacy.setState({ masked: readMask(), sessionOnly: false })
  }
  window.addEventListener('storage', sync)
  return () => window.removeEventListener('storage', sync)
}
