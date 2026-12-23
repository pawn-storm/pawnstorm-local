import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'

export type MoreMenuProps = {
  /** The less frequent controls, shown in the panel while it is open. */
  children: ReactNode
  /**
   * Whether the panel is open, for a page that needs to open or close it
   * itself (such as to make way for a dialog). Left out, the menu keeps
   * its own state.
   */
  open?: boolean
  /** Called with the new state whenever the menu opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Ref to the More button, for a page that returns focus to it. */
  buttonRef?: RefObject<HTMLButtonElement | null>
}

/**
 * The More button (PSL-28): one disclosure button that opens a panel of
 * the less frequent controls, laid over the page. The panel is mounted
 * only while it is open, so its controls are neither on screen nor in
 * the tab order while it is closed. Escape or a press outside the
 * button and the panel closes it and returns focus to the button.
 */
export function MoreMenu({
  children,
  open: openProp,
  onOpenChange,
  buttonRef: buttonRefProp,
}: MoreMenuProps) {
  const [ownOpen, setOwnOpen] = useState(false)
  const open = openProp ?? ownOpen
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setOwnOpen(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  const panelId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const ownButtonRef = useRef<HTMLButtonElement>(null)
  const buttonRef = buttonRefProp ?? ownButtonRef

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      if (wrapRef.current?.contains(event.target) === true) return
      setOpen(false)
      // The press itself moves focus, after this handler: onto the control
      // pressed, or onto nothing when the press landed on the page. Focus
      // goes back to the More button only in the second case, so it never
      // takes focus from a control or a dialog the press opened.
      window.setTimeout(() => {
        const active = document.activeElement
        if (active === null || active === document.body) {
          buttonRef.current?.focus()
        }
      }, 0)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open, setOpen, buttonRef])

  return (
    <div className="more" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="more-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        More
      </button>
      {open && (
        <div
          id={panelId}
          className="more-panel"
          data-testid="more-panel"
          role="group"
          aria-label="More controls"
        >
          {children}
        </div>
      )}
    </div>
  )
}
