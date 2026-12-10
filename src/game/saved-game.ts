import { Chess } from 'chess.js'
import { Game } from './game'
import type { GameResult } from './result'

/**
 * The game kept in the browser between visits (PSL-20). Plain
 * TypeScript, no React: the page writes the running game after every
 * change and reads it back on load, so a reload or a later visit picks
 * the game up where the player left it. Unit tests live beside this
 * file.
 *
 * The moves are kept as SAN plus the position the game starts from, not
 * as a single FEN: the move list and the step-back review need the
 * history, and a finished game needs the result it ended on so the
 * restored game shows the same result line without opening the dialog
 * again. The saved object carries a version number; anything missing,
 * damaged or older is refused and the page starts a normal new game.
 */

/** The storage key the saved game lives under. */
export const SAVED_GAME_KEY = 'pawnstorm-game'

/** The version of the saved shape; a save carries it, and only it is read. */
export const SAVED_GAME_VERSION = 1

/** What a visit's game is saved as: the facts a restore needs. */
export type SavedGame = {
  /** The moves played since the start, in order, as SAN. */
  moves: string[]
  /** The FEN the game starts from; the normal opening by default. */
  fen: string
  /** The colour the player holds. */
  color: 'white' | 'black'
  /** Which way the board faces. */
  orientation: 'white' | 'black'
  /** The engine strength level the page was played at. */
  level: number
  /**
   * How the game ended, when it has ended: the saved game restores a
   * finished game with its result line and without reopening the result
   * dialog.
   */
  result?: GameResult
}

/**
 * The saved game, or `null` when there is nothing to restore: no record,
 * a storage that throws, a shape that is not a valid save, moves that
 * cannot be replayed from the start position, or a version this build
 * does not know. Never throws — missing, damaged or old saved data must
 * never break the page.
 */
export function loadSavedGame(): SavedGame | null {
  let raw: string | null
  try {
    raw = localStorage.getItem(SAVED_GAME_KEY)
  } catch {
    return null
  }
  if (raw === null) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  const saved = asSavedGame(parsed)
  if (saved === null) return null
  // The moves must replay from the start position without a refusal: a
  // save whose moves do not line up with its start position is damaged.
  const replayed = new Chess(saved.fen)
  for (const move of saved.moves) {
    try {
      if (!replayed.move(move)) return null
    } catch {
      return null
    }
  }
  return saved
}

/**
 * The facts in `value` as a `SavedGame`, or `null` when they are not a
 * save this build reads: a non-object, another version, a start position
 * that is not a string, moves that are not all strings, a colour or an
 * orientation that is not one of the two, a level that is not a whole
 * number 1 to 8, or a result the page does not know.
 */
function asSavedGame(value: unknown): SavedGame | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (record.version !== SAVED_GAME_VERSION) return null
  if (typeof record.fen !== 'string') return null
  if (!Array.isArray(record.moves)) return null
  if (!record.moves.every((move) => typeof move === 'string')) return null
  if (record.color !== 'white' && record.color !== 'black') return null
  if (record.orientation !== 'white' && record.orientation !== 'black')
    return null
  if (
    typeof record.level !== 'number' ||
    !Number.isInteger(record.level) ||
    record.level < 1 ||
    record.level > 8
  )
    return null
  const result = asGameResult(record.result)
  // A result the page cannot read damages the whole save.
  if ('result' in record && result === null) return null
  return {
    moves: [...(record.moves as string[])],
    fen: record.fen,
    color: record.color,
    orientation: record.orientation,
    level: record.level,
    ...(result === null ? {} : { result }),
  }
}

/**
 * The value as a `GameResult`, or `null` when it is not one the page
 * knows: a checkmate names its winner and a resignation its loser, both
 * `'white'` or `'black'`; the four draws are the kind alone.
 */
function asGameResult(value: unknown): GameResult | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  const side = (field: string): boolean =>
    record[field] === 'white' || record[field] === 'black'
  switch (record.kind) {
    case 'checkmate':
      return side('winner')
        ? { kind: 'checkmate', winner: record.winner as 'white' | 'black' }
        : null
    case 'stalemate':
      return { kind: 'stalemate' }
    case 'threefold-repetition':
      return { kind: 'threefold-repetition' }
    case 'fifty-moves':
      return { kind: 'fifty-moves' }
    case 'insufficient-material':
      return { kind: 'insufficient-material' }
    case 'resignation':
      return side('loser')
        ? { kind: 'resignation', loser: record.loser as 'white' | 'black' }
        : null
    default:
      return null
  }
}

/**
 * Remembers the running game so the next page load picks it up. Storage
 * that throws (private browsing, blocked cookies) simply does not save;
 * the page carries on.
 */
export function saveGame(save: SavedGame): void {
  try {
    localStorage.setItem(
      SAVED_GAME_KEY,
      JSON.stringify({ version: SAVED_GAME_VERSION, ...save }),
    )
  } catch {
    // Storage is unavailable; the game simply is not remembered.
  }
}

/**
 * Forgets the saved game: pressed once a `?fen=` link has taken its
 * place, so a later reload shows the linked game rather than the game
 * the save carried before the link was followed.
 */
export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVED_GAME_KEY)
  } catch {
    // Storage is unavailable; there was nothing to forget.
  }
}

/**
 * What the page restores on load: the game to continue, its start
 * position with the saved moves already replayed onto it, and the
 * player's colour, the board's orientation, the engine level and — for a
 * finished game — the result it ended on.
 */
export type RestoredGame = {
  /** The game to continue, already holding the saved moves. */
  game: Game
  /** The colour the player holds. */
  color: 'white' | 'black'
  /** Which way the board faces. */
  orientation: 'white' | 'black'
  /** The engine strength level to restore. */
  level: number
  /** How the game ended, when it has ended. */
  result?: GameResult
}

/**
 * The game to restore, read from the save, or `null` when there is
 * nothing usable to restore and a normal new game should be started.
 * Throws nothing: an unreadable save is refused by `loadSavedGame`.
 */
export function restoredGame(): RestoredGame | null {
  const saved = loadSavedGame()
  if (saved === null) return null
  const game = Game.restore(saved.fen, saved.moves, saved.result)
  return {
    game,
    color: saved.color,
    orientation: saved.orientation,
    level: saved.level,
  }
}
