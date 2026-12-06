import { useEffect, useState } from 'react'
import { createEngine } from './engine'
import type { ChessEngine } from './engine'

/**
 * A hook for the rest of the app to use the one engine the page runs.
 *
 * The engine is created once per mount and shut down on unmount, so the page
 * never runs two workers. The instance is also published on `window` as
 * `window.pawnstormEngine` so Playwright can ask for a best move from a test
 * and watch the footer status, which the acceptance criteria are written
 * around; it is otherwise internal.
 */
export function useEngine(): ChessEngine {
  const [engine] = useState(() => createEngine())

  useEffect(() => {
    ;(window as unknown as { pawnstormEngine?: ChessEngine }).pawnstormEngine =
      engine
    // Nothing in the app awaits `ready`; a failed load is reported through
    // the status stream. The no-op catch stops the rejection from surfacing
    // as an uncaught promise rejection; `bestMove` still awaits `ready`.
    engine.ready.catch(() => undefined)
    return () => {
      engine.dispose()
      delete (window as unknown as { pawnstormEngine?: ChessEngine })
        .pawnstormEngine
    }
  }, [engine])

  return engine
}
