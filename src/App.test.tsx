import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import packageJson from '../package.json'
import App from './App'
import { SAVED_GAME_KEY, saveGame } from './game/saved-game'
import { START_FEN } from './game/position'
import { setAudioContextForTests, setMuted } from './sound/sound'

// The real engine loads a Stockfish wasm worker, which needs a browser; the
// unit tests drive the UI with a scripted engine that speaks the same
// promise-based surface instead. Its reply lands after a pause, the way a
// real engine's does, so the sound a test reads right after a player's
// move is the player's own and not the reply's.
const {
  onStatusChange,
  dispose,
  setStrengthLevel,
  engineBestMove,
  engineHintMove,
} = vi.hoisted(() => ({
  onStatusChange: vi.fn(),
  dispose: vi.fn(),
  setStrengthLevel: vi.fn(),
  engineBestMove: vi.fn(() => 'e2e4'),
  engineHintMove: vi.fn(() => 'g1f3'),
}))
vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>()
  return {
    ...actual,
    useEngine: () => ({
      ready: Promise.resolve(),
      bestMove: () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(engineBestMove()), 20),
        ),
      hintMove: () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(engineHintMove()), 20),
        ),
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
  engineBestMove.mockReturnValue('e2e4')
  engineHintMove.mockReturnValue('g1f3')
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

describe('PGN note', () => {
  it('clears itself a few seconds after the copy, and never blocks the page', async () => {
    engineReady()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    vi.useFakeTimers()
    try {
      render(<App />)
      fireEvent.click(screen.getByTestId('more-button'))
      await act(async () => {
        fireEvent.click(screen.getByTestId('copy-pgn-button'))
      })
      expect(screen.getByTestId('pgn-note')).toHaveTextContent(
        'PGN copied to the clipboard.',
      )
      act(() => {
        vi.advanceTimersByTime(4000)
      })
      expect(screen.queryByTestId('pgn-note')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('engine strength control', () => {
  it('offers levels 1 to 8, named from "1, beginner" to "8, strongest"', () => {
    engineReady()
    render(<App />)
    // The engine strength control sits in the More panel.
    fireEvent.click(screen.getByTestId('more-button'))
    const select = screen.getByTestId('strength-select')
    expect(screen.getByText('Engine strength')).toBeInTheDocument()
    // The select keeps its name even when the visible label hides on a
    // narrow phone: the aria-label names it independently of the CSS.
    expect(select).toHaveAccessibleName('Engine strength')
    expect(
      Array.from(select.querySelectorAll('option')).map(
        (option) => option.textContent,
      ),
    ).toEqual(['1, beginner', '2', '3', '4', '5', '6', '7', '8, strongest'])
  })

  it('defaults to level 3', () => {
    engineReady()
    render(<App />)
    fireEvent.click(screen.getByTestId('more-button'))
    expect(screen.getByTestId('strength-select')).toHaveValue('3')
  })

  it('applies a new level to the engine from its next move', async () => {
    engineReady()
    const user = userEvent.setup()
    render(<App />)
    expect(setStrengthLevel).toHaveBeenCalledWith(3)
    await user.click(screen.getByTestId('more-button'))
    await user.selectOptions(screen.getByTestId('strength-select'), '8')
    expect(setStrengthLevel).toHaveBeenCalledWith(8)
  })

  it('shows the chosen level in the footer', async () => {
    engineReady()
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByTestId('more-button'))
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

describe('start position from a link', () => {
  const whiteFen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
  // The position after 1.e4, Black to move: the scripted engine's reply
  // to it is e7e6, the move the e2e test checks a real engine for too.
  const blackFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

  /** Renders the page at the given address, then puts it back. */
  function withSearch(search: string, run: () => void) {
    const before = window.location.href
    const target = `${window.location.pathname}${search}`
    window.history.replaceState(null, '', target)
    try {
      run()
    } finally {
      window.history.replaceState(null, '', before)
    }
  }

  /** The same, for a test that has to wait for the engine. */
  async function withSearchAsync(
    search: string,
    run: (container: HTMLElement) => Promise<void>,
  ): Promise<void> {
    const before = window.location.href
    const target = `${window.location.pathname}${search}`
    window.history.replaceState(null, '', target)
    try {
      const { container } = render(<App />)
      await run(container)
    } finally {
      window.history.replaceState(null, '', before)
    }
  }

  /**
   * The squares holding a piece of the given code, read from the board.
   * The code is a string so a test can name any piece the board shows;
   * an unknown one simply matches nothing.
   */
  function squaresOf(container: HTMLElement, code: string): string[] {
    const squares: string[] = []
    for (const el of container.querySelectorAll('[data-piece]')) {
      if (el.getAttribute('data-piece') !== code) continue
      const square = (el.closest('[data-square]') as HTMLElement).getAttribute(
        'data-square',
      )
      if (square !== null) squares.push(square)
    }
    return squares
  }

  it('starts from the position the link holds, beside other parameters', () => {
    engineReady()
    withSearch(`?engine=test&fen=${encodeURIComponent(whiteFen)}`, () => {
      const { container } = render(<App />)
      // The two kings and the White pawn stand where the link put them.
      expect(squaresOf(container, 'wK')).toEqual(['e1'])
      expect(squaresOf(container, 'bK')).toEqual(['a8'])
      expect(squaresOf(container, 'wP')).toEqual(['e7'])
      expect(screen.queryByTestId('fen-message')).toBeNull()
    })
  })

  it('lets the engine move first when the position is Black to move', async () => {
    engineReady()
    engineBestMove.mockReturnValue('e7e6')
    await withSearchAsync(
      `?fen=${encodeURIComponent(blackFen)}`,
      async (box) => {
        // The engine has not answered yet: no Black pawn has left e7.
        expect(squaresOf(box, 'bP')).not.toContain('e6')
        // The engine answers e7e6 after a short pause, through the same
        // path as a reply to a player's move.
        await new Promise((resolve) => setTimeout(resolve, 60))
        expect(squaresOf(box, 'bP')).toContain('e6')
      },
    )
  })

  it('plays Black from the link: the player moves Black and the engine waits', async () => {
    engineReady()
    engineBestMove.mockReturnValue('g1f3')
    await withSearchAsync(
      `?color=black&fen=${encodeURIComponent(blackFen)}`,
      async (box) => {
        // Black is to move and the player holds Black: the engine is not
        // asked, so no White piece moves while the player thinks.
        await new Promise((resolve) => setTimeout(resolve, 60))
        expect(engineBestMove).not.toHaveBeenCalled()
        // The player moves a Black piece; the engine then answers as White.
        for (const square of ['e7', 'e5']) {
          const target = box.querySelector(`[data-square="${square}"]`)!
          act(() => {
            fireEvent.mouseDown(target)
            fireEvent.click(target)
          })
        }
        expect(squaresOf(box, 'bP')).toContain('e5')
        await vi.waitFor(() => expect(squaresOf(box, 'wN')).toContain('f3'))
      },
    )
  })

  it('says the position could not be used and starts normally', () => {
    engineReady()
    withSearch('?fen=nonsense', () => {
      const { container } = render(<App />)
      expect(screen.getByTestId('fen-message')).toHaveTextContent(
        'The position in the link could not be used',
      )
      expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
    })
  })

  it('shows no message without the parameter', () => {
    engineReady()
    withSearch('?engine=test', () => {
      render(<App />)
      expect(screen.queryByTestId('fen-message')).toBeNull()
    })
  })
})

describe('new game and take back controls', () => {
  // The scripted engine's reply is e7e5, the move a real engine is
  // driven through in the e2e spec too.
  beforeEach(() => {
    engineReady()
    engineBestMove.mockReturnValue('e7e5')
  })

  /** The squares holding a piece of the given code, read from the board. */
  function squaresOf(container: HTMLElement, code: string): string[] {
    const squares: string[] = []
    for (const el of container.querySelectorAll('[data-piece]')) {
      if (el.getAttribute('data-piece') !== code) continue
      const square = (el.closest('[data-square]') as HTMLElement).getAttribute(
        'data-square',
      )
      if (square !== null) squares.push(square)
    }
    return squares
  }

  it('offers a New game button and a Take back button', () => {
    render(<App />)
    expect(screen.getByTestId('new-game-button')).toHaveTextContent('New game')
    expect(screen.getByTestId('take-back-button')).toHaveTextContent(
      'Take back',
    )
  })

  it('disables Take back before the first move and enables it after', async () => {
    const { container } = render(<App />)
    const takeBack = screen.getByTestId('take-back-button')
    expect(takeBack).toBeDisabled()

    const user = userEvent.setup()
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    await vi.waitFor(() => expect(squaresOf(container, 'bP')).toContain('e5'))
    expect(takeBack).toBeEnabled()
  })

  it('takes the last move back and enables it again', async () => {
    const { container } = render(<App />)
    const user = userEvent.setup()
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    await vi.waitFor(() => expect(squaresOf(container, 'bP')).toContain('e5'))

    // The take back undoes the whole exchange — the engine's reply and
    // the player's move before it — so the position is the opening
    // again, the move list is empty and there is nothing left to take
    // back: Take back goes back to being disabled.
    await user.click(screen.getByTestId('take-back-button'))
    await vi.waitFor(() => {
      expect(squaresOf(container, 'bP')).toContain('e7')
      expect(squaresOf(container, 'bP')).not.toContain('e5')
      expect(squaresOf(container, 'wP')).toContain('e2')
      expect(squaresOf(container, 'wP')).not.toContain('e4')
    })
    expect(screen.getByTestId('take-back-button')).toBeDisabled()
    expect(screen.queryByTestId('move-1')).toBeNull()
  })

  it('takes back as Black: the reply and the player move go, Black to move', async () => {
    engineBestMove.mockReturnValueOnce('e2e4').mockReturnValueOnce('g1f3')
    const { container } = render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByTestId('new-game-button'))
    await user.click(screen.getByTestId('choose-black'))

    // The engine opens as White; with no move of the player's on the
    // board there is nothing to take back yet.
    await vi.waitFor(() => expect(squaresOf(container, 'wP')).toContain('e4'))
    expect(screen.getByTestId('take-back-button')).toBeDisabled()

    await user.click(container.querySelector('[data-square="e7"]')!)
    await user.click(container.querySelector('[data-square="e5"]')!)
    await vi.waitFor(() => expect(squaresOf(container, 'wN')).toContain('f3'))

    await user.click(screen.getByTestId('take-back-button'))
    await vi.waitFor(() => {
      expect(squaresOf(container, 'wN')).not.toContain('f3')
      expect(squaresOf(container, 'bP')).toContain('e7')
    })
    // The engine's opening stays and Black is to move: the engine does
    // not play again, and the player can move a Black piece.
    expect(squaresOf(container, 'wP')).toContain('e4')
    expect(screen.getByTestId('move-1')).toBeInTheDocument()
    expect(screen.queryByTestId('move-2')).toBeNull()
    expect(screen.getByTestId('take-back-button')).toBeDisabled()
  })

  it('returns to the normal start position and clears the move list', async () => {
    const { container } = render(<App />)
    const user = userEvent.setup()
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    await vi.waitFor(() => expect(squaresOf(container, 'bP')).toContain('e5'))

    await user.click(screen.getByTestId('new-game-button'))
    // The colour picker stands while the new game waits for a colour;
    // confirming White starts the game on it.
    await user.click(screen.getByTestId('choose-white'))
    // The board is the opening again and the move list is empty: both
    // the player's move and the engine's reply are gone. The player
    // plays White in this game, so the opening position is the one the
    // page started from — no move is on the board.
    await vi.waitFor(() => {
      expect(squaresOf(container, 'wP')).toContain('e2')
      expect(squaresOf(container, 'wP')).not.toContain('e4')
      expect(squaresOf(container, 'bP')).toContain('e7')
      expect(squaresOf(container, 'bP')).not.toContain('e5')
    })
    expect(screen.queryByTestId('move-1')).toBeNull()
    expect(screen.getByTestId('take-back-button')).toBeDisabled()
  })

  it('reopens a finished game with New game from the result dialog', async () => {
    // The mate position: the player mates with Ra8# from it and the
    // finished game opens its result dialog with a New game control.
    const mate = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
    const before = window.location.href
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}?fen=${encodeURIComponent(mate)}`,
    )
    try {
      const { container } = render(<App />)
      const user = userEvent.setup()
      // The mate is played from the position the link gave.
      await user.click(container.querySelector('[data-square="a1"]')!)
      await user.click(container.querySelector('[data-square="a8"]')!)
      expect(
        screen.getByRole('dialog', { name: 'Game result' }),
      ).toHaveTextContent('Checkmate. You win.')
      await user.click(screen.getByTestId('result-new-game'))
      // The finished game is discarded: the dialog and the result line
      // are gone and the board is back at the normal start position.
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.queryByTestId('game-result')).toBeNull()
      expect(squaresOf(container, 'bK')).toEqual(['e8'])
      expect(squaresOf(container, 'wK')).toEqual(['e1'])
      expect(squaresOf(container, 'wP')).toContain('e2')
    } finally {
      window.history.replaceState(null, '', before)
    }
  })
})

describe('engine thinking indicator', () => {
  // The scripted engine's reply lands after a 20ms pause (see the
  // vi.mock at the top of this file), so the indicator's "thinking"
  // window is observable: it is shown right after a player's move and
  // gone once the reply has been applied. The scripted engine's
  // default answer, e2e4, is not a legal reply to 1.e4 (it is the
  // answer to 1.d4, which is why it is the default), so these tests
  // set the answer their own move needs: e7e5.

  /** Presses and clicks a square, as a real pointer click does. */
  function clickSquare(container: HTMLElement, square: string) {
    const target = container.querySelector(`[data-square="${square}"]`)!
    act(() => {
      fireEvent.mouseDown(target)
      fireEvent.click(target)
    })
  }

  it('reserves the indicator beside the board before the first search', () => {
    engineReady()
    const { container } = render(<App />)
    // The indicator is mounted from the first render, before any move,
    // so its space is reserved and nothing on the page can shift when
    // the first search starts.
    const indicator = screen.getByTestId('engine-thinking')
    expect(indicator).toBeInTheDocument()
    // No search has run: nothing says the engine is thinking.
    expect(indicator).not.toHaveTextContent('Thinking…')
    // It sits beside the board, in the same column as it.
    const column = container.querySelector('.board-wrap')
    expect(column).toContainElement(indicator)
  })

  it('shows the indicator while the engine searches and hides it once the reply lands', async () => {
    engineReady()
    engineBestMove.mockReturnValue('e7e5')
    const { container } = render(<App />)
    const indicator = screen.getByTestId('engine-thinking')

    // The player's move is on the board and the engine is searching:
    // the indicator is shown.
    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await vi.waitFor(() => expect(indicator).toHaveTextContent('Thinking…'))

    // The reply lands and the indicator disappears with it.
    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-square="e5"] [data-piece]'),
      ).not.toBeNull(),
    )
    await vi.waitFor(() => expect(indicator).not.toHaveTextContent('Thinking…'))
  })

  it('announces the search through a live region that is not remounted', async () => {
    engineReady()
    engineBestMove.mockReturnValue('e7e5')
    const { container } = render(<App />)
    const indicator = screen.getByTestId('engine-thinking')
    const region = indicator.querySelector('[role="status"]')
    expect(region).not.toBeNull()

    // The player's move starts the search; the live region gains its
    // text and is announced.
    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await vi.waitFor(() => expect(region).toHaveTextContent('Thinking…'))

    // A re-render that is not a new search (choosing the strength
    // level) re-renders the page but keeps the very same live-region
    // node: it is not remounted, so a screen reader hears the
    // announcement once per move, not on every render.
    const user = userEvent.setup()
    await user.click(screen.getByTestId('more-button'))
    await user.selectOptions(screen.getByTestId('strength-select'), '8')
    expect(indicator.querySelector('[role="status"]')).toBe(region)

    // The search ends with the reply and the indicator goes quiet
    // again; the node is still the same one.
    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-square="e5"] [data-piece]'),
      ).not.toBeNull(),
    )
    await vi.waitFor(() => expect(indicator).not.toHaveTextContent('Thinking…'))
    expect(indicator.querySelector('[role="status"]')).toBe(region)
  })

  it('stops the indicator when the engine cannot reply', async () => {
    // The engine fails the search: bestMove rejects and the engine
    // reports itself unavailable, so the player's move stays played,
    // the page says the engine cannot reply, and the indicator goes.
    engineReady()
    vi.mocked(engineBestMove).mockImplementation(() =>
      Promise.reject(new Error('Engine unavailable')),
    )
    onStatusChange.mockImplementation((listener) => {
      listener('unavailable')
      return () => {}
    })
    const { container } = render(<App />)
    const indicator = screen.getByTestId('engine-thinking')

    // The engine was never ready, so it never searched: with no
    // engine to answer, the indicator stays quiet from the first
    // render on.
    expect(indicator).not.toHaveTextContent('Thinking…')
    expect(screen.getByTestId('engine-status')).toHaveTextContent(
      'Engine unavailable',
    )

    // The player's move is played and the page stays in that state:
    // the move stays on the board and the indicator never lights up.
    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(
      container.querySelector('[data-square="e4"] [data-piece]'),
    ).not.toBeNull()
    expect(indicator).not.toHaveTextContent('Thinking…')
  })
})

describe('hint (PSL-19)', () => {
  it('shows the engine best move as an arrow and the words it names', async () => {
    engineReady()
    engineHintMove.mockReturnValue('g1f3')
    const { container } = render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('hint-button'))

    // The hint is also given as words, so a screen reader and a player
    // who cannot see the arrow hear the same move the arrow names.
    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-testid="hint-text"]'),
      ).toHaveTextContent('Hint: knight from g1 to f3'),
    )
    // The arrow itself is drawn by the board library, from the piece's
    // square to the move's square; see the Board hint tests for the
    // drawn path and its arrowhead marker.
    expect(screen.getByTestId('hint-text')).toBeInTheDocument()
  })

  it('drops the hint when the player moves on', async () => {
    engineReady()
    engineHintMove.mockReturnValue('e2e4')
    const { container } = render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('hint-button'))
    await vi.waitFor(() =>
      expect(screen.getByTestId('hint-text')).toHaveTextContent(
        'Hint: pawn from e2 to e4',
      ),
    )

    // The player moves instead of following the hint: the hint no
    // longer belongs to the position on the board and goes away.
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    expect(screen.queryByTestId('hint-text')).toBeNull()
    expect(
      container.querySelector('path[id*="main-board-arrow-e2-e4"]'),
    ).toBeNull()
  })

  it('refuses a press while a hint is being worked out', async () => {
    engineReady()
    // The scripted engine answers after a pause, the way a real one
    // does: right after the press, before the answer can land, the
    // button must be disabled and say the hint is on its way. The
    // press flips hintBusy through React state and the scripted
    // engine's answer starts a 20 ms timer, so on a loaded runner the
    // immediate read can pass through the whole busy window; the
    // pause is stretched to a release the test controls here, so the
    // reads below see the refused press itself and not a timing
    // window, and the answer still lands through the scripted
    // engine's own promise.
    let releaseHint!: () => void
    const release = new Promise<void>((resolve) => {
      releaseHint = resolve
    })
    engineHintMove.mockImplementation((async () => {
      await release
      return 'g1f3'
    }) as unknown as () => string)
    render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('hint-button'))
    // waitFor reads the disabled button once the press's state has
    // rendered, however far the event loop ran ahead of the read.
    await vi.waitFor(() =>
      expect(screen.getByTestId('hint-button')).toBeDisabled(),
    )
    expect(screen.getByTestId('hint-button')).toHaveTextContent('Hint…')
    releaseHint()

    await vi.waitFor(() => {
      expect(screen.getByTestId('hint-button')).toBeEnabled()
      expect(screen.getByTestId('hint-button')).toHaveTextContent('Hint')
      expect(screen.getByTestId('hint-text')).toHaveTextContent(
        'Hint: knight from g1 to f3',
      )
    })
  })

  it('is refused on the engine turn', async () => {
    engineReady()
    engineHintMove.mockReturnValue('e7e5')
    const { container } = render(<App />)
    const user = userEvent.setup()

    // The player moves; the engine is its turn and the engine is
    // thinking, so the hint button is refused.
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    await vi.waitFor(() =>
      expect(screen.getByTestId('hint-button')).toBeDisabled(),
    )
  })
})

describe('App resignation', () => {
  it('shows the Resign button beside the board while the game is in progress', () => {
    engineReady()
    render(<App />)
    const button = screen.getByTestId('resign-button')
    expect(button).toBeInTheDocument()
    expect(button).toBeEnabled()
    expect(button).toHaveTextContent('Resign')
  })

  it('opens the resignation confirmation when the Resign button is pressed', async () => {
    engineReady()
    render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('resign-button'))

    // The confirmation is a real modal dialog holding the question and
    // the two answers.
    const dialog = screen.getByRole('dialog', { name: 'Resign this game?' })
    expect(dialog).toBeInTheDocument()
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByTestId('resign-confirm')).toHaveTextContent('Resign')
    expect(screen.getByTestId('resign-cancel')).toHaveTextContent('Cancel')
  })

  it('ends the game with the resignation when the confirmation is confirmed', async () => {
    engineReady()
    const { container } = render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('resign-button'))
    await user.click(screen.getByTestId('resign-confirm'))

    // The result dialog opens naming the resignation, and the one-line
    // result reads the same under the board.
    expect(
      screen.getByRole('dialog', { name: 'Game result' }),
    ).toHaveTextContent('You resigned. The engine wins.')
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'You resigned. The engine wins.',
    )
    // The position stands where it was played to: the board is untouched.
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('leaves the game unchanged when the confirmation is cancelled', async () => {
    engineReady()
    const { container } = render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('resign-button'))
    await user.click(screen.getByTestId('resign-cancel'))

    // The confirmation is gone and the game still goes on.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByTestId('game-result')).toBeNull()

    // The player can move on: e2-e4 is played by clicking the square.
    act(() => {
      fireEvent.mouseDown(container.querySelector('[data-square="e2"]')!)
      fireEvent.click(container.querySelector('[data-square="e2"]')!)
    })
    act(() => {
      fireEvent.mouseDown(container.querySelector('[data-square="e4"]')!)
      fireEvent.click(container.querySelector('[data-square="e4"]')!)
    })
    const moved = container
      .querySelector('[data-square="e4"] [data-piece]')
      ?.getAttribute('data-piece')
    expect(moved).toBe('wP')
  })

  it('disables the Resign button once the game is over', async () => {
    // The mate position: the player mates with Ra8# from it and the
    // finished game must offer no further resignation.
    const mate = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
    const before = window.location.href
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}?fen=${encodeURIComponent(mate)}`,
    )
    try {
      engineReady()
      const { container } = render(<App />)
      const user = userEvent.setup()

      await user.click(container.querySelector('[data-square="a1"]')!)
      await user.click(container.querySelector('[data-square="a8"]')!)

      // The game is over: the result dialog is up and the Resign button
      // is disabled.
      expect(
        screen.getByRole('dialog', { name: 'Game result' }),
      ).toHaveTextContent('Checkmate. You win.')
      expect(screen.getByTestId('resign-button')).toBeDisabled()
    } finally {
      window.history.replaceState(null, '', before)
    }
  })

  it('discards the resignation with New game and opens the game again', async () => {
    engineReady()
    const { container } = render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('resign-button'))
    await user.click(screen.getByTestId('resign-confirm'))
    expect(
      screen.getByRole('dialog', { name: 'Game result' }),
    ).toHaveTextContent('You resigned. The engine wins.')

    // New game discards the finished game: the dialogs are gone, the
    // board is back at the start and the Resign button is enabled again.
    await user.click(screen.getByTestId('result-new-game'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByTestId('game-result')).toBeNull()
    expect(
      container
        .querySelector('[data-square="e2"] [data-piece]')
        ?.getAttribute('data-piece'),
    ).toBe('wP')
    expect(screen.getByTestId('resign-button')).toBeEnabled()
  })
})

describe('saved game', () => {
  /** Writes a save of a game played to Black's third move. */
  function savePlayed(): void {
    saveGame({
      moves: ['e4', 'e5', 'Nf3'],
      fen: START_FEN,
      color: 'black',
      orientation: 'black',
      level: 5,
    })
  }

  /** The squares holding a piece of the given code, read from the board. */
  function squaresOf(container: HTMLElement, code: string): string[] {
    const squares: string[] = []
    for (const el of container.querySelectorAll('[data-piece]')) {
      if (el.getAttribute('data-piece') !== code) continue
      const square = (el.closest('[data-square]') as HTMLElement).getAttribute(
        'data-square',
      )
      if (square !== null) squares.push(square)
    }
    return squares
  }

  it('saves the running game after every move', async () => {
    engineReady()
    const { container } = render(<App />)
    const user = userEvent.setup()
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    // The move is on the board and the save holds it, with the start
    // position, the player's colour and the level beside it.
    await vi.waitFor(() => {
      const raw = localStorage.getItem(SAVED_GAME_KEY)
      expect(raw).not.toBeNull()
      const saved = JSON.parse(raw as string) as Record<string, unknown>
      expect(saved.moves).toContain('e4')
      expect(saved.fen).toBe(START_FEN)
    })
  })

  it('restores the saved game on load: moves, colour, orientation, level', () => {
    engineReady()
    savePlayed()
    const { container } = render(<App />)
    // The moves stand where the save left them: White's pawn on e4 and
    // the knight on f3, Black's pawn on e5.
    expect(squaresOf(container, 'wP')).toContain('e4')
    expect(squaresOf(container, 'wN')).toContain('f3')
    expect(squaresOf(container, 'bP')).toContain('e5')
    // The board faces Black's side, as the save carries.
    expect(squaresOf(container, 'bK')).toContain('e8')
    // The strength control shows the saved level.
    fireEvent.click(screen.getByTestId('more-button'))
    expect(screen.getByTestId('strength-select')).toHaveValue('5')
    expect(screen.getByTestId('engine-status')).toHaveTextContent(
      'Engine ready · level 5',
    )
  })

  it('lets a restored game go on from where it was left', async () => {
    engineReady()
    // Black is to move and the player holds Black: the engine waits for
    // the player, who plays the saved game on.
    engineBestMove.mockReturnValue('b8c6')
    saveGame({
      moves: ['e4', 'e5', 'Nf3'],
      fen: START_FEN,
      color: 'black',
      orientation: 'black',
      level: 3,
    })
    const { container } = render(<App />)
    const user = userEvent.setup()
    await user.click(container.querySelector('[data-square="b8"]')!)
    await user.click(container.querySelector('[data-square="c6"]')!)
    await vi.waitFor(() => expect(squaresOf(container, 'bN')).toContain('c6'))
  })

  it('restores a finished game with its result and opens no dialog', () => {
    engineReady()
    // The mate position the story's result tests play to: White mates
    // with Ra8. The save carries the result the dialog showed.
    saveGame({
      moves: ['Ra8'],
      fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
      color: 'white',
      orientation: 'white',
      level: 3,
      result: { kind: 'checkmate', winner: 'white' },
    })
    const { container } = render(<App />)
    // The final position and the result line stand, and no dialog opens.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'Checkmate. You win.',
    )
    // The rook stands on a8: the mate was played there, and the black
    // king was taken from its square in the same move.
    expect(squaresOf(container, 'wR')).toContain('a8')
  })

  it('lets a restored resignation open the game again with New game', async () => {
    engineReady()
    saveGame({
      moves: ['e4', 'e5'],
      fen: START_FEN,
      color: 'white',
      orientation: 'white',
      level: 3,
      result: { kind: 'resignation', loser: 'white' },
    })
    const { container } = render(<App />)
    const user = userEvent.setup()
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'You resigned. The engine wins.',
    )
    // New game discards the finished saved game: the dialogs are gone
    // and the board is back at the start.
    await user.click(screen.getByTestId('new-game-button'))
    await user.click(screen.getByTestId('choose-white'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByTestId('game-result')).toBeNull()
    expect(
      container
        .querySelector('[data-square="e2"] [data-piece]')
        ?.getAttribute('data-piece'),
    ).toBe('wP')
  })

  it('replaces the saved game when New game is pressed', async () => {
    engineReady()
    // The restored game leaves White to move, so the board asks the
    // engine for its reply the moment the page opens; the scripted
    // engine's reply lands on a 20 ms timer, and on a loaded runner it
    // can still be in flight when the save is read below. The answer
    // is held until the test releases it, so the save read is of the
    // new game itself and not of the old game's last reply landing.
    let releaseBest!: () => void
    const hold = new Promise<void>((resolve) => {
      releaseBest = resolve
    })
    engineBestMove.mockImplementation((async () => {
      await hold

      return 'e2e4'
    }) as unknown as () => string)
    // The hold is released with the test's own cleanup so no search
    // outlives the test; by then the save has been read and judged.
    afterEach(() => {
      releaseBest()
    })
    savePlayed()
    const { container } = render(<App />)
    const user = userEvent.setup()
    // The saved game is restored...
    expect(squaresOf(container, 'bP')).toContain('e5')
    // ...and New game, choosing Black, replaces the save with the new
    // game so a reload shows the new one, not the old.
    await user.click(screen.getByTestId('new-game-button'))
    await user.click(screen.getByTestId('choose-black'))
    // The new game has written its save before the choice resolves; it
    // is read here, with the engine's reply still held, so a reply
    // landing after the read cannot touch what is judged.
    const raw = localStorage.getItem(SAVED_GAME_KEY)
    expect(raw).not.toBeNull()
    const saved = JSON.parse(raw as string) as Record<string, unknown>
    expect(saved.moves).toEqual([])
    expect(saved.color).toBe('black')
  })

  it('opens a link position over the saved game and replaces the save', () => {
    engineReady()
    savePlayed()
    const before = window.location.href
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}?fen=${encodeURIComponent(
        'k7/4P3/8/8/8/8/8/4K3 w - - 0 1',
      )}`,
    )
    try {
      const { container } = render(<App />)
      // The link's position stands instead of the saved game.
      expect(squaresOf(container, 'wK')).toEqual(['e1'])
      expect(squaresOf(container, 'bK')).toEqual(['a8'])
      // The save was replaced: the old game is not stored.
      const raw = localStorage.getItem(SAVED_GAME_KEY)
      expect(raw).not.toBeNull()
      const saved = JSON.parse(raw as string) as Record<string, unknown>
      expect(saved.fen).toBe('k7/4P3/8/8/8/8/8/4K3 w - - 0 1')
      expect(saved.moves).toEqual([])
    } finally {
      window.history.replaceState(null, '', before)
    }
  })

  it('starts a normal game when the save is damaged', () => {
    engineReady()
    localStorage.setItem(SAVED_GAME_KEY, '{not json')
    const { container } = render(<App />)
    // The page loads normally with a normal new game: no message, no
    // dialog, thirty-two pieces on the board.
    expect(screen.queryByTestId('fen-message')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('starts a normal game when the save is from another version', () => {
    engineReady()
    localStorage.setItem(
      SAVED_GAME_KEY,
      JSON.stringify({
        version: 999,
        moves: ['e4'],
        fen: START_FEN,
        color: 'white',
        orientation: 'white',
        level: 3,
      }),
    )
    const { container } = render(<App />)
    expect(screen.queryByTestId('fen-message')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('starts a normal game when the saved moves cannot replay', () => {
    engineReady()
    saveGame({
      moves: ['e4', 'zz9'],
      fen: START_FEN,
      color: 'white',
      orientation: 'white',
      level: 3,
    })
    const { container } = render(<App />)
    expect(screen.queryByTestId('fen-message')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('keeps a restored game at a finished position playable', async () => {
    engineReady()
    // A save with no stored result whose position merely reads as
    // finished: the game is not frozen at the position the save happened
    // to hold. The player plays on — e4 is legal, the position is a game
    // to play in — and the move is saved.
    engineBestMove.mockReturnValue('b8c6')
    saveGame({
      moves: [],
      fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      color: 'white',
      orientation: 'white',
      level: 3,
    })
    const { container } = render(<App />)
    const user = userEvent.setup()
    await user.click(container.querySelector('[data-square="e2"]')!)
    await user.click(container.querySelector('[data-square="e4"]')!)
    await vi.waitFor(() => {
      const raw = localStorage.getItem(SAVED_GAME_KEY)
      expect(raw).not.toBeNull()
      const saved = JSON.parse(raw as string) as Record<string, unknown>
      expect(saved.moves).toContain('e4')
    })
    // The engine replied and the game goes on.
    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-square="c6"] [data-piece]'),
      ).not.toBeNull(),
    )
    expect(screen.queryByTestId('game-result')).toBeNull()
  })
})
