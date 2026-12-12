import { DEFAULT_POSITION, validateFen } from 'chess.js'

/** The position a new game starts from. */
export const START_FEN = DEFAULT_POSITION

/** A position read from a link: either one to play or the reason to ignore. */
export type LinkPosition =
  { ok: true; fen: string } | { ok: false; reason: 'missing' | 'invalid' }

/**
 * The position the page's `fen` URL parameter asks for, read once from
 * `search`.
 *
 * A missing or empty parameter leaves the game to start normally
 * (`missing`). A parameter chess.js will not accept — `nonsense`, or a
 * position without both kings — is reported as `invalid` so the page can
 * say it could not be used. Anything else is the position to start from.
 */
export function linkPositionFrom(search: string): LinkPosition {
  const fen = new URLSearchParams(search).get('fen')
  if (fen === null || fen.trim() === '') return { ok: false, reason: 'missing' }
  return validateFen(fen).ok
    ? { ok: true, fen }
    : { ok: false, reason: 'invalid' }
}

/**
 * The position pasted into the "Start from position" field: trimmed
 * whitespace around a FEN is ignored. Nothing but whitespace is
 * `missing` — nothing to start from yet. A FEN chess.js will not accept
 * is `invalid`, and the page says so beside the field. Anything else is
 * the position to start from.
 */
export function pastedPositionFrom(text: string): LinkPosition {
  const fen = text.trim()
  if (fen === '') return { ok: false, reason: 'missing' }
  return validateFen(fen).ok
    ? { ok: true, fen }
    : { ok: false, reason: 'invalid' }
}

/**
 * The colour the page's `color` URL parameter asks the player to play,
 * read once from `search`: `black` only for exactly `color=black`, White
 * for anything else or no parameter. With `fen`, a link can open a
 * position for the player to play as Black, such as a Black promotion
 * that is impractical to reach by playing to it.
 */
export function linkColorFrom(search: string): 'white' | 'black' {
  return new URLSearchParams(search).get('color') === 'black'
    ? 'black'
    : 'white'
}
