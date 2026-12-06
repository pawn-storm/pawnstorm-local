export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'pawnstorm-theme'

/**
 * The saved theme, or `null` when the player has never chosen one or
 * storage is not available (private browsing, blocked cookies).
 */
export function getSavedTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : null
  } catch {
    return null
  }
}

/** Remembers the player's choice so the next page load uses it. */
export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Storage is unavailable; the theme simply is not remembered.
  }
}

/** The theme the system asks for, defaulting to light. */
export function getSystemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

/**
 * The theme to use on load: the saved choice wins over the system
 * setting.
 */
export function getInitialTheme(): Theme {
  return getSavedTheme() ?? getSystemTheme()
}

/** The accessible name of the toggle button in the given theme. */
export function toggleLabel(theme: Theme): string {
  return theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
}
