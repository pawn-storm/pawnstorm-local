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
 *
 * A test can publish its own engine on `window.pawnstormEngine` before the
 * app starts; the hook then adopts it instead of starting a real Stockfish
 * worker. That is how the end-to-end tests reach positions where both sides
 * move without waiting for the real engine (see e2e/highlights.spec.ts).
 */
export function useEngine(): ChessEngine | null {
  const [engine, setEngine] = useState<ChessEngine | null>(null)

  useEffect(() => {
    const hook = window as unknown as { pawnstormEngine?: ChessEngine }
    // A test may publish its engine first: adopt it rather than start a
    // real one. Nothing disposes an adopted engine — it was created by the
    // test, and the test owns its lifetime; the hook only removes its own
    // window entry on unmount.
    const published = hook.pawnstormEngine
    const engine = published ?? createEngine()
    if (published === undefined) {
      hook.pawnstormEngine = engine
      // Nothing in the app awaits `ready`; a failed load is reported
      // through the status stream. The no-op catch stops the rejection
      // from surfacing as an uncaught promise rejection; `bestMove` still
      // awaits `ready`.
      engine.ready.catch(() => undefined)
    }
    setEngine(engine)
    return () => {
      if (published === undefined) engine.dispose()
      delete hook.pawnstormEngine
    }
  }, [])

  return engine
}
