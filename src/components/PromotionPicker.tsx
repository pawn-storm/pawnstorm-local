import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** The promotion pieces offered, in the order the picker shows them. */
const PIECES = ['queen', 'rook', 'bishop', 'knight'] as const

export type PromotionPiece = (typeof PIECES)[number]

/** The UCI letters the picker's choices carry. */
export type PromotionLetter = 'q' | 'r' | 'b' | 'n'

export type PromotionPickerProps = {
  /**
   * Where the promotion square sits, in viewport pixels: the board
   * measures the square and hands over the numbers, so the picker
   * places itself over or beside the square and clamps inside the
   * window.
   */
  square: { top: number; left: number; size: number }
  /** Called with the chosen piece's UCI letter (`q`, `r`, `b`, `n`). */
  onChoose: (piece: PromotionLetter) => void
  /** Called when the picker is cancelled (Escape or a press outside). */
  onCancel: () => void
}

/** Each piece's UCI letter, the shape Game.move takes. */
const LETTERS: Record<PromotionPiece, PromotionLetter> = {
  queen: 'q',
  rook: 'r',
  bishop: 'b',
  knight: 'n',
}

const MARGIN = 8

/** Clamps a value into the window, keeping `MARGIN` from every edge. */
function clamp(value: number, max: number): number {
  return Math.min(Math.max(MARGIN, value), Math.max(MARGIN, max))
}

/**
 * The picker a promotion opens: a real dialog holding the four pieces a
 * pawn may become, each a real `<button>`. Choosing one hands its letter
 * to the board; Escape or a press outside the picker cancels it, leaving
 * the pawn where it was and the turn with the player.
 *
 * The picker opens over the promotion square, or beside it when the
 * square is too near the edge of the viewport to cover. Once laid out
 * the picker clamps itself inside the viewport at every size.
 */
export function PromotionPicker({
  square,
  onChoose,
  onCancel,
}: PromotionPickerProps) {
  const ref = useRef<HTMLDivElement>(null)
  // The first piece button (the queen) receives the focus when the
  // picker opens, so a keyboard player is already on the choices and
  // Tab reaches the rest of them.
  const firstButtonRef = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number }>({
    top: square.top,
    left: square.left,
  })

  useEffect(() => {
    firstButtonRef.current?.focus()
  }, [])

  // The initial position above is made before the picker has a size;
  // now that it is laid out, place it over or beside the promotion
  // square and keep every edge inside the viewport.
  useLayoutEffect(() => {
    const node = ref.current
    if (node === null) return
    const { width, height } = node.getBoundingClientRect()
    const maxTop = window.innerHeight - height - MARGIN
    const maxLeft = window.innerWidth - width - MARGIN
    // Over the promotion square when it fits; otherwise beside it —
    // below when the square is on the top rank, above when on the last
    // one, and never off the window.
    const below = square.top + square.size + 4
    const above = square.top - height - 4
    const top =
      square.top <= maxTop
        ? square.top
        : below <= maxTop
          ? below
          : Math.max(MARGIN, above)
    setPosition({ top, left: clamp(square.left, maxLeft) })
  }, [square.top, square.left, square.size])

  // Escape cancels: the picker is the only promotion on screen, so every
  // Escape belongs to it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  // A press outside the picker cancels it. The press that opened the
  // picker has finished by the time this listener is attached (the
  // timeout lets it finish), so only a later outside press reaches here.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const node = ref.current
      if (node !== null && !node.contains(event.target as Node)) onCancel()
    }
    const timer = window.setTimeout(() => {
      window.addEventListener('pointerdown', onPointerDown)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [onCancel])

  return (
    <div
      ref={ref}
      className="promotion-picker"
      data-testid="promotion-picker"
      role="dialog"
      aria-label="Choose a piece"
      style={{ top: position.top, left: position.left }}
      // A press inside the picker is the player choosing, not cancelling.
      onPointerDown={(event) => event.stopPropagation()}
    >
      {PIECES.map((piece, index) => (
        <button
          key={piece}
          ref={index === 0 ? firstButtonRef : undefined}
          type="button"
          className="promotion-choice"
          data-testid={`promote-to-${piece}`}
          data-piece={piece[0].toUpperCase()}
          aria-label={`Promote to ${piece}`}
          onClick={() => onChoose(LETTERS[piece])}
        >
          {piece[0].toUpperCase()}
        </button>
      ))}
    </div>
  )
}
