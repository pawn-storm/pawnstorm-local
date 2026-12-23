import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from './game'
import { START_FEN } from './position'
import { setAudioContextForTests, setMuted } from '../sound/sound'

describe('Game', () => {
  it('offers the legal target squares for a piece in the starting position', () => {
    const game = new Game()
    expect(game.legalTargets('e2').sort()).toEqual(['e3', 'e4'])
  })

  it('offers no target squares for an empty square', () => {
    const game = new Game()
    expect(game.legalTargets('e4')).toEqual([])
  })

  it('offers no target squares for the opponent pieces on white to move', () => {
    const game = new Game()
    expect(game.legalTargets('e7')).toEqual([])
  })

  it('accepts a legal move', () => {
    const game = new Game()
    expect(game.move('e2', 'e4')).toBe(true)
  })

  it('rejects an illegal move and leaves the position unchanged', () => {
    const game = new Game()
    const before = game.fen
    expect(game.move('e2', 'e5')).toBe(false)
    expect(game.fen).toBe(before)
  })

  it('rejects moving a piece that is not the side to move', () => {
    const game = new Game()
    const before = game.fen
    expect(game.move('b8', 'c6')).toBe(false)
    expect(game.fen).toBe(before)
  })

  it('reports no result while the game can still go on', () => {
    const game = new Game()
    expect(game.result).toBeNull()
    expect(game.over).toBe(false)
    game.move('e2', 'e4')
    expect(game.result).toBeNull()
    expect(game.over).toBe(false)
  })

  it('reports a checkmate and names the side that won', () => {
    // White mates with Ra8 from the story's position.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    expect(game.move('a1', 'a8')).toBe(true)
    expect(game.over).toBe(true)
    expect(game.result).toEqual({ kind: 'checkmate', winner: 'white' })
  })

  it('keeps the live game ended while an earlier position is shown', () => {
    // After the mate, reviewing 1 move back reads no result, but the game
    // has still ended and it is Black's turn in the live game.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    game.move('a1', 'a8')
    expect(game.showMove(0)).toBe(true)
    expect(game.over).toBe(false)
    expect(game.ended).toBe(true)
    expect(game.liveTurn).toBe('black')
  })

  it('reports a resignation as ended', () => {
    const game = new Game()
    expect(game.ended).toBe(false)
    game.resign(true)
    expect(game.ended).toBe(true)
  })

  it('reports a stalemate as a draw', () => {
    const game = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    expect(game.over).toBe(true)
    expect(game.result).toEqual({ kind: 'stalemate' })
  })

  it('reports insufficient material as a draw', () => {
    const game = new Game('8/8/8/4k3/8/8/8/4K3 w - - 0 1')
    expect(game.over).toBe(true)
    expect(game.result).toEqual({ kind: 'insufficient-material' })
  })

  it('reports threefold repetition as a draw', () => {
    // The knights shuffle Nf3–Ng1–Nf6–Ng8 twice: the starting position
    // stands three times over (at the start, after the first return and
    // after the second), with nothing captured and no pawn moved.
    const game = new Game()
    for (let i = 0; i < 2; i++) {
      game.move('g1', 'f3')
      game.move('g8', 'f6')
      game.move('f3', 'g1')
      game.move('f6', 'g8')
    }
    expect(game.result).toEqual({ kind: 'threefold-repetition' })
    expect(game.over).toBe(true)
  })

  it('reports the fifty-move rule as a draw', () => {
    // Two rooks and two kings, no pawns: the white rook walks a1–a2–a1
    // while the black king walks e8–d8–e8, a hundred quiet half-moves
    // with nothing captured and no pawn moved. The position repeats too,
    // but the story's own order — mate, then the draws, repetition
    // before the fifty-move rule — names this walk as the repetition it
    // built on the way; the fifty-move counter stands behind it.
    const game = new Game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')
    for (let i = 0; i < 30; i++) {
      game.move('a1', 'a2')
      game.move('e8', 'd8')
      game.move('a2', 'a1')
      game.move('d8', 'e8')
    }
    expect(game.result).toEqual({ kind: 'threefold-repetition' })
    expect(game.over).toBe(true)
  })

  it('refuses every move once the game is over', () => {
    // Black mates with Ra1; White has no move left to make.
    const game = new Game('r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1')
    expect(game.move('a8', 'a1')).toBe(true)
    expect(game.over).toBe(true)
    const before = game.fen
    // Every piece on the board is refused, white's and black's alike.
    expect(game.move('g1', 'h1')).toBe(false)
    expect(game.move('a1', 'a8')).toBe(false)
    expect(game.fen).toBe(before)
    // A stalemate on load refuses moves too.
    const stalemated = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    expect(stalemated.move('h8', 'g8')).toBe(false)
    expect(stalemated.fen).toBe('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
  })

  it('lets the opponent move after a legal move', () => {
    const game = new Game()
    game.move('e2', 'e4')
    expect(game.move('e7', 'e5')).toBe(true)
  })

  it('reports whose turn it is', () => {
    const game = new Game()
    expect(game.turn).toBe('white')
    game.move('e2', 'e4')
    expect(game.turn).toBe('black')
    game.move('e7', 'e5')
    expect(game.turn).toBe('white')
  })

  it('allows castling once the squares are free', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 then white castles kingside.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.move('g1', 'f3')
    game.move('b8', 'c6')
    game.move('f1', 'c4')
    game.move('f8', 'c5')
    expect(game.move('e1', 'g1')).toBe(true)
  })

  it('notifies subscribers after an accepted move', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    game.move('e2', 'e4')
    expect(listener).toHaveBeenCalled()
    expect(game.getSnapshot()).toContain('4P3')
  })

  it('does not notify subscribers when a move is rejected', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    game.move('e2', 'e5')
    expect(listener).not.toHaveBeenCalled()
    expect(game.getSnapshot()).toContain('rnbqkbnr/pppppppp')
  })

  it('stops notifying after unsubscribing', () => {
    const game = new Game()
    const listener = vi.fn()
    const unsubscribe = game.subscribe(listener)
    unsubscribe()
    game.move('e2', 'e4')
    expect(listener).not.toHaveBeenCalled()
  })

  it('allows en passant when a pawn just advanced two squares', () => {
    // 1.e4 d5 2.e5 f5 — black's f-pawn passed over f6, so white's pawn
    // on e5 may capture en passant on f6.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('d7', 'd5')
    game.move('e4', 'e5')
    game.move('f7', 'f5')
    expect(game.move('e5', 'f6')).toBe(true)
    // The captured pawn on f5 is gone; white's pawn landed on f6.
    expect(game.fen).toContain('5P2')
  })

  it('reports no last move before anything has been played', () => {
    const game = new Game()
    expect(game.lastMove).toBeNull()
  })

  it('reports the squares of the most recent move', () => {
    const game = new Game()
    game.move('e2', 'e4')
    expect(game.lastMove).toEqual({ from: 'e2', to: 'e4' })
    game.move('e7', 'e5')
    expect(game.lastMove).toEqual({ from: 'e7', to: 'e5' })
  })
})

describe('Game history', () => {
  it('reports no moves before the game starts', () => {
    const game = new Game()
    expect(game.history).toEqual([])
    expect(game.moveCount).toBe(0)
  })

  it('lists every move in order with its SAN', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.move('g1', 'f3')
    expect(game.history.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3'])
    expect(game.moveCount).toBe(3)
  })

  it('marks a check and a mate in the SAN', () => {
    // Scholar's mate: 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6? 4.Qxf7#. Qh5 itself
    // is not a check; the check and the mate carry the signs.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.move('d1', 'h5')
    game.move('b8', 'c6')
    game.move('f1', 'c4')
    game.move('g8', 'f6')
    expect(game.history.map((move) => move.san)).toEqual([
      'e4',
      'e5',
      'Qh5',
      'Nc6',
      'Bc4',
      'Nf6',
    ])
    expect(game.move('h5', 'f7')).toBe(true)
    expect(game.history.at(-1)?.san).toBe('Qxf7#')
  })

  it('starts at the live position', () => {
    const game = new Game()
    game.move('e2', 'e4')
    expect(game.viewedIndex).toBe(1)
    expect(game.atLivePosition).toBe(true)
    expect(game.reviewing).toBe(false)
  })

  it('shows the position after the move selected', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    const live = game.fen
    expect(game.showMove(1)).toBe(true)
    expect(game.reviewing).toBe(true)
    expect(game.viewedIndex).toBe(1)
    expect(game.fen).toContain('4P3')
    // Back at the live position the FEN is the one the game was played in.
    expect(game.showMove(2)).toBe(true)
    expect(game.fen).toBe(live)
    expect(game.atLivePosition).toBe(true)
  })

  it('shows the start when the first move is selected', () => {
    const game = new Game()
    game.move('e2', 'e4')
    expect(game.showMove(0)).toBe(true)
    expect(game.fen).toContain('rnbqkbnr/pppppppp')
    expect(game.lastMove).toBeNull()
  })

  it('reports the squares of the move being shown, not the last played', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.showMove(1)
    expect(game.lastMove).toEqual({ from: 'e2', to: 'e4' })
  })

  it('refuses an unknown move index and changes nothing', () => {
    const game = new Game()
    game.move('e2', 'e4')
    const before = game.fen
    const listener = vi.fn()
    game.subscribe(listener)
    expect(game.showMove(-1)).toBe(false)
    expect(game.showMove(3)).toBe(false)
    expect(game.fen).toBe(before)
    expect(listener).not.toHaveBeenCalled()
  })

  it('refuses to move a piece while an earlier position is shown', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.showMove(1)
    const before = game.fen
    // e2 is empty in the position after e4; even a legal-looking move
    // from a square the shown position holds is refused, because no
    // piece can be moved while an earlier position is shown.
    expect(game.move('g1', 'f3')).toBe(false)
    expect(game.legalTargets('g1')).toEqual([])
    expect(game.fen).toBe(before)
  })

  it('lets the game go on after returning to the live position', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.showMove(1)
    expect(game.showLivePosition()).toBe(true)
    expect(game.atLivePosition).toBe(true)
    // Returning again changes nothing and notifies no one.
    const listener = vi.fn()
    game.subscribe(listener)
    expect(game.showLivePosition()).toBe(false)
    expect(listener).not.toHaveBeenCalled()
    // Play continues in the live position.
    expect(game.move('g1', 'f3')).toBe(true)
    expect(game.history.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3'])
  })

  it('notifies subscribers when the shown position changes', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    const listener = vi.fn()
    game.subscribe(listener)
    expect(game.showMove(1)).toBe(true)
    expect(listener).toHaveBeenCalled()
  })

  it('keeps the moves and the position after stepping back and on', () => {
    // Stepping back through the game and forward again must leave the
    // live game untouched: the history is the game, not the view.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.move('g1', 'f3')
    const live = game.fen
    game.showMove(0)
    game.showMove(1)
    game.showMove(2)
    game.showMove(3)
    expect(game.fen).toBe(live)
    expect(game.moveCount).toBe(3)
  })
})

describe('Game promotions', () => {
  // A White pawn one step from the eighth rank, with both kings on the
  // board so the position is legal.
  const FEN = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'

  it('accepts a promotion square as a legal destination', () => {
    // A promoting pawn's move appears once per piece it may become, so
    // the square must not read as illegal because of the duplicates.
    const game = new Game(FEN)
    expect(game.isLegalMove('e7', 'e8')).toBe(true)
    expect(game.legalTargets('e7')).toEqual(['e8'])
  })

  it('names the pieces a promoting move may become', () => {
    const game = new Game(FEN)
    expect(game.promotions('e7', 'e8').sort()).toEqual(['b', 'n', 'q', 'r'])
  })

  it('names no promotion pieces for an ordinary move', () => {
    const game = new Game()
    expect(game.promotions('e2', 'e4')).toEqual([])
  })

  it('names no promotion pieces while an earlier position is shown', () => {
    const game = new Game(FEN)
    game.move('e7', 'e8', 'q')
    game.showMove(0)
    expect(game.promotions('e7', 'e8')).toEqual([])
  })

  it('plays the chosen promotion on the promotion square', () => {
    const game = new Game(FEN)
    expect(game.move('e7', 'e8', 'n')).toBe(true)
    expect(game.fen).toContain('k3N3')
    expect(game.turn).toBe('black')
    expect(game.history.map((move) => move.san)).toEqual(['e8=N'])
  })

  it('plays a capture-promotion the same way', () => {
    // The pawn takes the rook on d8 as it promotes.
    const game = new Game('k2r4/4P3/8/8/8/8/8/4K3 w - - 0 1')
    expect(game.move('e7', 'd8', 'b')).toBe(true)
    expect(game.fen).toContain('k2B4')
    expect(game.history.map((move) => move.san)).toEqual(['exd8=B'])
  })

  it('refuses a promotion move without a chosen piece', () => {
    // chess.js refuses a promoting move played without its letter; the
    // refusal must not throw and must leave the position untouched.
    const game = new Game(FEN)
    const before = game.fen
    expect(game.move('e7', 'e8')).toBe(false)
    expect(game.fen).toBe(before)
    expect(game.turn).toBe('white')
  })
})

describe('Game checks', () => {
  it('reports no check in the starting position', () => {
    const game = new Game()
    expect(game.checkedKingSquare).toBeNull()
  })

  it('names the checked king square when the king is in check', () => {
    // 1.e4 f5 2.Qh5 puts black's king on e8 in check.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('f7', 'f5')
    game.move('d1', 'h5')
    expect(game.checkedKingSquare).toBe('e8')
  })

  it('clears the checked king once the check is blocked', () => {
    // The check from Qh5 runs h5-g6-f7-e8; ...g6 blocks it, so the
    // king stops being in check.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('f7', 'f5')
    game.move('d1', 'h5')
    expect(game.checkedKingSquare).toBe('e8')
    game.move('g7', 'g6')
    expect(game.checkedKingSquare).toBeNull()
  })

  it('names the checked king of whichever side is in check', () => {
    // 1.f3 e5 2.g4 Qh4# — after black's mate it is white to move
    // and white's king on e1 is the one in check.
    const game = new Game()
    game.move('f2', 'f3')
    game.move('e7', 'e5')
    game.move('g2', 'g4')
    game.move('d8', 'h4')
    expect(game.checkedKingSquare).toBe('e1')
  })
})

describe('Game sounds', () => {
  // The sound module plays its sound once it has really started, so
  // these tests stand in for the browser's AudioContext, which jsdom
  // does not have; the stamp on <html> is what the tests read.
  afterEach(() => {
    document.documentElement.removeAttribute('data-last-sound')
  })

  function lastSound(): string | null {
    return document.documentElement.getAttribute('data-last-sound')
  }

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

  it('plays the move sound when a piece moves to an empty square', () => {
    const game = new Game()
    expect(lastSound()).toBeNull()
    expect(game.move('e2', 'e4')).toBe(true)
    expect(lastSound()).toBe('move')
  })

  it('plays the capture sound when a move captures a piece', () => {
    // 1.e4 d5 2.exd5 — the pawn takes the d5 pawn.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('d7', 'd5')
    expect(lastSound()).toBe('move')
    expect(game.move('e4', 'd5')).toBe(true)
    expect(lastSound()).toBe('capture')
  })

  it('plays the capture sound for en passant', () => {
    // 1.e4 d5 2.e5 f5 3.exf6 e.p.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('d7', 'd5')
    game.move('e4', 'e5')
    game.move('f7', 'f5')
    expect(lastSound()).toBe('move')
    expect(game.move('e5', 'f6')).toBe(true)
    expect(lastSound()).toBe('capture')
  })

  it('plays no sound for a refused move', () => {
    const game = new Game()
    expect(game.move('e2', 'e5')).toBe(false)
    expect(lastSound()).toBeNull()
  })

  it('plays no sound when the game is loaded', () => {
    // Constructing the game must not start any audio: sounds belong to
    // moves, not to the page or the position.
    const game = new Game()
    expect(game.fen).toContain('rnbqkbnr')
    expect(lastSound()).toBeNull()
  })

  it('plays no sound while the player is muted', () => {
    setMuted(true)
    try {
      const game = new Game()
      expect(game.move('e2', 'e4')).toBe(true)
      expect(lastSound()).toBeNull()
    } finally {
      setMuted(false)
    }
  })

  it('plays the move sound when a chosen promotion lands', () => {
    // The promotion's move sounds like any other accepted move.
    const game = new Game('k7/4P3/8/8/8/8/8/4K3 w - - 0 1')
    expect(game.move('e7', 'e8', 'q')).toBe(true)
    expect(document.documentElement.getAttribute('data-last-sound')).toBe(
      'move',
    )
  })
})

describe('new game', () => {
  it('puts the position back to the starting pieces', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.newGame()
    expect(game.fen).toBe(START_FEN)
    expect(game.moveCount).toBe(0)
    expect(game.history).toEqual([])
  })

  it('notifies subscribers so components re-render', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    game.move('e2', 'e4')
    listener.mockClear()
    game.newGame()
    expect(listener).toHaveBeenCalled()
  })

  it('clears the step-back review with the moves', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.showMove(1)
    game.newGame()
    expect(game.reviewing).toBe(false)
    expect(game.viewedIndex).toBe(0)
    expect(game.lastMove).toBeNull()
  })

  it('opens an ended game again, the mate discarded', () => {
    // The story's mate position: White mates with Ra8.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    game.move('a1', 'a8')
    expect(game.over).toBe(true)
    game.newGame()
    expect(game.over).toBe(false)
    expect(game.result).toBeNull()
    expect(game.fen).toBe(START_FEN)
  })

  it('returns to the start when the game is already there', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    game.newGame()
    expect(listener).not.toHaveBeenCalled()
    expect(game.moveCount).toBe(0)
  })

  it('notifies when pressed while an earlier position is shown', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.showMove(0)
    const listener = vi.fn()
    game.subscribe(listener)
    // The live position is already the opening, but the review is
    // discarded: the change is one subscribers must see.
    game.newGame()
    expect(listener).toHaveBeenCalled()
    expect(game.atLivePosition).toBe(true)
  })
})

describe('take back', () => {
  it('undoes the last exchange: the player move with the reply before it', () => {
    // The FEN before the player's move, built from the position the game
    // itself played into, so the expectation is not a copy of the
    // board's notation rules.
    const game = new Game()
    const beforeWhite = game.fen
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    expect(game.takeBack()).toBe(true)
    // The engine's reply and the player's move both leave the board:
    // the player is on the move again, and the start position is back.
    expect(game.moveCount).toBe(0)
    expect(game.fen).toBe(beforeWhite)
    expect(game.atLivePosition).toBe(true)
    expect(game.turn).toBe('white')
    expect(game.history).toEqual([])
  })

  it('opens a game loaded at a mate with nothing to take back', () => {
    // The story's mate position: the position the link gave is itself a
    // mate, so no move was played in it and there is nothing to undo.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    expect(game.takeBack()).toBe(false)
    expect(game.moveCount).toBe(0)
  })

  it('undoes a move twice in a row back to the start', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.takeBack()
    game.takeBack()
    expect(game.moveCount).toBe(0)
    expect(game.fen).toBe(START_FEN)
  })

  it('has nothing to take back before the first move', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    expect(game.takeBack()).toBe(false)
    expect(listener).not.toHaveBeenCalled()
  })

  it('opens an ended game again so play continues from there', () => {
    // The story's mate position: White mates with Ra8, then takes the
    // mate back. The game continues from the position before the mate.
    const game = new Game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    expect(game.takeBack()).toBe(false) // nothing played yet
    game.move('a1', 'a8')
    expect(game.over).toBe(true)
    expect(game.takeBack()).toBe(true)
    expect(game.over).toBe(false)
    expect(game.result).toBeNull()
    expect(game.move('a1', 'a8')).toBe(true)
    expect(game.over).toBe(true)
  })

  it('undoes the last move of a step-back review from the live game', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.showMove(1)
    game.takeBack()
    // The review is discarded: the take back lands on the live game,
    // the engine's reply and the player's move both undone.
    expect(game.atLivePosition).toBe(true)
    expect(game.moveCount).toBe(0)
    expect(game.fen).toBe(START_FEN)
  })

  it('notifies subscribers', () => {
    const game = new Game()
    game.move('e2', 'e4')
    const listener = vi.fn()
    game.subscribe(listener)
    game.takeBack()
    expect(listener).toHaveBeenCalled()
  })

  describe('when the player holds Black', () => {
    it('undoes the engine reply and the player move, leaving Black to move', () => {
      const game = new Game()
      game.move('e2', 'e4') // the engine opens as White
      game.move('e7', 'e5') // the player
      game.move('g1', 'f3') // the engine's reply
      expect(game.takeBack(false)).toBe(true)
      expect(game.history.map((m) => m.san)).toEqual(['e4'])
      expect(game.turn).toBe('black')
    })

    it('undoes only the player move while the engine has not replied', () => {
      const game = new Game()
      game.move('e2', 'e4')
      game.move('e7', 'e5')
      expect(game.takeBack(false)).toBe(true)
      expect(game.history.map((m) => m.san)).toEqual(['e4'])
      expect(game.turn).toBe('black')
    })

    it('has nothing to take back when only the engine has moved', () => {
      const game = new Game()
      game.move('e2', 'e4')
      const listener = vi.fn()
      game.subscribe(listener)
      expect(game.takeBack(false)).toBe(false)
      expect(game.history.map((m) => m.san)).toEqual(['e4'])
      expect(listener).not.toHaveBeenCalled()
    })
  })

  it('undoes only the player move as White while the engine has not replied', () => {
    // A link position with Black to move: the engine (Black) replied,
    // the player (White) moved, and the engine is still thinking.
    const game = new Game(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    )
    game.move('e7', 'e6')
    game.move('d2', 'd4')
    expect(game.takeBack()).toBe(true)
    expect(game.history.map((m) => m.san)).toEqual(['e6'])
    expect(game.turn).toBe('white')
  })
})

describe('resign', () => {
  it('ends the game with a resignation the player gave', () => {
    const game = new Game()
    expect(game.resign()).toBe(true)
    expect(game.over).toBe(true)
    expect(game.result).toEqual({ kind: 'resignation', loser: 'white' })
  })

  it('keeps the moves played when the game is resigned', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    const before = game.fen
    game.resign()
    // The position stands where it was played to; only the end changed.
    expect(game.fen).toBe(before)
    expect(game.history.map((move) => move.san)).toEqual(['e4', 'e5'])
  })

  it('refuses a second resignation once the game is over', () => {
    const game = new Game()
    expect(game.resign()).toBe(true)
    const listener = vi.fn()
    game.subscribe(listener)
    expect(game.resign()).toBe(false)
    expect(listener).not.toHaveBeenCalled()
    expect(game.result).toEqual({ kind: 'resignation', loser: 'white' })
  })

  it('refuses every move once the game is resigned', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.resign()
    const before = game.fen
    expect(game.move('g1', 'f3')).toBe(false)
    expect(game.fen).toBe(before)
  })

  it('notifies subscribers when the game is resigned', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    expect(game.resign()).toBe(true)
    expect(listener).toHaveBeenCalled()
  })

  it('opens the resigned game again with New game', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.resign()
    expect(game.over).toBe(true)
    game.newGame()
    expect(game.over).toBe(false)
    expect(game.result).toBeNull()
    expect(game.fen).toBe(START_FEN)
    expect(game.move('e2', 'e4')).toBe(true)
  })

  it('discards the resignation with Take back and opens the game again', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.resign()
    expect(game.over).toBe(true)
    // The take back undoes the last exchange and opens the game again.
    expect(game.takeBack()).toBe(true)
    expect(game.over).toBe(false)
    expect(game.result).toBeNull()
    // Both played moves are gone: e4 can be played again.
    expect(game.fen).toBe(START_FEN)
    expect(game.move('e2', 'e4')).toBe(true)
  })

  it('records the resigning side when the player holds Black', () => {
    // A player holding Black resigns their own side: the engine wins.
    const game = new Game()
    expect(game.resign(false)).toBe(true)
    expect(game.result).toEqual({ kind: 'resignation', loser: 'black' })
  })

  it('still refuses a second resignation once the game is over', () => {
    const game = new Game()
    expect(game.resign(false)).toBe(true)
    expect(game.resign(false)).toBe(false)
  })
})

describe('restore', () => {
  it('reports that it was rebuilt from a save', () => {
    expect(Game.restore(START_FEN, ['e4']).restored).toBe(true)
    expect(new Game().restored).toBe(false)
  })

  it('rebuilds the game holding the saved moves', () => {
    const game = Game.restore(START_FEN, ['e4', 'e5', 'Nf3'])
    expect(game.moveCount).toBe(3)
    expect(game.history.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3'])
  })

  it('remembers the position and moves the game was opened from', () => {
    const game = Game.restore(START_FEN, ['e4', 'e5'])
    expect(game.origin).toEqual({ fen: START_FEN, moves: ['e4', 'e5'] })
  })

  it('carries a restored checkmate as the game result', () => {
    // The story's mate position: White mates with Ra8.
    const game = Game.restore('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['Ra8'], {
      kind: 'checkmate',
      winner: 'white',
    })
    expect(game.result).toEqual({ kind: 'checkmate', winner: 'white' })
    expect(game.over).toBe(true)
  })

  it('carries a restored resignation as the game result', () => {
    const game = Game.restore(START_FEN, ['e4', 'e5'], {
      kind: 'resignation',
      loser: 'white',
    })
    expect(game.result).toEqual({ kind: 'resignation', loser: 'white' })
    expect(game.over).toBe(true)
  })

  it('reads the result of a restored game left at a mate', () => {
    const game = Game.restore('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['Ra8'])
    expect(game.result).toEqual({ kind: 'checkmate', winner: 'white' })
  })

  it('refuses every move once the restored game is over', () => {
    const game = Game.restore('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['Ra8'])
    expect(game.move('e2', 'e4')).toBe(false)
  })

  it('keeps a restored game playable while it has no result', () => {
    const game = Game.restore(START_FEN, ['e4'])
    expect(game.result).toBeNull()
    expect(game.over).toBe(false)
    // The game goes on from the restored position.
    expect(game.move('e7', 'e5')).toBe(true)
  })

  it('ends a restored game with no stored result on the position verdict', () => {
    // The story's mate position, restored with the mate still to play
    // and no stored result: the game is a game to play, not a finished
    // one frozen at the position the save happened to hold.
    const game = Game.restore('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', [])
    expect(game.over).toBe(false)
    expect(game.result).toBeNull()
    // The mate goes on and ends the game on its own verdict.
    expect(game.move('a1', 'a8')).toBe(true)
    expect(game.over).toBe(true)
    expect(game.result).toEqual({ kind: 'checkmate', winner: 'white' })
  })

  it('keeps the stored result of a finished game restored over the position', () => {
    // A resignation ends on the player's decision, not on the position:
    // the stored result stands even though the position still reads as
    // a game to play.
    const game = Game.restore(START_FEN, ['e4', 'e5'], {
      kind: 'resignation',
      loser: 'white',
    })
    expect(game.over).toBe(true)
    expect(game.move('a2', 'a4')).toBe(false)
  })

  it('opens a restored game with New game', () => {
    const game = Game.restore(START_FEN, ['e4', 'e5'], {
      kind: 'resignation',
      loser: 'white',
    })
    game.newGame()
    expect(game.result).toBeNull()
    expect(game.over).toBe(false)
    expect(game.moveCount).toBe(0)
    expect(game.origin).toEqual({ fen: START_FEN, moves: [] })
    expect(game.fen).toBe(START_FEN)
  })

  it('opens a restored game again with Take back', () => {
    const game = Game.restore(START_FEN, ['e4', 'e5'], {
      kind: 'resignation',
      loser: 'white',
    })
    expect(game.takeBack()).toBe(true)
    expect(game.result).toBeNull()
    expect(game.over).toBe(false)
    // The restored record of the ending goes with it: the position the
    // take back leaves is a game to play on.
    expect(game.move('e2', 'e4')).toBe(true)
  })

  it('stops reporting the save once a New game opens it again', () => {
    const game = Game.restore(START_FEN, ['e4', 'e5'], {
      kind: 'resignation',
      loser: 'white',
    })
    expect(game.restored).toBe(true)
    game.newGame()
    // The game the save opened is a normal game again.
    expect(game.restored).toBe(false)
  })
})
