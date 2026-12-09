/**
 * Tests for the `useEngine` hook's lifecycle. The engine factory is stubbed
 * (the real one loads a Stockfish wasm worker, which needs a browser), so
 * these tests exercise the hook itself: every mount gets a fresh engine, and
 * a StrictMode double-mount in development never leaves the page holding a
 * disposed engine published on window.
 */

import { act, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEngine } from './use-engine'
import type { ChessEngine } from './engine'

/** An engine stand-in that records when it was disposed. */
type FakeEngine = ChessEngine & { disposed: () => boolean }

/** The hook publishes the engine on window for Playwright; see use-engine.ts. */
type WindowWithEngine = Window & { pawnstormEngine?: ChessEngine }

const window_ = window as WindowWithEngine

function fakeEngine(): FakeEngine {
  let disposed = false
  const engine = {
    ready: Promise.resolve(),
    bestMove: async () => 'e2e4',
    hintMove: async () => null,
    setStrengthLevel: () => {},
    onStatusChange: (listener) => {
      listener('ready')
      return () => {}
    },
    dispose: () => {
      disposed = true
    },
    disposed: () => disposed,
  } satisfies FakeEngine
  return engine
}

const { engines } = vi.hoisted(() => ({ engines: [] as unknown[] }))

vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>()
  return {
    ...actual,
    createEngine: () => {
      const engine = fakeEngine()
      engines.push(engine)
      return engine
    },
  }
})

describe('useEngine', () => {
  beforeEach(() => {
    engines.length = 0
  })

  it('publishes a live engine on window under StrictMode double-mount', async () => {
    const { result } = renderHook(() => useEngine(), { wrapper: StrictMode })
    await act(async () => {
      await result.current?.ready
    })

    // The hook created one engine per effect run; StrictMode runs effects
    // twice in development, so two engines exist and only the second is live.
    expect(engines).toHaveLength(2)
    const [first, second] = engines as (ChessEngine & {
      disposed: () => boolean
    })[]
    expect(first).not.toBe(second)
    expect(first.disposed()).toBe(true)
    expect(second.disposed()).toBe(false)

    // The engine on window is the live one, and it answers searches instead
    // of rejecting with a disposed-engine error.
    const engine = window_.pawnstormEngine
    expect(engine).toBe(result.current)
    expect(engine).toBe(second)
    await expect(
      engine?.bestMove(
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      ),
    ).resolves.toBe('e2e4')
  })

  it('adopts a test engine published on window before the app starts', async () => {
    // The e2e tests that play both sides (see e2e/highlights.spec.ts)
    // publish their own engine; the hook must use it instead of starting a
    // real Stockfish worker over it.
    const adopted = fakeEngine()
    window_.pawnstormEngine = adopted

    const { result, unmount } = renderHook(() => useEngine())
    await act(async () => {
      await result.current?.ready
    })

    // The hook adopted the published engine instead of building another:
    // the factory was never reached.
    expect(engines).toHaveLength(0)

    unmount()
    // The hook removes its window entry but leaves the engine itself
    // alone; the test owns it.
    expect(window_.pawnstormEngine).toBeUndefined()
    expect(adopted.disposed()).toBe(false)
  })

  it('disposes the engine and removes the window hook on unmount', async () => {
    const { result, unmount } = renderHook(() => useEngine(), {
      wrapper: StrictMode,
    })
    await act(async () => {
      await result.current?.ready
    })
    const engine = window_.pawnstormEngine

    unmount()
    expect(window_.pawnstormEngine).toBeUndefined()
    expect(
      (engines as FakeEngine[]).every((candidate) => candidate.disposed()),
    ).toBe(true)
    expect(engine).toBe(result.current)
  })
})
