/**
 * Unit tests for the hint wording (PSL-19): the words the hint text is
 * built from, for every piece, a promotion, and a move that no longer
 * belongs to its position.
 */

import { describe, expect, it } from 'vitest'
import { HINT_ARROW_COLOR, hintArrowFor, hintTextFor } from './hint'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('hintTextFor', () => {
  it('names the piece in lowercase words, as the story asks', () => {
    expect(hintTextFor(START_FEN, 'g1f3')).toBe('Hint: knight from g1 to f3')
  })

  it('calls a pawn move a pawn, as in the story example', () => {
    expect(hintTextFor(START_FEN, 'e2e4')).toBe('Hint: pawn from e2 to e4')
  })

  it('names every other piece by its word', () => {
    // The back-rank pieces are hemmed in by the start position, so each
    // word is checked from a position where the piece can actually move.
    const openFen = '4k3/8/8/8/8/8/4P3/RNBQK3 w - - 0 1'
    expect(hintTextFor(openFen, 'c1f4')).toBe('Hint: bishop from c1 to f4')
    expect(hintTextFor(openFen, 'd1d6')).toBe('Hint: queen from d1 to d6')
    expect(hintTextFor(openFen, 'a1a4')).toBe('Hint: rook from a1 to a4')
    expect(hintTextFor(START_FEN, 'a1a4')).toBeNull() // blocked, not legal
    // A king has no legal move from the start, so its word is checked
    // from a position where one does.
    const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'
    expect(hintTextFor(fen, 'e1d1')).toBe('Hint: king from e1 to d1')
  })

  it('names the piece a promoting pawn becomes', () => {
    const fen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'
    expect(hintTextFor(fen, 'a7a8q')).toBe('Hint: queen from a7 to a8')
    expect(hintTextFor(fen, 'a7a8n')).toBe('Hint: knight from a7 to a8')
  })

  it('carries no text for a move that is not legal in the position', () => {
    expect(hintTextFor(START_FEN, 'e2e5')).toBeNull()
    expect(hintTextFor(START_FEN, 'e7e5')).toBeNull() // not White's move
    expect(hintTextFor(START_FEN, 'zz')).toBeNull()
    expect(hintTextFor('not a fen', 'g1f3')).toBeNull()
  })
})

describe('hintArrowFor', () => {
  it('draws the arrow from the move squares in the hint colour', () => {
    expect(hintArrowFor(START_FEN, 'g1f3')).toEqual({
      startSquare: 'g1',
      endSquare: 'f3',
      color: HINT_ARROW_COLOR,
    })
  })

  it('draws nothing for a move that is not legal or not a move', () => {
    expect(hintArrowFor(START_FEN, 'e2e5')).toBeNull()
    expect(hintArrowFor(START_FEN, 'zz')).toBeNull()
    expect(hintArrowFor('not a fen', 'g1f3')).toBeNull()
  })
})
