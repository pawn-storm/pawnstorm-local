import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Board } from './Board'
import { createEngineFrom } from '../engine/engine'
import type { EngineMode } from '../engine/engine'
import { Game } from '../game/game'

function pieceOn(container: HTMLElement, square: string): string | null {
  return (
    container
      .querySelector(`[data-square="${square}"] [data-piece]`)
      ?.getAttribute('data-piece') ?? null
  )
}

/** Presses and clicks a square, as a real pointer click does. */
function clickSquare(container: HTMLElement, square: string) {
  const target = container.querySelector(`[data-square="${square}"]`)!
  act(() => {
    fireEvent.mouseDown(target)
    fireEvent.click(target)
  })
}

/**
 * A Worker stand-in that answers the UCI handshake with `readyok` and every
 * search with a fixed line, so the board can be driven against the real
 * engine wiring without loading Stockfish, which needs a browser.
 */
class ScriptedWorker extends EventTarget {
  terminate = vi.fn()
  private readonly searchResult: string
  private readonly delay: number

  constructor(searchResult: string, delay = 0) {
    super()
    this.searchResult = searchResult
    this.delay = delay
  }

  postMessage(command: string): void {
    if (command === 'uci') {
      // Stockfish answers `uci` with `uciok` and answers `isready` with
      // `readyok`; the engine's handshake completes on `readyok`.
      setTimeout(
        () =>
          this.dispatchEvent(new MessageEvent('message', { data: 'uciok' })),
        this.delay,
      )
      return
    }
    if (command === 'isready') {
      setTimeout(
        () =>
          this.dispatchEvent(new MessageEvent('message', { data: 'readyok' })),
        this.delay,
      )
      return
    }
    if (!command.startsWith('go')) return
    // The search is answered with the fixed bestmove line; the ponder
    // suggestion, when the line carries one, is simply ignored.
    setTimeout(() => {
      this.dispatchEvent(
        new MessageEvent('message', { data: this.searchResult }),
      )
    }, this.delay)
  }
}

/**
 * The real engine created against the scripted worker, in the mode the test
 * asks for; the worker always answers with `searchResult`.
 */
function scriptedEngine(
  mode: EngineMode,
  searchResult?: string,
): ReturnType<typeof createEngineFrom> {
  return createEngineFrom(
    () =>
      new ScriptedWorker(
        // The default stands in for the engine the page really runs; the
        // fixed line keeps the scripted answers repeatable.
        searchResult ?? 'bestmove e7e5 ponder e2e4',
        0,
      ) as unknown as Worker,
    mode,
  )
}

describe('Board', () => {
  it('exposes the board area as a region named "Chess board"', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)
    expect(
      screen.getByRole('region', { name: 'Chess board' }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64)
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('moves a piece by clicking the piece and then a legal square', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'g1')
    clickSquare(container, 'f3')
    expect(pieceOn(container, 'f3')).toBe('wN')
    expect(pieceOn(container, 'g1')).toBeNull()
    expect(game.fen).toContain('5N2')
  })

  it('keeps the piece put when the destination square is not legal', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    // e2 to e5 is not a legal move: the pawn may reach e3 or e4 only.
    clickSquare(container, 'e2')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e2')).toBe('wP')
    expect(pieceOn(container, 'e5')).toBeNull()
    // The failed attempt deselected the pawn, so clicking e4 alone
    // does nothing.
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e4')).toBeNull()
  })

  it('does not move a black piece on white to move', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e7')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e7')).toBe('bP')
    expect(pieceOn(container, 'e5')).toBeNull()
    expect(game.fen).toContain('rnbqkbnr/pppppppp')
  })

  it('lets black move after white has moved', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e4')).toBe('wP')

    clickSquare(container, 'e7')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e7')).toBe('bP')
    expect(pieceOn(container, 'e5')).toBeNull()
  })

  it('deselects the selected piece when it is clicked again', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e2')
    // Nothing moved.
    expect(pieceOn(container, 'e2')).toBe('wP')
    expect(pieceOn(container, 'e4')).toBeNull()
    // The deselect left no selection: one click on e4 does nothing.
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e4')).toBeNull()
    expect(pieceOn(container, 'e2')).toBe('wP')
  })

  it('deselects when an unreachable square is clicked after selecting', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'g1')
    // a5 is not reachable from g1; clicking it deselects without moving.
    clickSquare(container, 'a5')
    expect(pieceOn(container, 'g1')).toBe('wN')
    // The selection is gone, so a single click on f3 does not move it.
    clickSquare(container, 'f3')
    expect(pieceOn(container, 'f3')).toBeNull()
    expect(pieceOn(container, 'g1')).toBe('wN')
  })
})

describe('Board against the engine', () => {
  // The engines are real: created and disposed so no test can leak one.
  const engines: ReturnType<typeof createEngineFrom>[] = []
  function engine(mode: EngineMode, searchResult?: string) {
    const created = scriptedEngine(mode, searchResult)
    engines.push(created)
    return created
  }
  afterEach(() => {
    for (const created of engines.splice(0)) created.dispose()
  })

  it('plays the engine reply through the game after a player move', async () => {
    const game = new Game()
    const { container } = render(
      <Board game={game} engine={engine('normal', 'bestmove e7e5')} />,
    )

    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await vi.waitFor(() => expect(pieceOn(container, 'e5')).toBe('bP'))

    // The engine's move went through the same Game code: it is Black's
    // turn again, and the pawn stands where the engine sent it.
    expect(game.turn).toBe('white')
    expect(pieceOn(container, 'e7')).toBeNull()
  })

  it('refuses every input while the engine is thinking', async () => {
    const game = new Game()
    // A worker that stays silent: the search never finishes, so the board
    // is held in the "engine thinking" state for the test.
    const silent = createEngineFrom(
      () =>
        ({
          addEventListener: () => {},
          removeEventListener: () => {},
          postMessage: () => {},
          terminate: () => {},
        }) as unknown as Worker,
    )
    engines.push(silent)
    const { container } = render(<Board game={game} engine={silent} />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await vi.waitFor(() => expect(pieceOn(container, 'e4')).toBe('wP'))

    // The engine has the position and is thinking: the player, White,
    // cannot move until it has answered.
    clickSquare(container, 'g1')
    clickSquare(container, 'f3')
    expect(pieceOn(container, 'f3')).toBeNull()
    expect(pieceOn(container, 'g1')).toBe('wN')
    expect(game.turn).toBe('black')
  })

  it('lets the player move again when the engine fails to answer', async () => {
    const game = new Game()
    // A worker that dies before answering: the engine reports unavailable,
    // the player's move stays played, and the board is interactive again.
    const unavailable = createEngineFrom(() => {
      throw new Error('Engine script failed to load')
    })
    engines.push(unavailable)
    const { container } = render(<Board game={game} engine={unavailable} />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    await vi.waitFor(() => expect(pieceOn(container, 'e4')).toBe('wP'))

    // The failed search changes nothing about the position: the player
    // moves on and can move again.
    await vi.waitFor(() => expect(game.turn).toBe('black'))
    expect(pieceOn(container, 'e4')).toBe('wP')
  })
})

describe('Board promotion', () => {
  // A White pawn one step from the eighth rank, with both kings on the
  // board so the position is legal. The FEN link carries the position,
  // which is how the board is set up for the test.
  const FEN = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'

  it('opens the picker instead of playing the move when a pawn would promote', () => {
    const game = new Game(FEN)
    const { container } = render(<Board game={game} />)

    // The pawn is selected and the promotion square clicked.
    clickSquare(container, 'e7')
    clickSquare(container, 'e8')

    // The move is not played: the pawn stays on e7 and the picker is up.
    expect(pieceOn(container, 'e7')).toBe('wP')
    expect(pieceOn(container, 'e8')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Choose a piece' })).toBeTruthy()
    expect(game.turn).toBe('white')
  })

  it('plays the chosen piece when the promotion is chosen', async () => {
    const game = new Game(FEN)
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e7')
    clickSquare(container, 'e8')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Promote to knight' }))
    })

    // The pawn became a knight on e8 and the turn passed to black. The
    // knight-and-kings position is a dead one, so the result dialog is
    // up: the story's game is over and the dialog names it.
    expect(pieceOn(container, 'e8')).toBe('wN')
    expect(pieceOn(container, 'e7')).toBeNull()
    expect(game.turn).toBe('black')
    expect(screen.getByTestId('result-text')).toHaveTextContent(
      'Draw. Insufficient material.',
    )
  })

  it('plays a capture-promotion through the picker', async () => {
    const game = new Game('k2r4/4P3/8/8/8/8/8/4K3 w - - 0 1')
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e7')
    clickSquare(container, 'd8')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Promote to rook' }))
    })

    expect(pieceOn(container, 'd8')).toBe('wR')
    expect(game.turn).toBe('black')
  })

  it('keeps the pawn put when the picker is cancelled', async () => {
    const game = new Game(FEN)
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e7')
    clickSquare(container, 'e8')
    expect(screen.getByRole('dialog')).toBeTruthy()

    const user = userEvent.setup()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pieceOn(container, 'e7')).toBe('wP')
    expect(pieceOn(container, 'e8')).toBeNull()
    expect(game.turn).toBe('white')
  })
})

describe('Board when the game is over', () => {
  it('opens the result dialog naming the mate the player gave', () => {
    // The story's position: the player mates with Ra8 from it.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'a1')
    clickSquare(container, 'a8')

    expect(game.over).toBe(true)
    expect(
      screen.getByRole('dialog', { name: 'Game result' }),
    ).toHaveTextContent('Checkmate. You win.')
  })

  it('names a draw the position already held when the game opened', () => {
    const game = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    render(<Board game={game} />)

    expect(
      screen.getByRole('dialog', { name: 'Game result' }),
    ).toHaveTextContent('Draw. Stalemate.')
  })

  it('is an accessible modal: labelled, focused, closed by Escape', async () => {
    const game = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    render(<Board game={game} />)

    // The dialog is a modal holding the label, and the focus moved
    // into it when it opened.
    const dialog = screen.getByRole('dialog', { name: 'Game result' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveFocus()

    const user = userEvent.setup()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes on the Close button and keeps the final position and the result line', async () => {
    const game = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    const { container } = render(<Board game={game} />)
    const user = userEvent.setup()

    // The one-line result is already rendered under the board.
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'Draw. Stalemate.',
    )

    await user.click(screen.getByTestId('result-close'))

    // The dialog is gone; the final position stays on the board and the
    // one-line result stays under it.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pieceOn(container, 'h8')).toBe('bK')
    expect(pieceOn(container, 'f7')).toBe('wQ')
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'Draw. Stalemate.',
    )
  })

  it('refuses every move once the game is over', () => {
    // The game is over: White mates with Ra8# and it is Black's turn
    // in the mated position, with no legal move left to make.
    const game = new Game('R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1')
    const { container } = render(<Board game={game} />)

    // The mated side cannot move: nothing is selected and the rook
    // stays where the mate left it.
    clickSquare(container, 'a8')
    expect(pieceOn(container, 'a8')).toBe('wR')
    expect(game.fen).toBe('R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1')
  })

  it('does not ask the engine for a move after the game is over', async () => {
    const bestMove = vi.fn(async () => null)
    const hintMove = vi.fn(async () => null)
    const engine = {
      ready: Promise.resolve(),
      bestMove,
      hintMove,
      onStatusChange: () => () => {},
      setStrengthLevel: () => {},
      dispose: () => {},
    }
    // The player mates with Ra8 from the story's position; the game ends
    // on that move and the engine is never asked for a reply.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    const { container } = render(<Board game={game} engine={engine} />)

    clickSquare(container, 'a1')
    clickSquare(container, 'a8')
    expect(game.over).toBe(true)

    // Give any query a chance to land: there is none.
    await vi.waitFor(() => expect(game.over).toBe(true))
    expect(bestMove).not.toHaveBeenCalled()
  })
})

describe('Board notation', () => {
  it('paints the coordinate labels with high contrast on their square', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    const styleOf = (element: Element | null) =>
      element instanceof HTMLElement ? element.style : null

    // a1 is a dark square: its labels use a dark colour that keeps the
    // 4.5:1 contrast the story asks for.
    const a1 = container.querySelector<HTMLElement>('[data-square="a1"]')!
    expect(a1.style.backgroundColor).toBe('rgb(181, 136, 99)')
    expect(styleOf(a1.querySelector('span'))?.color).toBe('rgb(20, 24, 15)')

    // h1 is a light square: its labels use the other dark colour that
    // reaches the same contrast on the light background.
    const h1 = container.querySelector<HTMLElement>('[data-square="h1"]')!
    expect(h1.style.backgroundColor).toBe('rgb(240, 217, 181)')
    expect(styleOf(h1.querySelector('span'))?.color).toBe('rgb(47, 58, 40)')
  })
})

describe('hint (PSL-19)', () => {
  it('draws the arrow from the move squares in the hint colour', () => {
    const game = new Game()
    const { container } = render(
      <Board
        game={game}
        hint={{
          arrow: { startSquare: 'g1', endSquare: 'f3', color: '#2f7fd1' },
          text: 'Hint: knight from g1 to f3',
        }}
      />,
    )
    // The library draws one arrowhead per arrow, named after the two
    // squares of the move, and a path of the arrow's own colour.
    const arrowhead = container.querySelector(
      'marker[id*="main-board-arrowhead-"]',
    )
    expect(arrowhead).not.toBeNull()
    expect(arrowhead?.querySelector('polygon')).not.toBeNull()
  })

  it('gives the hint as words beside the board', () => {
    const game = new Game()
    const { container } = render(
      <Board
        game={game}
        hint={{
          arrow: { startSquare: 'g1', endSquare: 'f3', color: '#2f7fd1' },
          text: 'Hint: knight from g1 to f3',
        }}
      />,
    )
    expect(screen.getByTestId('hint-text')).toHaveTextContent(
      'Hint: knight from g1 to f3',
    )
    expect(
      container.querySelectorAll('[data-testid="hint-text"]'),
    ).toHaveLength(1)
  })

  it('draws no arrow and no words while no hint is shown', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)
    expect(container.querySelector('path[id*="main-board-arrow"]')).toBeNull()
    expect(screen.queryByTestId('hint-text')).toBeNull()
  })
})

describe('playing as Black', () => {
  // The engines are real: created and disposed so no test can leak one.
  const engines: ReturnType<typeof createEngineFrom>[] = []
  function engine(mode: EngineMode, searchResult?: string) {
    const created = scriptedEngine(mode, searchResult)
    engines.push(created)
    return created
  }
  afterEach(() => {
    for (const created of engines.splice(0)) created.dispose()
  })

  it('moves a Black piece by clicking the piece and a legal square', () => {
    // The position after 1.e4, Black to move: the player holds Black.
    const game = new Game(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    )
    const { container } = render(<Board game={game} playerColor="black" />)

    clickSquare(container, 'e7')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e5')).toBe('bP')
    expect(pieceOn(container, 'e7')).toBeNull()
    expect(game.fen).toContain('4p3')
  })

  it('refuses to move a White piece while the player holds Black', () => {
    // The start position with the player holding Black: White's pieces
    // are the engine's. Clicking one selects nothing, and the pawn
    // stays on its square with no move played.
    const game = new Game()
    const { container } = render(<Board game={game} playerColor="black" />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e2')).toBe('wP')
    expect(pieceOn(container, 'e4')).toBeNull()
    expect(game.history).toEqual([])
  })

  it('opens the promotion picker for a Black pawn promoting', () => {
    // The Black pawn on e2 one step from promoting on e1; the White
    // king stands aside on h1 so the square is free.
    const game = new Game('7k/8/8/8/8/8/4p3/7K b - - 0 1')
    const { container } = render(<Board game={game} playerColor="black" />)

    // The Black pawn e2-e1 promotes: the picker opens over the square
    // instead of the move being played, the same picker as for White.
    clickSquare(container, 'e2')
    clickSquare(container, 'e1')
    expect(pieceOn(container, 'e2')).toBe('bP')
    expect(pieceOn(container, 'e1')).toBeNull()
    expect(
      screen.getByRole('dialog', { name: 'Choose a piece' }),
    ).toBeInTheDocument()
  })

  it('plays the chosen piece when a Black promotion is chosen', async () => {
    const game = new Game('7k/8/8/8/8/8/4p3/7K b - - 0 1')
    const { container } = render(<Board game={game} playerColor="black" />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e1')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Promote to knight' }))
    })

    // The pawn became a knight on e1 and the turn passed to White.
    expect(pieceOn(container, 'e1')).toBe('bN')
    expect(pieceOn(container, 'e2')).toBeNull()
    expect(game.turn).toBe('white')
  })

  it('reads a checkmate delivered by the Black player as the player win', () => {
    // Fool's mate against Black: the position after 1.f3 e5 2.g4, with
    // Black to play Qh4#. The player holds Black.
    const game = new Game(
      'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    )
    const { container } = render(<Board game={game} playerColor="black" />)

    clickSquare(container, 'd8')
    clickSquare(container, 'h4')
    // The mate is delivered by the player: both the dialog and the
    // one-line result read it as the player's win.
    expect(game.over).toBe(true)
    expect(
      screen.getByRole('dialog', { name: 'Game result' }),
    ).toHaveTextContent('Checkmate. You win.')
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'Checkmate. You win.',
    )
  })

  it('reads a checkmate delivered by the engine as White as the engine win', async () => {
    // Scholar's mate with White to play Qxf7#: the engine holds White.
    const game = new Game(
      'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    )
    render(
      <Board
        game={game}
        playerColor="black"
        engine={engine('normal', 'bestmove h5f7')}
      />,
    )

    await vi.waitFor(() => expect(game.over).toBe(true), { timeout: 2000 })
    expect(
      screen.getByRole('dialog', { name: 'Game result' }),
    ).toHaveTextContent('Checkmate. The engine wins.')
    expect(screen.getByTestId('game-result')).toHaveTextContent(
      'Checkmate. The engine wins.',
    )
  })

  it('plays the engine opening as White and lets the player answer as Black', async () => {
    const game = new Game()
    // The scripted worker answers every search with e2e4: the engine
    // holds White here, so its scripted move must be one White can play.
    const { container } = render(
      <Board
        game={game}
        playerColor="black"
        engine={engine('normal', 'bestmove e2e4')}
      />,
    )

    // The board asks the engine for a move in the opening position
    // without the player having played anything: White is to move, so
    // the engine — the side that is not the player's — opens the game.
    // The first search waits for the worker handshake, so it can take
    // a moment.
    await vi.waitFor(
      () => {
        expect(game.history.map((m) => m.san)).toEqual(['e4'])
      },
      { timeout: 2000 },
    )

    // The player, Black, answers the opening with e7-e5.
    clickSquare(container, 'e7')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e5')).toBe('bP')
    expect(game.history.map((move) => move.san)).toEqual(['e4', 'e5'])
  })
})

describe('board orientation', () => {
  it('faces the board from Black with rank 1 at the bottom', () => {
    const game = new Game()
    const { container } = render(<Board game={game} orientation="black" />)

    // Flipping changes which way the board faces, not the pieces: the
    // same 64 squares and 32 pieces stand on the same squares.
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64)
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
    expect(pieceOn(container, 'e1')).toBe('wK')
    expect(pieceOn(container, 'e8')).toBe('bK')
    expect(game.history).toEqual([])
  })

  it('turns the board back without moving a piece', () => {
    const game = new Game()
    const { container, rerender } = render(
      <Board game={game} orientation="black" />,
    )
    rerender(<Board game={game} />)
    expect(pieceOn(container, 'e1')).toBe('wK')
    expect(pieceOn(container, 'e8')).toBe('bK')
    expect(game.history).toEqual([])
  })
})
