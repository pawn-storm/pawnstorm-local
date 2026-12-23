/** The colours a player can give the board (issue #40). */
export const BOARD_COLOURS = [
  { id: 'classic', name: 'Classic', light: '#f0d9b5', dark: '#b58863' },
  { id: 'ocean', name: 'Ocean', light: '#dfeaf3', dark: '#6d9bc3' },
  { id: 'forest', name: 'Forest', light: '#eeeed2', dark: '#769656' },
  { id: 'dusk', name: 'Dusk', light: '#cfd2e6', dark: '#7c83b5' },
] as const

export type BoardColours = (typeof BOARD_COLOURS)[number]
export type BoardColoursId = BoardColours['id']

/**
 * The colours of the coordinate labels, on every board: each reaches a
 * 4.5:1 contrast ratio against the square it sits on. The dark square's
 * label is dark too, because a light one cannot reach the ratio.
 */
export const NOTATION_COLOURS = { light: '#2f3a28', dark: '#14180f' } as const

const STORAGE_KEY = 'pawnstorm-board'

/** The board with this id, or Classic when there is none. */
export function boardColoursFor(id: string | null): BoardColours {
  return BOARD_COLOURS.find((board) => board.id === id) ?? BOARD_COLOURS[0]
}

/**
 * The saved choice. Classic when the player has never chosen or storage is
 * not available (private browsing, blocked cookies).
 */
export function getSavedBoardColours(): BoardColoursId {
  try {
    return boardColoursFor(localStorage.getItem(STORAGE_KEY)).id
  } catch {
    return BOARD_COLOURS[0].id
  }
}

/** Remembers the player's choice so the next page load uses it. */
export function saveBoardColours(id: BoardColoursId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // Storage is unavailable; the choice simply is not remembered.
  }
}
