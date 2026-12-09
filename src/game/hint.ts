import { Chess, type Move, type Square } from 'chess.js'

/**
 * The hint the engine's best move reads as, for the hint text (PSL-19).
 * Plain functions, unit tested beside this file: the arrow is drawn from
 * the move's own squares by the board, so only the words and the arrow
 * live here.
 */

/** The word a piece is called in the hint text; a pawn is called a pawn. */
const PIECE_WORDS: Record<string, string> = {
  b: 'bishop',
  k: 'king',
  n: 'knight',
  p: 'pawn',
  q: 'queen',
  r: 'rook',
}

/** The arrow colour the board draws the hint in. */
export const HINT_ARROW_COLOR = '#2f7fd1'

/** The arrow for one move: from its start square to its end square. */
export type HintArrow = {
  startSquare: string
  endSquare: string
  color: string
}

/**
 * The verbose move the UCI move (`g1f3`, `e7e8q`) describes in the
 * position, or `null` when the move is not a legal move of it: a hint
 * only ever describes a playable move, so a stale or unparseable move
 * carries no hint.
 */
function legalMove(fen: string, uci: string): Move | null {
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  if (from.length !== 2 || to.length !== 2) return null
  let game: Chess
  try {
    game = new Chess(fen)
  } catch {
    return null
  }
  const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined
  const candidates = game.moves({
    square: from as Square,
    verbose: true,
  }) as Move[]
  return (
    candidates.find(
      (move) => move.to === to && (move.promotion ?? '') === (promotion ?? ''),
    ) ?? null
  )
}

/**
 * The hint text for the engine's best move (UCI notation) in a position,
 * e.g. "Hint: knight from g1 to f3". A promoting pawn is named by the
 * piece it becomes ("Hint: queen from e7 to e8"). Returns `null` when
 * the move is not a legal move of the position.
 */
export function hintTextFor(fen: string, uci: string): string | null {
  const move = legalMove(fen, uci)
  if (move === null) return null
  const word = PIECE_WORDS[move.promotion ?? move.piece] ?? move.piece
  return `Hint: ${word} from ${move.from} to ${move.to}`
}

/**
 * The arrow for the hint, from the move's from-square to its to-square,
 * or `null` when the move is not a legal move of the position.
 */
export function hintArrowFor(fen: string, uci: string): HintArrow | null {
  const move = legalMove(fen, uci)
  if (move === null) return null
  return {
    startSquare: move.from,
    endSquare: move.to,
    color: HINT_ARROW_COLOR,
  }
}
