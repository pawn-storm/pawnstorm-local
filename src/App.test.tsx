import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import packageJson from '../package.json'
import App from './App'

// The real engine loads a Stockfish wasm worker, which needs a browser; the
// unit tests drive the UI with a scripted engine that speaks the same
// promise-based surface instead.
const { onStatusChange, dispose, setStrengthLevel } = vi.hoisted(() => ({
  onStatusChange: vi.fn(),
  dispose: vi.fn(),
  setStrengthLevel: vi.fn(),
}))
vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>()
  return {
    ...actual,
    useEngine: () => ({
      ready: Promise.resolve(),
      bestMove: () => Promise.resolve('e2e4'),
      onStatusChange,
      setStrengthLevel,
      dispose,
    }),
  }
})

/**
 * The engine publishes its status straight away, the way the real one
 * notifies a listener registered after loading has finished.
 */
function engineReady() {
  onStatusChange.mockImplementation((listener) => {
    listener('ready')
    return () => {}
  })
}

/**
 * jsdom has no matchMedia; the tests that touch the theme supply the
 * system preference they need.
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
  document.documentElement.removeAttribute('data-theme')
})

describe('App', () => {
  it('shows the title and a board in the starting position', () => {
    engineReady()
    const { container } = render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Pawnstorm' }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64)
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('shows the app version in the footer', () => {
    engineReady()
    render(<App />)
    expect(screen.getByTestId('app-version')).toHaveTextContent(
      `v${packageJson.version}`,
    )
  })

  it('shows the engine status in the footer, ready once the engine answers', () => {
    engineReady()
    render(<App />)
    expect(screen.getByTestId('engine-status')).toHaveTextContent(
      'Engine ready',
    )
  })

  it('shows the engine level next to the engine status in the footer', () => {
    engineReady()
    render(<App />)
    expect(screen.getByTestId('engine-status')).toHaveTextContent(
      'Engine ready · level 3',
    )
  })
})

describe('engine strength control', () => {
  it('offers levels 1 to 8, named from "1, beginner" to "8, strongest"', () => {
    engineReady()
    render(<App />)
    const select = screen.getByTestId('strength-select')
    expect(screen.getByText('Engine strength')).toBeInTheDocument()
    expect(
      Array.from(select.querySelectorAll('option')).map(
        (option) => option.textContent,
      ),
    ).toEqual(['1, beginner', '2', '3', '4', '5', '6', '7', '8, strongest'])
  })

  it('defaults to level 3', () => {
    engineReady()
    render(<App />)
    expect(screen.getByTestId('strength-select')).toHaveValue('3')
  })

  it('applies a new level to the engine from its next move', async () => {
    engineReady()
    const user = userEvent.setup()
    render(<App />)
    expect(setStrengthLevel).toHaveBeenCalledWith(3)
    await user.selectOptions(screen.getByTestId('strength-select'), '8')
    expect(setStrengthLevel).toHaveBeenCalledWith(8)
  })

  it('shows the chosen level in the footer', async () => {
    engineReady()
    const user = userEvent.setup()
    render(<App />)
    await user.selectOptions(screen.getByTestId('strength-select'), '1')
    expect(screen.getByTestId('engine-status')).toHaveTextContent(
      'Engine ready · level 1',
    )
  })
})

describe('theme toggle', () => {
  it('follows the system dark preference and names what it switches to', () => {
    engineReady()
    systemThemeIsDark(true)
    render(<App />)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(
      screen.getByRole('button', { name: 'Switch to light theme' }),
    ).toBeInTheDocument()
  })

  it('follows the system light preference', () => {
    engineReady()
    systemThemeIsDark(false)
    render(<App />)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(
      screen.getByRole('button', { name: 'Switch to dark theme' }),
    ).toBeInTheDocument()
  })

  it('switches to the other theme and saves the choice', async () => {
    engineReady()
    systemThemeIsDark(false)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByTestId('theme-toggle'))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(
      screen.getByRole('button', { name: 'Switch to light theme' }),
    ).toBeInTheDocument()
    expect(localStorage.getItem('pawnstorm-theme')).toBe('dark')
  })

  it('starts from the saved choice even when it differs from the system', () => {
    engineReady()
    systemThemeIsDark(true)
    localStorage.setItem('pawnstorm-theme', 'light')
    render(<App />)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(
      screen.getByRole('button', { name: 'Switch to dark theme' }),
    ).toBeInTheDocument()
  })
})
