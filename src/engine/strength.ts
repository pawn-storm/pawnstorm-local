/**
 * The engine strength levels the player can choose: one table mapping every
 * level (1 to 8) to its Stockfish settings. Plain data and lookup, unit
 * tested beside this file.
 *
 * Strength is Stockfish's own `Skill Level` UCI option (0 to 20, where 20
 * is full strength) plus the depth of the search each level runs. Level 8
 * is full strength at the depth the engine has always searched (`go depth
 * 12`); level 1 uses the lowest skill setting and a depth the engine
 * answers within a second; the levels in between step the skill and the
 * depth up evenly.
 */

/** One engine strength level and the settings that realise it. */
export type StrengthLevel = {
  /** The level number the player picks, 1 (beginner) to 8 (strongest). */
  level: number
  /** Stockfish's `Skill Level` UCI value (0 to 20). */
  skill: number
  /** The search depth the engine runs for this level. */
  depth: number
}

/**
 * The levels offered by the strength control, weakest first. This single
 * table is the one place the settings behind each level are listed.
 */
export const STRENGTH_LEVELS: readonly StrengthLevel[] = [
  { level: 1, skill: 0, depth: 2 },
  { level: 2, skill: 3, depth: 3 },
  { level: 3, skill: 6, depth: 5 },
  { level: 4, skill: 8, depth: 6 },
  { level: 5, skill: 11, depth: 7 },
  { level: 6, skill: 14, depth: 9 },
  { level: 7, skill: 17, depth: 10 },
  { level: 8, skill: 20, depth: 12 },
]

/** The level the engine starts at: the middle of beginner play. */
export const DEFAULT_STRENGTH_LEVEL = 3

/**
 * The settings for a strength level. A level outside 1 to 8 falls back to
 * the default level, so a stray value can never produce a bad UCI command.
 */
export function strengthForLevel(level: number): StrengthLevel {
  return (
    STRENGTH_LEVELS.find((entry) => entry.level === level) ??
    strengthForLevel(DEFAULT_STRENGTH_LEVEL)
  )
}

/**
 * The label the strength control shows for a level, e.g. `1, beginner` for
 * the weakest and `8, strongest` for the full-strength engine.
 */
export function strengthLabel(level: number): string {
  const entry = strengthForLevel(level)
  if (entry.level === 1) return '1, beginner'
  if (entry.level === 8) return '8, strongest'
  return `${entry.level}`
}

/**
 * The UCI `setoption` command that sets a level's strength on the engine,
 * e.g. `setoption name Skill Level value 20`.
 */
export function skillCommand(level: number): string {
  return `setoption name Skill Level value ${strengthForLevel(level).skill}`
}

/**
 * The UCI `go` command for a level's search depth, e.g. `go depth 12`.
 */
export function goCommand(level: number): string {
  return `go depth ${strengthForLevel(level).depth}`
}

/**
 * The settings a hint is sought at whatever the strength level the
 * player chose: the deepest level, so the hint is the engine's strongest
 * move (Skill Level 20, `go depth 12`).
 */
export function fullStrengthSettings(): StrengthLevel {
  return STRENGTH_LEVELS.reduce(
    (best, entry) => (entry.depth >= best.depth ? entry : best),
    STRENGTH_LEVELS[0],
  )
}
