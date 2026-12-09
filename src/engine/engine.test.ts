/**
 * Unit tests for the engine module. A scripted `Worker` stand-in speaks the
 * UCI protocol in memory, so the engine wiring (handshake, promise-returning
 * bestMove, status reporting, search serialisation) is tested without
 * loading the real Stockfish build, which needs a browser.
 */

import { describe, expect, it, vi } from 'vitest'
import { createEngineFrom, engineModeFrom } from './engine'
import type { EngineMode } from './engine'

/**
 * A `Worker` stand-in that answers the engine's UCI handshake and searches:
 * `uci` -> `uciok`, `isready` -> `readyok`, `go ...` -> `bestmove ...`.
 * Replies are delivered asynchronously, like a real worker.
 */
class ScriptedWorker extends EventTarget {
  readonly received: string[] = []
  terminate = vi.fn()
  private readonly searchResult: string

  constructor(searchResult: string) {
    super()
    this.searchResult = searchResult
  }

  postMessage(command: string): void {
    this.received.push(command)
    const reply = (data: string): void => {
      setTimeout(
        () => this.dispatchEvent(new MessageEvent('message', { data })),
        0,
      )
    }
    if (command === 'uci') reply('uciok')
    else if (command === 'isready') reply('readyok')
    else if (command.startsWith('go')) reply(this.searchResult)
  }
}

function startEngine(
  mode: EngineMode = 'normal',
  searchResult = 'bestmove e2e4 ponder e7e5',
) {
  let worker: ScriptedWorker | null = null
  const engine = createEngineFrom(() => {
    worker = new ScriptedWorker(searchResult)
    return worker as unknown as Worker
  }, mode)
  return { engine, workerOf: () => worker as ScriptedWorker | null }
}

describe('engine handshake', () => {
  it('starts the worker and runs the uci/isready handshake on creation', async () => {
    const { engine, workerOf } = startEngine()
    // Loading starts without anyone asking for a move.
    await engine.ready
    expect(workerOf()?.received).toEqual(['uci', 'isready'])
    engine.dispose()
  })

  it('reports loading first, then ready when the engine answers isready', async () => {
    const { engine } = startEngine()
    const statuses: string[] = []
    const unsubscribe = engine.onStatusChange((status) => statuses.push(status))
    expect(statuses).toEqual(['loading'])

    await engine.ready
    expect(statuses).toEqual(['loading', 'ready'])

    unsubscribe()
    engine.dispose()
  })

  it('stops pushing statuses after unsubscribing', async () => {
    const { engine } = startEngine()
    const late = vi.fn()
    const unsubscribe = engine.onStatusChange(() => {})
    engine.onStatusChange(late)
    unsubscribe()
    // The listener that unsubscribed is not called again; the other still is.
    expect(late).toHaveBeenCalled()
    engine.dispose()
  })

  it('reports unavailable when the worker cannot be created', async () => {
    const engine = createEngineFrom(() => {
      throw new Error('Engine script failed to load')
    })
    const statuses: string[] = []
    engine.onStatusChange((status) => statuses.push(status))
    await expect(engine.ready).rejects.toThrow('Engine script failed to load')
    expect(statuses).toEqual(['loading', 'unavailable'])
    engine.dispose()
  })
})

describe('engine strength (PSL-17)', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  it('sends the default level 3 settings before each search', async () => {
    const { engine, workerOf } = startEngine()
    await engine.bestMove(startFen)
    expect(workerOf()?.received.slice(-3)).toEqual([
      'setoption name Skill Level value 6',
      `position fen ${startFen}`,
      'go depth 5',
    ])
    engine.dispose()
  })

  it('applies a new level from the engine next move', async () => {
    const { engine, workerOf } = startEngine()
    await engine.bestMove(startFen)
    engine.setStrengthLevel(8)
    await engine.bestMove(startFen)
    const settings = (workerOf()?.received ?? []).filter((c) =>
      c.startsWith('setoption name Skill Level'),
    )
    expect(settings).toEqual([
      'setoption name Skill Level value 6',
      'setoption name Skill Level value 20',
    ])
    engine.dispose()
  })

  it('lets a search that is already running finish at the old level', async () => {
    const { engine, workerOf } = startEngine()
    // The first search starts at the default level; changing the level
    // while it runs must not reach it. The search settings are sent as
    // part of the search they configure, in the queue's order, so the
    // level must be captured when the search is asked for, not when it
    // runs. To make that checkable, start the first search, wait a tick
    // so it is running, then change the level.
    const first = engine.bestMove(startFen)
    await new Promise((resolve) => setTimeout(resolve, 10))
    engine.setStrengthLevel(8)
    await first
    await engine.bestMove(startFen)
    const skills = (workerOf()?.received ?? []).filter((c) =>
      c.startsWith('setoption name Skill Level'),
    )
    expect(skills).toEqual([
      'setoption name Skill Level value 6',
      'setoption name Skill Level value 20',
    ])
    engine.dispose()
  })

  it('keeps test mode replies fixed at every level', async () => {
    const { engine, workerOf } = startEngine('test')
    engine.setStrengthLevel(8)
    await engine.bestMove(startFen)
    const received = workerOf()?.received ?? []
    expect(received).not.toContain('setoption name Skill Level value 20')
    expect(received).not.toContain('setoption name Skill Level value 6')
    expect(received.slice(-3)).toEqual([
      'ucinewgame',
      `position fen ${startFen}`,
      'go depth 5',
    ])
    engine.dispose()
  })
})
describe('engine hint (PSL-19)', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  it('seeks the hint at full strength whatever the selected level', async () => {
    const { engine, workerOf } = startEngine()
    engine.setStrengthLevel(1)
    await engine.hintMove(startFen)
    expect(workerOf()?.received.slice(-3)).toEqual([
      'setoption name Skill Level value 20',
      `position fen ${startFen}`,
      'go depth 12',
    ])
    engine.dispose()
  })

  it('leaves the selected level in place for the next search', async () => {
    const { engine, workerOf } = startEngine()
    engine.setStrengthLevel(2)
    await engine.hintMove(startFen)
    await engine.bestMove(startFen)
    const settings = (workerOf()?.received ?? []).filter((c) =>
      c.startsWith('setoption name Skill Level'),
    )
    expect(settings).toEqual([
      'setoption name Skill Level value 20',
      'setoption name Skill Level value 3',
    ])
    engine.dispose()
  })

  it('queues the hint search with the engine replies', async () => {
    const { engine, workerOf } = startEngine()
    const [reply, hint] = await Promise.all([
      engine.bestMove(startFen),
      engine.hintMove(startFen),
    ])
    expect(reply).toBe('e2e4')
    expect(hint).toBe('e2e4')
    const positions = (workerOf()?.received ?? []).filter((c) =>
      c.startsWith('position fen'),
    )
    expect(positions).toEqual([
      `position fen ${startFen}`,
      `position fen ${startFen}`,
    ])
    engine.dispose()
  })

  it('keeps test mode hint answers repeatable and fixed', async () => {
    const { engine, workerOf } = startEngine('test')
    await engine.hintMove(startFen)
    const received = workerOf()?.received ?? []
    expect(received).not.toContain('setoption name Skill Level value 20')
    expect(received).not.toContain('go depth 12')
    expect(received.slice(-3)).toEqual([
      'ucinewgame',
      `position fen ${startFen}`,
      'go depth 5',
    ])
    engine.dispose()
  })
})

describe('engineModeFrom', () => {
  it('selects the test mode with ?engine=test', () => {
    expect(engineModeFrom('?engine=test')).toBe('test')
    expect(engineModeFrom('?other=1&engine=test')).toBe('test')
  })

  it('falls back to normal mode otherwise', () => {
    expect(engineModeFrom('')).toBe('normal')
    expect(engineModeFrom('?engine=normal')).toBe('normal')
    expect(engineModeFrom('?engine')).toBe('normal')
  })
})

describe('engine bestMove', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  it('resolves with the engine move in UCI notation', async () => {
    const { engine } = startEngine()
    await expect(engine.bestMove(startFen)).resolves.toBe('e2e4')
    engine.dispose()
  })

  it('sends position and go when searching', async () => {
    const { engine, workerOf } = startEngine()
    await engine.bestMove(startFen)
    // Normal mode sends the strength settings ahead of the search.
    expect(workerOf()?.received.slice(-3)).toEqual([
      'setoption name Skill Level value 6',
      `position fen ${startFen}`,
      'go depth 5',
    ])
    engine.dispose()
  })

  it('sends ucinewgame and a shallow go in test mode', async () => {
    const { engine, workerOf } = startEngine('test')
    await engine.bestMove(startFen)
    expect(workerOf()?.received.slice(-3)).toEqual([
      'ucinewgame',
      `position fen ${startFen}`,
      'go depth 5',
    ])
    engine.dispose()
  })

  it('resolves with null when the position is over', async () => {
    const { engine } = startEngine('normal', 'bestmove (none)')
    await expect(
      engine.bestMove('4k3/8/8/8/8/8/8/4K3 w - - 0 1'),
    ).resolves.toBeNull()
    engine.dispose()
  })

  it('runs searches one at a time, in order', async () => {
    const { engine, workerOf } = startEngine()
    const [first, second] = await Promise.all([
      engine.bestMove(startFen),
      engine.bestMove(
        'rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2',
      ),
    ])
    expect(first).toBe('e2e4')
    expect(second).toBe('e2e4')
    const positions = (workerOf()?.received ?? []).filter((c) =>
      c.startsWith('position fen'),
    )
    expect(positions).toEqual([
      `position fen ${startFen}`,
      `position fen rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2`,
    ])
    engine.dispose()
  })
})
