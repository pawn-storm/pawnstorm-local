import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { Game } from './game'
import { gamePgn, pgnDate, pgnResult } from './pgn'
import { START_FEN } from './position'

/** The tags a finished game's PGN carries, as chess.js writes them. */
function tagLines(pgn: string): string[] {
  return pgn.split('\n').filter((line) => line.startsWith('['))
}

describe('pgnDate', () => {
  it('writes the local date as YYYY.MM.DD', () => {
    expect(pgnDate(new Date(2026, 11, 10))).toBe('2026.12.10')
    expect(pgnDate(new Date(2026, 0, 5))).toBe('2026.01.05')
  })
})

describe('pgnResult', () => {
  it('writes * while the game can still go on', () => {
    expect(pgnResult(null)).toBe('*')
  })

  it('names a win, a loss and a draw', () => {
    expect(pgnResult({ kind: 'checkmate', winner: 'white' })).toBe('1-0')
    expect(pgnResult({ kind: 'checkmate', winner: 'black' })).toBe('0-1')
    expect(pgnResult({ kind: 'resignation', loser: 'white' })).toBe('0-1')
    expect(pgnResult({ kind: 'stalemate' })).toBe('1/2-1/2')
    expect(pgnResult({ kind: 'threefold-repetition' })).toBe('1/2-1/2')
    expect(pgnResult({ kind: 'fifty-moves' })).toBe('1/2-1/2')
    expect(pgnResult({ kind: 'insufficient-material' })).toBe('1/2-1/2')
  })
})

describe('gamePgn', () => {
  it('carries the seven standard tags with * while the game goes on', () => {
    const pgn = gamePgn(['e4', 'e5'], null)
    expect(tagLines(pgn)).toEqual([
      '[Event "Pawnstorm game"]',
      '[Site "?"]',
      `[Date "${pgnDate()}"]`,
      '[Round "?"]',
      '[White "?"]',
      '[Black "?"]',
      '[Result "*"]',
    ])
    expect(pgn).toContain('1. e4 e5 *')
  })

  it('carries the verdict of an ended game', () => {
    expect(gamePgn(['e4', 'e5', 'Qh5'], null)).toContain('[Result "*"')
    // Ra8# from the story's mate position is the player's checkmate.
    const mate = gamePgn(
      ['Ra8#'],
      { kind: 'checkmate', winner: 'white' },
      '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
    )
    expect(mate).toContain('[Result "1-0"]')
  })

  it('adds SetUp and FEN for a game started from a position', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const pgn = gamePgn(['e5'], null, fen)
    expect(tagLines(pgn)).toEqual([
      '[Event "Pawnstorm game"]',
      '[Site "?"]',
      `[Date "${pgnDate()}"]`,
      '[Round "?"]',
      '[White "?"]',
      '[Black "?"]',
      '[Result "*"]',
      '[SetUp "1"]',
      `[FEN "${fen}"]`,
    ])
  })

  it('adds no SetUp or FEN for a game from the normal starting position', () => {
    const pgn = gamePgn(['e4'], null, START_FEN)
    expect(pgn).not.toContain('SetUp')
    expect(pgn).not.toContain('[FEN')
  })

  it('writes the moves as SAN, the engine reply included', () => {
    const pgn = gamePgn(['e4', 'e5', 'Nf3', 'Nc6'], null)
    expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6 *')
  })
})

describe('the exported PGN reloads to the same position', () => {
  it('reloads a game played from the normal position', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.move('g1', 'f3')
    const pgn = gamePgn(
      game.history.map((move) => move.san),
      game.result,
      game.startFen,
    )
    const reloaded = new Chess()
    expect(() => reloaded.loadPgn(pgn)).not.toThrow()
    expect(reloaded.fen()).toBe(game.fen)
  })

  it('reloads a game started from a pasted position', () => {
    // Black to move: the game's first move is Black's.
    const game = new Game(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    )
    game.move('d7', 'd5')
    game.move('e4', 'd5')
    const pgn = gamePgn(
      game.history.map((move) => move.san),
      game.result,
      game.startFen,
    )
    const reloaded = new Chess()
    expect(() => reloaded.loadPgn(pgn)).not.toThrow()
    expect(reloaded.fen()).toBe(game.fen)
  })

  it('reloads a checkmated game', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
    const game = new Game(fen)
    game.move('a1', 'a8')
    const pgn = gamePgn(
      game.history.map((move) => move.san),
      game.result,
      game.startFen,
    )
    const reloaded = new Chess()
    expect(() => reloaded.loadPgn(pgn)).not.toThrow()
    expect(reloaded.fen()).toBe(game.fen)
  })
})
