import { describe, it, expect, vi } from 'vitest'
import { parseMode, usePreferences, watchTheme } from './preferences'

describe('device appearance', () => {
  it.each(['dark', 'light', 'system'] as const)('keeps %s', (mode) => {
    expect(parseMode(mode)).toBe(mode)
  })
  it.each([null, '', 'LIGHT', '<script>', false])('falls back safely for %j', (value) => {
    expect(parseMode(value)).toBe('system')
  })
  it('tracks and releases the system listener and honors an explicit choice', () => {
    const media = Object.assign(new EventTarget(), { matches: true })
    vi.stubGlobal('matchMedia', () => media)
    const { setMode } = usePreferences.getState()
    setMode('system')
    const stop = watchTheme()
    const html = document.documentElement
    expect(html.dataset.theme).toBe('dark')
    media.matches = false
    media.dispatchEvent(new Event('change'))
    expect(html.dataset.theme).toBe('light')
    setMode('dark')
    media.dispatchEvent(new Event('change'))
    expect(html.dataset.theme).toBe('dark')
    stop()
    setMode('light')
    expect(html.dataset.theme).toBe('dark')
  })
})
