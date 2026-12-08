import { useEffect, useRef } from 'react'

export type ResultDialogProps = {
  /**
   * The line naming the result, e.g. `Checkmate. You win.` or
   * `Draw. Stalemate.`; the game decides it.
   */
  text: string
  /** Called when the dialog is closed (the button or Escape). */
  onClose: () => void
}

/**
 * The dialog shown when the game is over: a real modal (`role="dialog"`
 * with a label) holding the result and a real `<button>` to close it.
 * Focus moves into the dialog when it opens; Escape or the button closes
 * it and the game's final position stays on the board behind.
 */
export function ResultDialog({ text, onClose }: ResultDialogProps) {
  const ref = useRef<HTMLDivElement>(null)

  // Focus moves into the dialog once it is on screen, so keyboard and
  // screen-reader users land on the result right away.
  useEffect(() => {
    ref.current?.focus()
  }, [])

  // Escape closes the dialog: it is the only modal on screen, so every
  // Escape belongs to it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="result-overlay">
      <div
        ref={ref}
        className="result-dialog"
        data-testid="result-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Game result"
        tabIndex={-1}
      >
        <p className="result-text" data-testid="result-text">
          {text}
        </p>
        <button
          type="button"
          className="result-close"
          data-testid="result-close"
          onClick={onClose}
        >
          Close
        </button>
      </div>
    </div>
  )
}
