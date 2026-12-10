import { useEffect, useRef, useState } from 'react'
import { validateFen } from 'chess.js'

export type StartPositionDialogProps = {
  /**
   * The position the page loaded from the link's FEN parameter, shown
   * in the field so the player can start from it again or edit it.
   */
  initialFen?: string
  /** Called with the pasted text when it is a position to start from. */
  onStart: (fen: string) => void
  /** Called when the player cancels (the button or Escape). */
  onCancel: () => void
}

/**
 * The dialog the "Start from position" button opens (PSL-21): a real
 * modal (`role="dialog"` with a label) holding a field to paste a FEN
 * and a Start button. Focus moves into the field when the dialog opens;
 * pressing Start with a position chess.js accepts calls `onStart` with
 * it, and with one it refuses an error is shown next to the field and
 * nothing changes. Escape or the Cancel button cancels and changes
 * nothing.
 */
export function StartPositionDialog({
  initialFen,
  onStart,
  onCancel,
}: StartPositionDialogProps) {
  const fieldRef = useRef<HTMLInputElement>(null)
  const [fen, setFen] = useState(initialFen ?? '')
  const [error, setError] = useState<string | null>(null)

  // Focus moves into the field once the dialog is on screen, so the
  // player can paste straight away.
  useEffect(() => {
    fieldRef.current?.focus()
  }, [])

  // Escape cancels: the dialog is the only modal on screen, so every
  // Escape belongs to it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  const handleStart = (): void => {
    const text = fen.trim()
    if (!validateFen(text).ok) {
      setError(
        'That is not a valid chess position. Check the FEN and try again.',
      )
      return
    }
    onStart(text)
  }

  return (
    <div className="start-overlay">
      <div
        className="start-dialog"
        data-testid="start-position-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Start from a position"
      >
        <label className="start-label" htmlFor="start-position-fen">
          Paste a FEN
        </label>
        <input
          ref={fieldRef}
          id="start-position-fen"
          type="text"
          className="start-input"
          data-testid="start-position-input"
          value={fen}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : 'start-position-error'}
          onChange={(event) => {
            setFen(event.target.value)
            setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleStart()
          }}
        />
        {error !== null && (
          <p
            className="start-error"
            data-testid="start-position-error"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="start-buttons">
          <button
            type="button"
            className="start-confirm"
            data-testid="start-position-confirm"
            onClick={handleStart}
          >
            Start
          </button>
          <button
            type="button"
            className="start-cancel"
            data-testid="start-position-cancel"
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
