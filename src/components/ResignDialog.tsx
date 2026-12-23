import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { useDialogFocus } from './useDialogFocus'

export type ResignDialogProps = {
  /** Called when the player confirms the resignation. */
  onResign: () => void
  /** Called when the player cancels (the button or Escape). */
  onCancel: () => void
  /** The control focus returns to when the dialog closes. */
  returnFocusRef?: RefObject<HTMLElement | null>
}

/**
 * The confirmation the Resign button opens: a real modal (`role="dialog"`
 * with a label) asking whether the player really means to resign, with a
 * Resign button and a Cancel button. Focus moves into the dialog when it
 * opens; confirming resigns the game and cancelling — with the Cancel
 * button or Escape — changes nothing.
 */
export function ResignDialog({
  onResign,
  onCancel,
  returnFocusRef,
}: ResignDialogProps) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref, returnFocusRef)

  // Focus moves into the dialog once it is on screen, so keyboard and
  // screen-reader users land on the question right away.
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

  return (
    <div className="resign-overlay">
      <div
        ref={ref}
        className="resign-dialog"
        data-testid="resign-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Resign this game?"
        tabIndex={-1}
      >
        <p className="resign-question" data-testid="resign-question">
          Resign this game?
        </p>
        <button
          type="button"
          className="resign-confirm"
          data-testid="resign-confirm"
          onClick={onResign}
        >
          Resign
        </button>
        <button
          type="button"
          className="resign-cancel"
          data-testid="resign-cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
