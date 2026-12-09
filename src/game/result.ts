/**
 * How a finished game ended. Plain data, no React: the game reads the
 * result of a position here, and the components show it. Unit tests live
 * beside this file.
 *
 * The ways a game ends are checked in this order, so the first match is
 * the reason the result carries: checkmate first (a mate outranks every
 * draw), then the draws in the order the story lists them.
 */

/** How a finished game ended. */
export type GameResult =
  | { kind: 'checkmate'; winner: 'white' | 'black' }
  | { kind: 'stalemate' }
  | { kind: 'threefold-repetition' }
  | { kind: 'fifty-moves' }
  | { kind: 'insufficient-material' }
  | { kind: 'resignation'; loser: 'white' | 'black' }

/**
 * The facts about a position a finished game is read from, taken from
 * chess.js: the side to move, and the game's own verdicts on each way
 * the game can end.
 */
export type GameOutcome = {
  /** The side to move in the position, `'w'` or `'b'`. */
  turn: 'w' | 'b'
  isCheckmate: boolean
  isStalemate: boolean
  isThreefoldRepetition: boolean
  isDrawByFiftyMoves: boolean
  isInsufficientMaterial: boolean
}

/**
 * How the finished game ended, read from a position, or `null` while the
 * game can still go on. After a checkmate the side to move is the side
 * that was mated, so the other side won.
 */
export function gameResult(outcome: GameOutcome): GameResult | null {
  if (outcome.isCheckmate) {
    return {
      kind: 'checkmate',
      winner: outcome.turn === 'w' ? 'black' : 'white',
    }
  }
  if (outcome.isStalemate) return { kind: 'stalemate' }
  if (outcome.isThreefoldRepetition) return { kind: 'threefold-repetition' }
  if (outcome.isDrawByFiftyMoves) return { kind: 'fifty-moves' }
  if (outcome.isInsufficientMaterial) return { kind: 'insufficient-material' }
  return null
}

/**
 * The line the result dialog shows, naming the result and, for a
 * checkmate, who won. `playerIsWhite` says which colour the player
 * holds, so the same checkmate reads as a win or as the engine's.
 */
export function resultText(result: GameResult, playerIsWhite: boolean): string {
  switch (result.kind) {
    case 'checkmate': {
      const playerWon = playerIsWhite
        ? result.winner === 'white'
        : result.winner === 'black'
      return playerWon ? 'Checkmate. You win.' : 'Checkmate. The engine wins.'
    }
    case 'stalemate':
      return 'Draw. Stalemate.'
    case 'threefold-repetition':
      return 'Draw. Threefold repetition.'
    case 'fifty-moves':
      return 'Draw. Fifty-move rule.'
    case 'insufficient-material':
      return 'Draw. Insufficient material.'
    case 'resignation': {
      // The player always holds White (phase 1), so the only resignation
      // a player can cause is White's own: its line says the engine wins.
      const playerLost = playerIsWhite
        ? result.loser === 'white'
        : result.loser === 'black'
      return playerLost ? 'You resigned. The engine wins.' : 'The engine wins.'
    }
  }
}
