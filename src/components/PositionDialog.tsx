import { useEffect, useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import { useDialogFocus } from './useDialogFocus'
import { pastedPositionFrom } from '../game/position'

export type PositionDialogProps = {
  /**
   * Called with the pasted FEN when the player starts a game from it;
   * the page opens the new game on the position.
   */
  onStart: (fen: string) => void
  /** Called when the dialog is cancelled (the button or Escape). */
  onCancel: () => void
  /** The control focus returns to when the dialog closes. */
  returnFocusRef?: RefObject<HTMLElement | null>
}

/**
 * The dialog the "Start from position" button opens: a real modal
 * (`role="dialog"` with a label) holding a field to paste a FEN into,
 * with a Start button and a Cancel button. Focus moves into the field
 * when it opens, so a pasted FEN is one paste away. A valid FEN starts
 * a new game from it; an invalid one shows an error beside the field
 * and changes nothing; cancelling — with the Cancel button or Escape —
 * changes nothing.
 */
export function PositionDialog({
  onStart,
  onCancel,
  returnFocusRef,
}: PositionDialogProps) {
  const ref = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogRef, returnFocusRef)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Focus moves into the field once the dialog is on screen, so the
  // player can paste the FEN straight away.
  useEffect(() => {
    ref.current?.focus()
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

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    const position = pastedPositionFrom(text)
    if (position.ok) {
      onStart(position.fen)
      return
    }
    setError(
      position.reason === 'missing'
        ? 'Paste a FEN to start from.'
        : 'That is not a FEN the game can start from.',
    )
  }

  return (
    <div className="resign-overlay">
      <div
        ref={dialogRef}
        className="resign-dialog position-dialog"
        data-testid="position-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Start from position"
        tabIndex={-1}
      >
        <form className="position-form" onSubmit={submit}>
          <label className="position-label" htmlFor="position-input">
            Paste a FEN:
          </label>
          <input
            ref={ref}
            id="position-input"
            className="position-input"
            data-testid="position-input"
            type="text"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              // The error belongs to the text as it was: a new keystroke
              // clears it, and the next press of Start reads it again.
              setError(null)
            }}
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : 'position-error'}
            autoComplete="off"
            spellCheck={false}
          />
          {error !== null && (
            <p
              id="position-error"
              className="position-error"
              data-testid="position-error"
              role="alert"
            >
              {error}
            </p>
          )}
          <div className="position-actions">
            <button
              type="submit"
              className="position-start"
              data-testid="position-start"
            >
              Start
            </button>
            <button
              type="button"
              className="position-cancel"
              data-testid="position-cancel"
              onClick={onCancel}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
