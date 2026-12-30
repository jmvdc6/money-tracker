import { create } from 'zustand'

export const modes = ['system', 'light', 'dark'] as const
export type Mode = (typeof modes)[number]
export const labels = { system: 'System', light: 'Light', dark: 'Dark' }
const key = 'money-tracker.theme'

export function parseMode(value: unknown): Mode {
  return modes.find((mode) => value === mode) ?? 'system'
}

function initialMode() {
  try {
    return parseMode(localStorage.getItem(key))
  } catch {
    return 'system' as const
  }
}

export function applyMode(mode: Mode, systemDark: boolean) {
  document.documentElement.dataset.theme =
    mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
}

interface Preferences {
  mode: Mode
  sessionOnly: boolean
  setMode: (mode: Mode) => void
}
export const usePreferences = create<Preferences>((set) => ({
  mode: initialMode(),
  sessionOnly: false,
  setMode(mode) {
    try {
      localStorage.setItem(key, mode)
      set({ mode, sessionOnly: false })
    } catch {
      set({ mode, sessionOnly: true })
    }
  },
}))

export function watchTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const sync = () => applyMode(usePreferences.getState().mode, media.matches)
  sync()
  media.addEventListener('change', sync)
  const unsubscribe = usePreferences.subscribe(sync)
  return () => {
    media.removeEventListener('change', sync)
    unsubscribe()
  }
}
