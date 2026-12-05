import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { START_FEN } from './position'

describe('START_FEN', () => {
  it('is the standard starting position with white to move', () => {
    const game = new Chess(START_FEN)
    expect(game.turn()).toBe('w')
    expect(game.moves()).toHaveLength(20)
  })
})
