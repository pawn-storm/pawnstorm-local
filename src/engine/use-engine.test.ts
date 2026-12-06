/**
 * Tests for the `useEngine` hook's lifecycle. The engine factory is stubbed
 * (the real one loads a Stockfish wasm worker, which needs a browser), so
 * these tests exercise the hook itself: every mount gets a fresh engine, and
 * a StrictMode double-mount in development never leaves the page holding a
 * disposed engine published on window.
 */

import { act, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useEngine } from './use-engine'
import type { ChessEngine } from './engine'

/** An engine stand-in that records when it was disposed. */
type FakeEngine = ChessEngine & { disposed: () => boolean }

/** The hook publishes the engine on window for Playwright; see use-engine.ts. */
type WindowWithEngine = Window & { pawnstormEngine?: ChessEngine }

const window_ = window as WindowWithEngine

function fakeEngine(created: FakeEngine[]): FakeEngine {
  let disposed = false
  const engine = {
    ready: Promise.resolve(),
    bestMove: async () => 'e2e4',
    onStatusChange: (listener) => {
      listener('ready')
      return () => {}
    },
    dispose: () => {
      disposed = true
    },
    disposed: () => disposed,
  } satisfies FakeEngine
  created.push(engine)
  return engine
}

const { engines } = vi.hoisted(() => ({ engines: [] as unknown[] }))

vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>()
  return {
    ...actual,
    createEngine: () => fakeEngine(engines as FakeEngine[]),
  }
})

describe('useEngine', () => {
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
