/**
 * Unit tests for the announcement wording (PSL-22): the accessible
 * names of squares, and the line each move is announced as — the
 * player's and the engine's, plus the promotion variant.
 */

import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { moveAnnouncement, squareName } from './announce'

describe('squareName', () => {
  it('names an empty square by its coordinate alone', () => {
    expect(squareName('e2', null)).toBe('e2')
    expect(squareName('d4', null)).toBe('d4')
  })

  it('names an occupied square with the piece colour and word', () => {
    expect(squareName('e2', { t: 'p', c: 'w' })).toBe('e2, white pawn')
    expect(squareName('e7', { t: 'p', c: 'b' })).toBe('e7, black pawn')
  })

  it('names every piece by its word', () => {
    expect(squareName('d1', { t: 'q', c: 'w' })).toBe('d1, white queen')
    expect(squareName('b8', { t: 'n', c: 'b' })).toBe('b8, black knight')
    expect(squareName('c1', { t: 'b', c: 'w' })).toBe('c1, white bishop')
    expect(squareName('a8', { t: 'r', c: 'b' })).toBe('a8, black rook')
    expect(squareName('e8', { t: 'k', c: 'b' })).toBe('e8, black king')
  })
})

describe('moveAnnouncement', () => {
  it('announces the player move with the piece word and the destination', () => {
    const game = new Chess()
    game.move('e4')
    const move = game.history({ verbose: true })[0]
    expect(moveAnnouncement('You', move)).toBe('You played pawn to e4')
  })

  it('announces the engine move with the same wording', () => {
    const game = new Chess()
    game.move('e4')
    game.move('Nf6')
    const move = game.history({ verbose: true })[1]
    expect(moveAnnouncement('Engine', move)).toBe('Engine played knight to f6')
  })

  it('announces a promotion as promoting to the chosen piece', () => {
    const game = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')
    game.move({ from: 'a7', to: 'a8', promotion: 'q' })
    const move = game.history({ verbose: true })[0]
    expect(moveAnnouncement('You', move)).toBe('You promoted to a queen on a8')
    expect(moveAnnouncement('Engine', move)).toBe(
      'Engine promoted to a queen on a8',
    )
  })

  it('announces a capturing move by its destination like any other', () => {
    const game = new Chess('4k3/8/8/8/4p3/3P4/8/4K3 w - - 0 1')
    game.move({ from: 'd3', to: 'e4' })
    const move = game.history({ verbose: true })[0]
    expect(moveAnnouncement('You', move)).toBe('You played pawn to e4')
  })
})
