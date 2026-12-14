import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { Game } from './game'
import { pgnFor } from './pgn'

/** A fixed moment, so the Date tag is deterministic. */
const NOW = new Date(2026, 11, 12)

const BLACK_TO_MOVE =
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
/** White mates with Ra8 against a castled king behind its pawns. */
const WHITE_MATES = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
/** Black mates a boxed-in king on the back rank. */
const BLACK_MATES = '3rk3/8/8/8/8/8/5PPP/6K1 b - - 0 1'
/** The black king has no move and is not in check. */
const STALEMATE = 'k7/8/1Q6/8/8/8/8/4K3 b - - 0 1'
/** Two lone kings: neither side has the material to mate. */
const LONE_KINGS = '4k3/8/8/8/8/8/8/4K3 w - - 0 1'

const TAGS = [
  '[Event "Pawnstorm game"]',
  '[Site "https://pawn-storm.github.io/pawnstorm-local/"]',
  '[Date "2026.12.12"]',
  '[Round "?"]',
  '[White "?"]',
  '[Black "?"]',
]

describe('pgnFor', () => {
  it('writes the seven standard tags over a fresh game', () => {
    expect(pgnFor(new Game(), NOW)).toBe(
      [...TAGS, '[Result "*"]', ' *'].join('\n'),
    )
  })

  it('reads the Date tag from the moment it is given, padded', () => {
    expect(pgnFor(new Game(), new Date(2026, 0, 5))).toContain(
      '[Date "2026.01.05"]',
    )
  })

  it('puts the moves played under the tags, ending in * while the game goes on', () => {
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    expect(pgnFor(game, NOW)).toBe(
      [...TAGS, '[Result "*"]', '', '1. e4 e5 *'].join('\n'),
    )
  })

  it('carries the SetUp and FEN tags for a game opened from a position', () => {
    const pgn = pgnFor(new Game(BLACK_TO_MOVE), NOW)
    expect(pgn).toContain('[SetUp "1"]')
    expect(pgn).toContain(`[FEN "${BLACK_TO_MOVE}"]`)
    // No SetUp and FEN tags over an ordinary game.
    expect(pgnFor(new Game(), NOW)).not.toContain('[SetUp')
  })

  it('writes a position game whose black side has moved, engine opening included', () => {
    const game = new Game(BLACK_TO_MOVE)
    game.move('e7', 'e6')
    const pgn = pgnFor(game, NOW)
    expect(pgn).toContain('[SetUp "1"]')
    expect(pgn).toContain(`[FEN "${BLACK_TO_MOVE}"]`)
    // Black moved first: the game opens on the dashed half-move.
    expect(pgn).toContain('1. ... e6 *')
  })

  it("ends a mated game with the winner's token", () => {
    const white = new Game(WHITE_MATES)
    white.move('a1', 'a8')
    expect(white.result).toEqual({ kind: 'checkmate', winner: 'white' })
    expect(pgnFor(white, NOW)).toContain('[Result "1-0"]')

    const black = new Game(BLACK_MATES)
    black.move('d8', 'd1')
    expect(black.result).toEqual({ kind: 'checkmate', winner: 'black' })
    expect(pgnFor(black, NOW)).toContain('[Result "0-1"]')
  })

  it("ends a resigned game with the loser's side against them", () => {
    const whiteResigns = new Game()
    expect(whiteResigns.resign(true)).toBe(true)
    expect(whiteResigns.result).toEqual({
      kind: 'resignation',
      loser: 'white',
    })
    expect(pgnFor(whiteResigns, NOW)).toContain('[Result "0-1"]')

    const blackResigns = new Game()
    expect(blackResigns.resign(false)).toBe(true)
    expect(blackResigns.result).toEqual({
      kind: 'resignation',
      loser: 'black',
    })
    expect(pgnFor(blackResigns, NOW)).toContain('[Result "1-0"]')
  })

  it('ends every draw with the draw token', () => {
    expect(pgnFor(new Game(STALEMATE), NOW)).toContain('[Result "1/2-1/2"]')
    expect(pgnFor(new Game(LONE_KINGS), NOW)).toContain('[Result "1/2-1/2"]')
  })

  it('round-trips through chess.js back to the same position', () => {
    const played = new Game()
    played.move('e2', 'e4')
    played.move('e7', 'e5')
    played.move('g1', 'f3')

    const positionPlayed = new Game(BLACK_TO_MOVE)
    positionPlayed.move('e7', 'e6')

    const mated = new Game(WHITE_MATES)
    mated.move('a1', 'a8')

    const resigned = new Game()
    resigned.move('e2', 'e4')
    resigned.resign(true)

    for (const game of [
      new Game(),
      played,
      new Game(BLACK_TO_MOVE),
      positionPlayed,
      mated,
      resigned,
    ]) {
      const back = new Chess()
      back.loadPgn(pgnFor(game, NOW))
      expect(back.fen()).toBe(game.fen)
    }
  })
})
