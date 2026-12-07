import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTheme } from './use-theme'

/**
 * jsdom has no matchMedia; each test supplies the system preference it
 * needs. The fake media list lets a test change the system setting after
 * the hook has mounted.
 */
function systemThemeIsDark(matches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: (
      _: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => {
      listeners.add(listener)
    },
    removeEventListener: (
      _: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => {
      listeners.delete(listener)
    },
    setSystem(matches: boolean) {
      for (const listener of listeners) {
        listener({ matches } as MediaQueryListEvent)
      }
    },
  }))
  return {
    setSystem(matches: boolean) {
      for (const listener of listeners) {
        listener({ matches } as MediaQueryListEvent)
      }
    },
  }
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('data-theme')
})

describe('useTheme', () => {
  it('resolves to the system theme when nothing is saved', () => {
    systemThemeIsDark(true)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('follows the system setting while no choice has been made', () => {
    const media = systemThemeIsDark(false)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')
    act(() => {
      media.setSystem(true)
    })
    expect(result.current.theme).toBe('dark')
  })

  it('starts from the saved choice even when it differs from the system', () => {
    systemThemeIsDark(true)
    localStorage.setItem('pawnstorm-theme', 'light')
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('toggles the theme and saves the new choice', () => {
    systemThemeIsDark(true)
    const { result } = renderHook(() => useTheme())
    act(() => {
      result.current.toggleTheme()
    })
    expect(result.current.theme).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(localStorage.getItem('pawnstorm-theme')).toBe('light')

    act(() => {
      result.current.toggleTheme()
    })
    expect(result.current.theme).toBe('dark')
    expect(localStorage.getItem('pawnstorm-theme')).toBe('dark')
  })

  it('keeps working when saving fails', () => {
    systemThemeIsDark(false)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { result } = renderHook(() => useTheme())
    act(() => {
      result.current.toggleTheme()
    })
    expect(result.current.theme).toBe('dark')
    vi.restoreAllMocks()
  })
})
