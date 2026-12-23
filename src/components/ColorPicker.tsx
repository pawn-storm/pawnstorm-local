import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { useDialogFocus } from './useDialogFocus'

export type ColorPickerProps = {
  /** The colour currently chosen, preselected in the picker. */
  value: 'white' | 'black'
  /**
   * Called with the colour the player chose; the new game starts on the
   * decision.
   */
  onChoose: (color: 'white' | 'black') => void
  /** Called when the picker is cancelled (the button or Escape). */
  onCancel: () => void
  /** The control focus returns to when the picker closes. */
  returnFocusRef?: RefObject<HTMLElement | null>
}

/**
 * The confirmation the New game button opens: a real modal (`role="dialog"`
 * with a label) asking which colour to play, with a White and a Black
 * button and a Cancel button. The current choice is preselected; focus
 * moves into the dialog when it opens. Choosing a colour starts the new
 * game on it; cancelling — with the Cancel button or Escape — changes
 * nothing.
 */
export function ColorPicker({
  value,
  onChoose,
  onCancel,
  returnFocusRef,
}: ColorPickerProps) {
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
        className="resign-dialog color-dialog"
        data-testid="color-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Choose your colour"
        tabIndex={-1}
      >
        <p className="resign-question">Play as:</p>
        <div className="color-choice-row">
          <button
            type="button"
            className="color-choice"
            data-testid="choose-white"
            aria-pressed={value === 'white'}
            onClick={() => onChoose('white')}
          >
            White
          </button>
          <button
            type="button"
            className="color-choice"
            data-testid="choose-black"
            aria-pressed={value === 'black'}
            onClick={() => onChoose('black')}
          >
            Black
          </button>
        </div>
        <button
          type="button"
          className="resign-cancel"
          data-testid="color-cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
