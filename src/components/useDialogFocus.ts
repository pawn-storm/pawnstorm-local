import { useEffect } from 'react'
import type { RefObject } from 'react'

/** The controls a keyboard user can Tab to inside a dialog. */
const STOP_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'

/**
 * Where Tab goes from a dialog's stop. `index` is the focused stop's place
 * among the dialog's stops (-1 when focus is not on one, such as on the
 * dialog itself); `count` is how many stops there are. Returns the place
 * to move focus to, -1 when there is nothing to move to, or null when the
 * browser's own Tab is right because focus moves between two stops inside.
 */
export function dialogTabTarget(
  index: number,
  count: number,
  shift: boolean,
): number | null {
  if (count === 0) return -1
  if (shift) return index <= 0 ? count - 1 : null
  return index === -1 || index === count - 1 ? 0 : null
}

/**
 * Keeps keyboard focus inside an open dialog and gives it back on close.
 * Tab and Shift+Tab wrap round the dialog's own controls, and focus that
 * lands outside it is brought back in. When the dialog unmounts, focus
 * goes to the control in `returnRef`, if that control is still there and
 * enabled. Without a `returnRef`, focus is left where it is.
 */
export function useDialogFocus(
  dialogRef: RefObject<HTMLElement | null>,
  returnRef?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const dialog = dialogRef.current
    const stops = (): HTMLElement[] =>
      dialog === null
        ? []
        : Array.from(dialog.querySelectorAll<HTMLElement>(STOP_SELECTOR))

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || dialog === null) return
      const list = stops()
      const active = document.activeElement
      const index = list.findIndex((stop) => stop === active)
      const target = dialogTabTarget(index, list.length, event.shiftKey)
      if (target === null) return
      event.preventDefault()
      if (target >= 0) list[target]?.focus()
    }

    const onFocusIn = (event: FocusEvent) => {
      if (dialog === null || !(event.target instanceof Node)) return
      if (dialog.contains(event.target)) return
      stops()[0]?.focus()
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocusIn)
      const back = returnRef?.current ?? null
      if (back !== null && back.isConnected && !isDisabled(back)) back.focus()
    }
    // The refs are stable objects; the dialog is set up once, on opening.
  }, [dialogRef, returnRef])
}

function isDisabled(element: HTMLElement): boolean {
  return 'disabled' in element && element.disabled === true
}
