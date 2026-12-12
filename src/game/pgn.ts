import { Chess } from 'chess.js'
import type { Game } from './game'
import type { GameResult } from './result'

/** The live site's address: the PGN header's Site tag. */
const SITE = 'https://pawn-storm.github.io/pawnstorm-local/'

/**
 * The PGN result token for a finished game: 1-0 when White won — by
 * mate or by the other side resigning — 0-1 when Black won, and
 * 1/2-1/2 for every draw. A game that goes on carries no Result tag:
 * chess.js ends its move text with `*` on its own.
 */
function resultToken(result: GameResult): string {
  switch (result.kind) {
    case 'checkmate':
      return result.winner === 'white' ? '1-0' : '0-1'
    case 'resignation':
      return result.loser === 'white' ? '0-1' : '1-0'
    case 'stalemate':
    case 'threefold-repetition':
    case 'fifty-moves':
    case 'insufficient-material':
      return '1/2-1/2'
  }
}

/**
 * The game so far as PGN text: the seven standard tags over the moves
 * played, the engine's opening included. The moves are replayed onto
 * the position the game was opened from, so the text ends where the
 * game does — a game still going on ends with `*`, a finished one with
 * its result token. A game opened from a position (a link or a pasted
 * FEN) carries the `SetUp` and `FEN` tags, which chess.js writes for
 * it once the header is set.
 *
 * `now` is the moment the Date tag is read from — the local date as
 * YYYY.MM.DD; it defaults to the moment of the call.
 */
export function pgnFor(game: Game, now: Date = new Date()): string {
  const chess = new Chess(game.origin.fen)
  for (const move of game.history) chess.move(move.san)
  chess.setHeader('Event', 'Pawnstorm game')
  chess.setHeader('Site', SITE)
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  chess.setHeader('Date', `${now.getFullYear()}.${month}.${day}`)
  chess.setHeader('Round', '?')
  chess.setHeader('White', '?')
  chess.setHeader('Black', '?')
  const result = game.result
  if (result !== null) chess.setHeader('Result', resultToken(result))
  return chess.pgn()
}
