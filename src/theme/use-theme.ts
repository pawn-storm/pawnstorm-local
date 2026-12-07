import { useCallback, useEffect, useState } from 'react'
import { getInitialTheme, saveTheme, type Theme } from './theme'

/**
 * The page's theme. A saved choice wins over the system setting; with no
 * saved choice the theme follows `prefers-color-scheme`. The theme is
 * resolved before the first render; an inline script in `index.html`
 * applies the saved choice even earlier, so the page never paints the
 * wrong theme.
 */
export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onSystemChange = (event: MediaQueryListEvent) => {
      setTheme(event.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', onSystemChange)
    return () => media.removeEventListener('change', onSystemChange)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === 'dark' ? 'light' : 'dark'
      saveTheme(next)
      return next
    })
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  return { theme, toggleTheme }
}
