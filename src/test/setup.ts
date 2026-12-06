import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// jsdom has no matchMedia; a light system preference is enough for the
// tests that are not about the theme itself. Installed before every test
// so vi.unstubAllGlobals() in one test cannot take it away from the next.
beforeEach(() => {
  if (typeof window.matchMedia !== 'function') {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }
})

afterEach(cleanup)
