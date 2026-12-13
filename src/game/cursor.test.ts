/**
 * Unit tests for the keyboard cursor's screen maths (PSL-22): which
 * square sits under a screen position in each orientation, the inverse
 * mapping, and the arrow steps with their edge clamping.
 */

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CURSOR,
  cursorFor,
  moveCursor,
  squareAt,
  type Cursor,
} from './cursor'

describe('squareAt', () => {
  it('reads the screen bottom-left as a1 when the board is white-side down', () => {
    expect(squareAt({ row: 7, col: 0 }, 'white')).toBe('a1')
  })

  it('reads the screen bottom-left as h8 when the board is black-side down', () => {
    // The screen is the board turned 180°, so the bottom-left corner
    // carries the far corner of the first rank.
    expect(squareAt({ row: 7, col: 0 }, 'black')).toBe('h8')
  })

  it('walks a whole screen row across the board', () => {
    // White-side down the top row is rank 8 from a8 to h8.
    expect(squareAt({ row: 0, col: 0 }, 'white')).toBe('a8')
    expect(squareAt({ row: 0, col: 7 }, 'white')).toBe('h8')
    // Black-side down the same screen row is rank 1 from h1 to a1.
    expect(squareAt({ row: 0, col: 0 }, 'black')).toBe('h1')
    expect(squareAt({ row: 0, col: 7 }, 'black')).toBe('a1')
  })

  it('maps every screen square to the board square of the same corner', () => {
    // Every one of the 64 screen positions maps to a distinct board
    // square, in both orientations.
    const squares = new Set<string>()
    for (const orientation of ['white', 'black'] as const) {
      const seen = new Set<string>()
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const square = squareAt({ row, col }, orientation)
          expect(seen.has(square)).toBe(false)
          seen.add(square)
          squares.add(square)
        }
      }
    }
    expect(squares.size).toBe(64)
  })

  it('refuses a position off the board', () => {
    expect(() => squareAt({ row: 8, col: 0 }, 'white')).toThrow(RangeError)
    expect(() => squareAt({ row: 0, col: -1 }, 'white')).toThrow(RangeError)
  })
})

describe('cursorFor', () => {
  it('undoes squareAt in both orientations', () => {
    for (const orientation of ['white', 'black'] as const) {
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const cursor: Cursor = { row, col }
          const square = squareAt(cursor, orientation)
          expect(cursorFor(square, orientation)).toEqual(cursor)
        }
      }
    }
  })

  it('places a square the same way the screen draws it', () => {
    // White-side down, e2 sits on the second row from the bottom, fifth
    // column from the left; e7 on the seventh row.
    expect(cursorFor('e2', 'white')).toEqual({ row: 6, col: 4 })
    expect(cursorFor('e7', 'white')).toEqual({ row: 1, col: 4 })
    // Black-side down the same squares sit on the mirrored rows.
    expect(cursorFor('e2', 'black')).toEqual({ row: 1, col: 3 })
    expect(cursorFor('e7', 'black')).toEqual({ row: 6, col: 3 })
  })

  it('returns null for a square that is not on the board', () => {
    expect(cursorFor('e9', 'white')).toBeNull()
    expect(cursorFor('i4', 'white')).toBeNull()
    expect(cursorFor('', 'white')).toBeNull()
  })
})

describe('DEFAULT_CURSOR', () => {
  it('starts on the screen bottom-left, which is a1 for White', () => {
    expect(squareAt(DEFAULT_CURSOR, 'white')).toBe('a1')
  })
})

describe('moveCursor', () => {
  it('moves up and down the screen a whole row at a time', () => {
    expect(moveCursor({ row: 4, col: 4 }, 'up')).toEqual({ row: 3, col: 4 })
    expect(moveCursor({ row: 4, col: 4 }, 'down')).toEqual({ row: 5, col: 4 })
  })

  it('moves left and right the screen a column at a time', () => {
    expect(moveCursor({ row: 4, col: 4 }, 'left')).toEqual({ row: 4, col: 3 })
    expect(moveCursor({ row: 4, col: 4 }, 'right')).toEqual({ row: 4, col: 5 })
  })

  it('clamps at every edge instead of leaving the board', () => {
    expect(moveCursor({ row: 0, col: 0 }, 'up')).toEqual({ row: 0, col: 0 })
    expect(moveCursor({ row: 0, col: 0 }, 'left')).toEqual({ row: 0, col: 0 })
    expect(moveCursor({ row: 7, col: 7 }, 'down')).toEqual({ row: 7, col: 7 })
    expect(moveCursor({ row: 7, col: 7 }, 'right')).toEqual({ row: 7, col: 7 })
  })

  it('always moves up the screen whichever way the board is flipped', () => {
    // The cursor is a screen position: "up" means the same screen step
    // in both orientations, and only the square under it changes.
    const cursor: Cursor = { row: 3, col: 3 }
    const up = moveCursor(cursor, 'up')
    expect(up).toEqual({ row: 2, col: 3 })
    expect(squareAt(up, 'white')).toBe('d6')
    expect(squareAt(up, 'black')).toBe('e3')
  })
})
