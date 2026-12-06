/**
 * Parsing and formatting of the small subset of the UCI protocol the engine
 * code uses. Plain functions, unit-tested in `uci.test.ts`.
 */

/** A move in UCI notation, e.g. `e2e4` or `e7e8q`. */
export type UciMove = string

/**
 * The move from a search result, read from a UCI `bestmove` line. Returns
 * `null` when the engine has no move (checkmate, stalemate), which is what a
 * line without a `bestmove` token means.
 */
export function parseBestmove(line: string): UciMove | null {
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] !== 'bestmove') return null
  const move = tokens[1]
  return move === undefined || move === '(none)' ? null : move
}

/**
 * The `position` command for a FEN, optionally followed by moves in standard
 * algebraic notation, e.g. `e4`, so the engine can replay them.
 */
export function positionCommand(fen: string, moves: string[] = []): string {
  return `position fen ${fen}${moves.length > 0 ? ` moves ${moves.join(' ')}` : ''}`
}
