import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getInitialTheme,
  getSavedTheme,
  getSystemTheme,
  saveTheme,
  toggleLabel,
} from './theme'

/**
 * jsdom has no matchMedia; each test supplies the system preference it
 * needs.
 */
function systemThemeIsDark(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('getSavedTheme', () => {
  it('is null when nothing has been saved', () => {
    expect(getSavedTheme()).toBeNull()
  })

  it('returns the saved theme', () => {
    localStorage.setItem('pawnstorm-theme', 'dark')
    expect(getSavedTheme()).toBe('dark')
    localStorage.setItem('pawnstorm-theme', 'light')
    expect(getSavedTheme()).toBe('light')
  })

  it('returns null when the saved value is not a theme', () => {
    localStorage.setItem('pawnstorm-theme', 'blue')
    expect(getSavedTheme()).toBeNull()
  })

  it('returns null when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getSavedTheme()).toBeNull()
    vi.restoreAllMocks()
  })
})

describe('saveTheme', () => {
  it('persists the theme', () => {
    saveTheme('dark')
    expect(getSavedTheme()).toBe('dark')
  })

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => saveTheme('dark')).not.toThrow()
    vi.restoreAllMocks()
  })
})

describe('getSystemTheme', () => {
  it('is dark when the system prefers dark', () => {
    systemThemeIsDark(true)
    expect(getSystemTheme()).toBe('dark')
  })

  it('is light when the system prefers light', () => {
    systemThemeIsDark(false)
    expect(getSystemTheme()).toBe('light')
  })
})

describe('getInitialTheme', () => {
  it('follows the system setting when no theme is saved', () => {
    systemThemeIsDark(true)
    expect(getInitialTheme()).toBe('dark')
    systemThemeIsDark(false)
    expect(getInitialTheme()).toBe('light')
  })

  it('prefers the saved theme over the system setting', () => {
    systemThemeIsDark(true)
    saveTheme('light')
    expect(getInitialTheme()).toBe('light')
    systemThemeIsDark(false)
    saveTheme('dark')
    expect(getInitialTheme()).toBe('dark')
  })
})

describe('toggleLabel', () => {
  it('names the theme the button switches to', () => {
    expect(toggleLabel('dark')).toBe('Switch to light theme')
    expect(toggleLabel('light')).toBe('Switch to dark theme')
  })
})
