import type { CSSProperties } from 'react'
import type { Square } from 'chess.js'

/** The data-testids a highlight can carry, read by the tests. */
export const HIGHLIGHT_TEST_IDS = [
  'highlight-legal-move',
  'highlight-capture',
  'highlight-last-move',
  'highlight-check',
] as const

export type HighlightTestId = (typeof HIGHLIGHT_TEST_IDS)[number]

/**
 * One square's styling plus its test hook, keyed by square id. React
 * renders unknown `data-*` keys as attributes, and react-chessboard
 * spreads squareStyles onto the inner div of the square, so the hook
 * lands on the element inside [data-square].
 */
export type SquareHighlight = CSSProperties & {
  'data-highlight'?: HighlightTestId
}

export type SquareHighlights = Record<string, SquareHighlight>

/**
 * The overlay for every highlight the board should show: the legal
 * destinations of the selected square, the last played move and the
 * checked king. Destinations holding an enemy piece are marked as
 * captures so they look different from empty ones.
 *
 * A capture is drawn as a ring inside the square, a legal destination on
 * an empty square as a centre dot, the last move as a translucent fill
 * and check as a ring. Colours are fixed rather than themed, nor do they
 * change with the board's colours: they were chosen for the Classic
 * squares and read on the light and dark squares of the other boards too,
 * in the light and the dark page appearance.
 *
 * When a square carries more than one mark the loudest wins: check beats
 * a capture, which beats a plain dot, which beats the last-move fill.
 */
export function squareHighlights({
  targets = [],
  lastMove = null,
  checkedKing = null,
  pieceOn = () => false,
}: {
  targets?: Square[]
  lastMove?: { from: Square; to: Square } | null
  checkedKing?: Square | null
  /** Whether the square holds a piece of the other colour. */
  pieceOn?: (square: Square) => boolean
}): SquareHighlights {
  const highlights: SquareHighlights = {}

  const paint = (square: string, highlight: SquareHighlight) => {
    highlights[square] = { ...highlights[square], ...highlight }
  }

  if (lastMove) {
    for (const square of [lastMove.from, lastMove.to]) {
      paint(square, {
        backgroundColor: 'rgba(255, 213, 0, 0.42)',
        'data-highlight': 'highlight-last-move',
      })
    }
  }

  for (const square of targets) {
    if (pieceOn(square)) {
      paint(square, {
        boxShadow: 'inset 0 0 0 4px rgba(200, 42, 42, 0.85)',
        'data-highlight': 'highlight-capture',
      })
    } else {
      paint(square, {
        backgroundImage:
          'radial-gradient(circle, rgba(30, 34, 26, 0.55) 26%, transparent 28%)',
        'data-highlight': 'highlight-legal-move',
      })
    }
  }

  if (checkedKing) {
    paint(checkedKing, {
      boxShadow:
        'inset 0 0 0 5px rgba(214, 40, 40, 0.9), inset 0 0 14px 6px rgba(214, 40, 40, 0.55)',
      'data-highlight': 'highlight-check',
    })
  }

  return highlights
}
