import { useEffect, useState } from 'react'
import { createEngine } from './engine'
import type { ChessEngine } from './engine'

/**
 * A hook for the rest of the app to use the one engine the page runs.
 *
 * The engine is created inside the effect, so every mount — including each
 * StrictMode double-run in development — gets a fresh instance, and
 * shutdown on unmount never leaves the page holding a disposed engine: a
 * state-cached instance would be republished to `window.pawnstormEngine`
 * after its cleanup disposed it. The first render sees `null` and the board
 * renders without the engine; the hook hands out the engine only once its
 * effect has created it. The engine is also published on `window` so
 * Playwright can ask for a best move from a test and watch the footer
 * status, which the acceptance criteria are written around; it is otherwise
 * internal.
 */
export function useEngine(): ChessEngine | null {
  const [engine, setEngine] = useState<ChessEngine | null>(null)

  useEffect(() => {
    const engine = createEngine()
    setEngine(engine)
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
  }, [])

  return engine
}
