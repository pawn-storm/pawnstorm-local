import { describe, expect, it } from 'vitest'
import { squareHighlights } from './highlights'

describe('squareHighlights', () => {
  it('marks the legal destinations on empty squares with dots', () => {
    const highlights = squareHighlights({ targets: ['e3', 'e4'] })
    expect(highlights.e3?.['data-highlight']).toBe('highlight-legal-move')
    expect(highlights.e4?.['data-highlight']).toBe('highlight-legal-move')
    // A centre dot, not a ring.
    expect(highlights.e3?.backgroundImage).toContain('radial-gradient')
  })

  it('marks a destination holding an enemy piece as a capture', () => {
    const highlights = squareHighlights({
      targets: ['d5'],
      pieceOn: (square) => square === 'd5',
    })
    expect(highlights.d5?.['data-highlight']).toBe('highlight-capture')
    expect(highlights.d5?.boxShadow).toContain('inset')
  })

  it('marks the last move squares with a fill', () => {
    const highlights = squareHighlights({
      lastMove: { from: 'e2', to: 'e4' },
    })
    expect(highlights.e2?.['data-highlight']).toBe('highlight-last-move')
    expect(highlights.e4?.['data-highlight']).toBe('highlight-last-move')
    expect(highlights.e4?.backgroundColor).toContain('rgba')
  })

  it('marks the checked king with a ring', () => {
    const highlights = squareHighlights({ checkedKing: 'e1' })
    expect(highlights.e1?.['data-highlight']).toBe('highlight-check')
    expect(highlights.e1?.boxShadow).toContain('inset')
  })

  it('lets the check highlight win over a last-move fill', () => {
    const highlights = squareHighlights({
      lastMove: { from: 'e7', to: 'e5' },
      checkedKing: 'e8',
    })
    // e8 was the from-square of the last move and is now in check.
    expect(highlights.e8?.['data-highlight']).toBe('highlight-check')
  })

  it('lets a capture win over the last-move fill', () => {
    const highlights = squareHighlights({
      targets: ['e4'],
      lastMove: { from: 'd2', to: 'e4' },
      pieceOn: (square) => square === 'e4',
    })
    expect(highlights.e4?.['data-highlight']).toBe('highlight-capture')
    // The from square keeps the fill.
    expect(highlights.d2?.['data-highlight']).toBe('highlight-last-move')
  })

  it('produces no highlights for an untouched board', () => {
    expect(squareHighlights({})).toEqual({})
  })
})
