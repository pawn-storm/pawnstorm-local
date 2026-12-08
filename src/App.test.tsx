import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import packageJson from '../package.json'
import App from './App'
import { setAudioContextForTests, setMuted } from './sound/sound'

// The real engine loads a Stockfish wasm worker, which needs a browser; the
// unit tests drive the UI with a scripted engine that speaks the same
// promise-based surface instead. Its reply lands after a pause, the way a
// real engine's does, so the sound a test reads right after a player's
// move is the player's own and not the reply's.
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
      bestMove: () =>
        new Promise((resolve) => setTimeout(() => resolve('e2e4'), 20)),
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
  document.documentElement.removeAttribute('data-last-sound')
  // The sound module keeps its mute state between tests; the next
  // test starts from the unmuted state the module loads with.
  setMuted(false)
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

describe('mute toggle', () => {
  /** Presses and clicks a square, as a real pointer click does. */
  function clickSquare(container: HTMLElement, square: string) {
    const target = container.querySelector(`[data-square="${square}"]`)!
    act(() => {
      fireEvent.mouseDown(target)
      fireEvent.click(target)
    })
  }

  // The sound module stamps the page only once a sound has really
  // started, so these tests stand in for the browser's AudioContext,
  // which jsdom does not have. The stub is installed on the instance
  // the module was loaded with, before any test renders.
  beforeEach(() => {
    setAudioContextForTests(function FakeContext() {
      return {
        createOscillator: () => ({
          frequency: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          start: () => {},
          stop: () => {},
        }),
        createGain: () => ({
          gain: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
        }),
        destination: {},
        currentTime: 0,
      } as unknown as AudioContext
    } as unknown as typeof AudioContext)
  })

  afterEach(() => {
    setAudioContextForTests(null)
  })

  it('shows an unmuted button that says what pressing it does', () => {
    engineReady()
    render(<App />)
    const button = screen.getByTestId('mute-toggle')
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.getByRole('button', { name: 'Mute sounds' }),
    ).toBeInTheDocument()
  })

  it('presses the button to mute and names what pressing it does next', async () => {
    engineReady()
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByTestId('mute-toggle'))
    expect(screen.getByTestId('mute-toggle')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByRole('button', { name: 'Unmute sounds' }),
    ).toBeInTheDocument()
  })

  it('turns the sounds back on when pressed again', async () => {
    engineReady()
    // Press twice: the state goes back to where it started.
    const user = userEvent.setup()
    render(<App />)
    const button = screen.getByTestId('mute-toggle')
    expect(button).toHaveAttribute('aria-pressed', 'false')
    // Press once: muted. Press again: unmuted once more.
    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.getByRole('button', { name: 'Mute sounds' }),
    ).toBeInTheDocument()
  })

  it('saves the mute choice so the next page load uses it', async () => {
    engineReady()
    // Pressing the button writes the choice back to storage; the next
    // load reads it from there (the reload branch of the e2e test
    // checks the round trip in a real browser).
    const user = userEvent.setup()
    render(<App />)
    const button = screen.getByTestId('mute-toggle')
    const before = button.getAttribute('aria-pressed')
    await user.click(button)
    const after = button.getAttribute('aria-pressed')
    expect(after).not.toBe(before)
    expect(localStorage.getItem('pawnstorm-muted')).toBe(after)
    await user.click(button)
    expect(localStorage.getItem('pawnstorm-muted')).toBe(
      button.getAttribute('aria-pressed'),
    )
  })

  it('plays no sound before any move and stamps moves from the first one', async () => {
    engineReady()
    const { container } = render(<App />)
    expect(document.documentElement.getAttribute('data-last-sound')).toBeNull()

    // Clicking a piece and a legal square makes the player's move;
    // the sound module records it on the page. The scripted engine's
    // reply lands after a pause, so the stamp read right after the
    // click is the player's own.
    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    expect(document.documentElement.getAttribute('data-last-sound')).toBe(
      'move',
    )
  })

  it('plays no sound for a move while muted', async () => {
    engineReady()
    const user = userEvent.setup()
    const { container } = render(<App />)
    await user.click(screen.getByTestId('mute-toggle'))
    // The muted move is still a legal move: nothing sounds, so the
    // stamp stays unset. A small wait gives the engine's reply time
    // to land as well; its move is silent while muted too.
    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(document.documentElement.getAttribute('data-last-sound')).toBeNull()
  })
})
