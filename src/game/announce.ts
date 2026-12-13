import type { Move } from 'chess.js'
import { PIECE_WORDS } from './pieces'

/**
 * The words a square and a move are announced with, kept in one place so
 * the square's accessible name and the move announcement — for which the
 * acceptance criteria give examples — always say the same thing.
 */

/**
 * The accessible name of a square: its coordinate, and — when a piece
 * stands on it — the piece's colour and word, e.g. "e2, white pawn".
 * An empty square names only its coordinate.
 */
export function squareName(
  square: string,
  piece: { t: 'b' | 'k' | 'n' | 'p' | 'q' | 'r'; c: 'w' | 'b' } | null,
): string {
  if (piece === null) return square
  const colour = piece.c === 'w' ? 'white' : 'black'
  const word = PIECE_WORDS[piece.t]
  return `${square}, ${colour} ${word}`
}

/**
 * The line announcing a played move, e.g. "You played pawn to e4" or
 * "Engine promoted to a queen on e8". The actor is whoever played it.
 */
export function moveAnnouncement(actor: 'You' | 'Engine', move: Move): string {
  const word = PIECE_WORDS[move.piece]
  if (move.promotion !== undefined) {
    const promoted = PIECE_WORDS[move.promotion]
    return `${actor} promoted to a ${promoted} on ${move.to}`
  }
  return `${actor} played ${word} to ${move.to}`
}
