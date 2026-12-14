/**
 * The word each piece is called, shared by every surface that speaks
 * about a piece — the hint text (PSL-19) and the move announcements
 * (PSL-22). A pawn is called a pawn, a knight a knight.
 */

/** The word a piece is called; a pawn is called a pawn. */
export const PIECE_WORDS: Record<string, string> = {
  b: 'bishop',
  k: 'king',
  n: 'knight',
  p: 'pawn',
  q: 'queen',
  r: 'rook',
}
