/**
 * Where the keyboard focus cursor sits on the board.
 *
 * The cursor is a screen position — a row and column counted from the
 * top-left of the board as drawn — not a square: "up" always moves the
 * cursor up the screen whichever way the board is flipped and whichever
 * colour the player holds (PSL-22). Flipping the board therefore leaves
 * the cursor where it is on the screen; only the square under it changes.
 */

/** A screen position on the board: {row: 0, col: 0} is the top-left. */
export type Cursor = {
  row: number
  col: number
}

/** One of the four arrow-key directions, in screen terms. */
export type CursorDirection = 'up' | 'down' | 'left' | 'right'

/** The side the board is drawn from; the screen is a rotation of it. */
export type BoardOrientation = 'white' | 'black'

/** The cursor starts on the square at the screen's bottom-left. */
export const DEFAULT_CURSOR: Cursor = { row: 7, col: 0 }

const SIZE = 8

/**
 * The square under a cursor position, e.g. 'a1' for the screen's
 * bottom-left when the board is drawn white-side down, 'h8' when drawn
 * black-side down (the screen is the board turned 180°, so its bottom
 * row is the board's first rank and its left column is the h file).
 */
export function squareAt(
  cursor: Cursor,
  orientation: BoardOrientation,
): string {
  const { row, col } = cursor
  if (row < 0 || row > 7 || col < 0 || col > 7) {
    throw new RangeError(`cursor position out of range: ${row},${col}`)
  }
  const rank = orientation === 'white' ? 8 - row : row + 1
  const fileIndex = orientation === 'white' ? col : 7 - col
  const file = String.fromCharCode('a'.charCodeAt(0) + fileIndex)
  return `${file}${rank}`
}

/**
 * The cursor position a square sits at, the inverse of squareAt — or
 * null if the square is not on the board (it cannot be reached).
 */
export function cursorFor(
  square: string,
  orientation: BoardOrientation,
): Cursor | null {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0)
  const rank = Number(square[1])
  if (!Number.isInteger(rank) || file < 0 || file > 7 || rank < 1 || rank > 8) {
    return null
  }
  const row = orientation === 'white' ? 8 - rank : rank - 1
  const col = orientation === 'white' ? file : 7 - file
  return { row, col }
}

/**
 * The cursor position one step in a direction, clamped at the board's
 * edges: from the top row "up" stays put, from the left edge "left"
 * stays put.
 */
export function moveCursor(cursor: Cursor, direction: CursorDirection): Cursor {
  let { row, col } = cursor
  if (direction === 'up') row = Math.max(0, row - 1)
  else if (direction === 'down') row = Math.min(SIZE - 1, row + 1)
  else if (direction === 'left') col = Math.max(0, col - 1)
  else col = Math.min(SIZE - 1, col + 1)
  return { row, col }
}
