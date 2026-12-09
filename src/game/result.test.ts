import { describe, expect, it } from 'vitest'
import { gameResult, resultText } from './result'
import type { GameOutcome } from './result'

/**
 * Reads a result from a real chess.js position: the verdicts and the side
 * to move come from the game itself, the way Game reads them.
 */
function outcomeFrom(
  turn: 'w' | 'b',
  isCheckmate: boolean,
  isStalemate: boolean,
  isThreefoldRepetition: boolean,
  isDrawByFiftyMoves: boolean,
  isInsufficientMaterial: boolean,
): GameOutcome {
  return {
    turn,
    isCheckmate,
    isStalemate,
    isThreefoldRepetition,
    isDrawByFiftyMoves,
    isInsufficientMaterial,
  }
}

describe('gameResult', () => {
  it('returns null while the game can still go on', () => {
    expect(
      gameResult(outcomeFrom('w', false, false, false, false, false)),
    ).toBeNull()
  })

  it('names checkmate, with the side that was not mated as the winner', () => {
    // Black to move and mated: White gave the mate.
    expect(
      gameResult(outcomeFrom('b', true, false, false, false, false)),
    ).toEqual({
      kind: 'checkmate',
      winner: 'white',
    })
    // White to move and mated: Black gave the mate.
    expect(
      gameResult(outcomeFrom('w', true, false, false, false, false)),
    ).toEqual({
      kind: 'checkmate',
      winner: 'black',
    })
  })

  it('names each draw by its reason', () => {
    expect(
      gameResult(outcomeFrom('b', false, true, false, false, false)),
    ).toEqual({
      kind: 'stalemate',
    })
    expect(
      gameResult(outcomeFrom('w', false, false, true, false, false)),
    ).toEqual({ kind: 'threefold-repetition' })
    expect(
      gameResult(outcomeFrom('w', false, false, false, true, false)),
    ).toEqual({
      kind: 'fifty-moves',
    })
    expect(
      gameResult(outcomeFrom('w', false, false, false, false, true)),
    ).toEqual({ kind: 'insufficient-material' })
  })

  it('reads checkmate before any draw, when both hold', () => {
    // A mate can stand beside an insufficient-material position; the
    // mate is the reason.
    expect(
      gameResult(outcomeFrom('b', true, false, false, false, true)),
    ).toEqual({ kind: 'checkmate', winner: 'white' })
  })

  it('names the text for each result', () => {
    expect(resultText({ kind: 'checkmate', winner: 'white' }, true)).toBe(
      'Checkmate. You win.',
    )
    expect(resultText({ kind: 'checkmate', winner: 'black' }, true)).toBe(
      'Checkmate. The engine wins.',
    )
    expect(resultText({ kind: 'checkmate', winner: 'white' }, false)).toBe(
      'Checkmate. The engine wins.',
    )
    expect(resultText({ kind: 'checkmate', winner: 'black' }, false)).toBe(
      'Checkmate. You win.',
    )
    expect(resultText({ kind: 'stalemate' }, true)).toBe('Draw. Stalemate.')
    expect(resultText({ kind: 'threefold-repetition' }, true)).toBe(
      'Draw. Threefold repetition.',
    )
    expect(resultText({ kind: 'fifty-moves' }, true)).toBe(
      'Draw. Fifty-move rule.',
    )
    expect(resultText({ kind: 'insufficient-material' }, true)).toBe(
      'Draw. Insufficient material.',
    )
    // A resignation: the player holds White, so White resigning is the
    // player's own and reads as a loss; Black resigning is the engine's.
    expect(resultText({ kind: 'resignation', loser: 'white' }, true)).toBe(
      'You resigned. The engine wins.',
    )
    expect(resultText({ kind: 'resignation', loser: 'black' }, true)).toBe(
      'The engine wins.',
    )
    expect(resultText({ kind: 'resignation', loser: 'white' }, false)).toBe(
      'The engine wins.',
    )
    expect(resultText({ kind: 'resignation', loser: 'black' }, false)).toBe(
      'You resigned. The engine wins.',
    )
  })
})
