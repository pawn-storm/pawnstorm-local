import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BOARD_COLOURS,
  NOTATION_COLOURS,
  boardColoursFor,
  getSavedBoardColours,
  saveBoardColours,
} from './board-colours'

/** The WCAG contrast ratio of two `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((start) => {
      const value = parseInt(hex.slice(start, start + 2), 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

describe('board colours', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('has the four boards with the colours of the story', () => {
    expect(
      BOARD_COLOURS.map(({ name, light, dark }) => [name, light, dark]),
    ).toEqual([
      ['Classic', '#f0d9b5', '#b58863'],
      ['Ocean', '#dfeaf3', '#6d9bc3'],
      ['Forest', '#eeeed2', '#769656'],
      ['Dusk', '#cfd2e6', '#7c83b5'],
    ])
  })

  it.each(BOARD_COLOURS)(
    'gives the coordinates on $name a contrast of at least 4.5:1',
    ({ light, dark }) => {
      expect(contrast(NOTATION_COLOURS.light, light)).toBeGreaterThanOrEqual(
        4.5,
      )
      expect(contrast(NOTATION_COLOURS.dark, dark)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('is Classic when nothing was chosen', () => {
    expect(getSavedBoardColours()).toBe('classic')
  })

  it('remembers the choice', () => {
    saveBoardColours('forest')
    expect(getSavedBoardColours()).toBe('forest')
  })

  it('is Classic for a saved value that names no board', () => {
    localStorage.setItem('pawnstorm-board', 'neon')
    expect(getSavedBoardColours()).toBe('classic')
    expect(boardColoursFor(null).id).toBe('classic')
  })

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => saveBoardColours('dusk')).not.toThrow()
    expect(getSavedBoardColours()).toBe('classic')
  })
})
