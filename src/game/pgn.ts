import { Chess } from 'chess.js'
import { START_FEN } from './position'
import type { GameResult } from './result'

/**
 * The PGN export of the game so far (PSL-21). Plain functions, unit
 * tested beside this file: the page's Download and Copy controls save
 * the text this module writes.
 *
 * The seven standard tags are filled the way the triage decided: Event
 * "Pawnstorm game", Site, Round, White and Black "?", Date the local
 * date as YYYY.MM.DD, and Result the verdict of the game's end — or
 * `*` while the game is in progress.
 */

/** The Event tag every exported game carries. */
const EVENT = 'Pawnstorm game'

/** The local date as `YYYY.MM.DD`, the Date tag's shape from the triage. */
export function pgnDate(date: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`
}

/**
 * The Result tag for how the game ended, or `*` while it can still go
 * on. The verdict is the game's own result read for the player, who
 * always holds White (phase 1): a checkmate or a win is `1-0`, a
 * resignation the player caused is `0-1`, and every draw is `1/2-1/2`.
 */
export function pgnResult(result: GameResult | null): string {
  if (result === null) return '*'
  if (result.kind === 'resignation') {
    return result.loser === 'white' ? '0-1' : '1-0'
  }
  if (result.kind === 'checkmate') {
    return result.winner === 'white' ? '1-0' : '0-1'
  }
  return '1/2-1/2'
}

/**
 * The PGN of the game so far, given the moves played (SAN, in order),
 * how the game ended (`null` while it can still go on), and the
 * position the game opened from: the FEN adds the `SetUp` and `FEN`
 * tags, and only for a game that did not open from the normal
 * starting position.
 */
export function gamePgn(
  moves: string[],
  result: GameResult | null,
  startFen?: string,
): string {
  const fromPosition = startFen !== undefined && startFen !== START_FEN
  const game = new Chess(fromPosition ? startFen : undefined)
  game.setHeader('Event', EVENT)
  game.setHeader('Site', '?')
  game.setHeader('Date', pgnDate())
  game.setHeader('Round', '?')
  game.setHeader('White', '?')
  game.setHeader('Black', '?')
  game.setHeader('Result', pgnResult(result))
  // The headers are set before the first move, so a position game
  // carries SetUp and FEN with the other seven.
  if (fromPosition) {
    game.setHeader('SetUp', '1')
    game.setHeader('FEN', startFen)
  }
  for (const move of moves) {
    game.move(move)
  }
  return game.pgn()
}
