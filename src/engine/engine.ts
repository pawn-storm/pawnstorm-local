/**
 * The engine module: the Stockfish engine in a Web Worker, spoken to over
 * UCI. Plain TypeScript, no React; unit tests live beside it.
 *
 * The public surface (`index.ts`) exposes a promise-returning `bestMove`
 * function and a status the UI can follow, so a player can play against the
 * engine with no server. The worker runs the Stockfish 19 lite
 * single-threaded build from the `stockfish` npm package, served as a static
 * asset from `public/engines/`: the standalone script (~28 KB) and the ~1.8 MB
 * wasm beside it. The script fetches the wasm under the same base name as the
 * script itself, so the two files must keep the names the npm package ships
 * (`stockfish-19-lite-single.js` / `stockfish-19-lite-single.wasm`). That
 * build needs no cross-origin isolation, so it works on static hosts like
 * GitHub Pages.
 */

import {
  DEFAULT_STRENGTH_LEVEL,
  fullStrengthSettings,
  goCommand,
  skillCommand,
} from './strength'
import { positionCommand, parseBestmove } from './uci'
import type { UciMove } from './uci'

/** What the engine is doing. */
export type EngineStatus = 'loading' | 'ready' | 'unavailable'

/** A change of engine status, pushed to whoever is listening. */
export type EngineStatusListener = (status: EngineStatus) => void

/**
 * How the engine searches.
 *
 * `normal` runs the full search and returns the move it finds. `test`
 * restarts the game and searches a fixed shallow depth, so the same position
 * always answers the same move quickly; the page selects it with the
 * `?engine=test` URL parameter.
 */
export type EngineMode = 'normal' | 'test'

/**
 * The engine the rest of the app talks to. `bestMove` is promise-returning:
 * it resolves with the engine's best move for a position (UCI notation,
 * e.g. `e2e4`), or `null` when the position is over. It rejects if the
 * engine failed to load.
 */
export type ChessEngine = {
  /** Resolves once the engine has answered `isready`; rejects if it fails to load. */
  readonly ready: Promise<void>
  /** The engine's best move for the position in UCI notation. */
  bestMove(fen: string): Promise<UciMove | null>
  /**
   * The engine's best move at full strength whatever the selected level
   * (PSL-19): the same search queue as `bestMove`, always at the deepest
   * level's settings (Skill Level 20, `go depth 12`). Because the level
   * travels inside the queued search, a full-strength hint can never
   * change the level a running search finishes at.
   */
  hintMove(fen: string): Promise<UciMove | null>
  /**
   * Sets the engine's strength level (1 to 8, see `strength.ts`). The new
   * level applies from the engine's next search: a search already running
   * finishes at the level it started at, because the settings are sent as
   * part of the search the engine queues. In test mode the strength is
   * ignored, so the moves stay fixed and repeatable at every level.
   */
  setStrengthLevel(level: number): void
  /**
   * Registers a status listener, called immediately with the current status
   * and on every change. Returns an unsubscribe function.
   */
  onStatusChange(listener: EngineStatusListener): () => void
  /** Shuts the engine down. */
  dispose(): void
}

/**
 * Builds a `ChessEngine` on top of a worker that speaks UCI over postMessage
 * in both directions: commands go in as UCI strings, engine output comes out
 * as UCI strings. `startWorker` is called when the engine starts. Splitting
 * this out from the worker wiring lets unit tests drive the engine with a
 * scripted worker that speaks the same protocol in memory.
 */
export function createEngineFrom(
  startWorker: () => Worker,
  mode: EngineMode = 'normal',
  strengthLevel: number = DEFAULT_STRENGTH_LEVEL,
): ChessEngine {
  let status: EngineStatus = 'loading'
  // The strength level applies to searches queued after it was set: a
  // running search keeps the level it started with, because the settings
  // are sent inside the search they configure, in the queue's order.
  let level = strengthLevel
  let worker: Worker | null = null
  let disposed = false
  const statusListeners = new Set<EngineStatusListener>()

  let resolveReady!: () => void
  let rejectReady!: (error: Error) => void
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve
    rejectReady = reject
  })

  const setStatus = (next: EngineStatus): void => {
    status = next
    for (const listener of statusListeners) listener(next)
  }

  const fail = (error: Error): void => {
    rejectReady(error)
    if (status === 'loading') setStatus('unavailable')
  }

  // Searches run one at a time: the engine holds a single position, and in
  // test mode each search restarts the game so answers stay repeatable.
  let searchQueue: Promise<unknown> = Promise.resolve()

  const start = (): void => {
    if (disposed || worker !== null) return
    // Start loading on the next tick: creating a worker must not block the
    // caller, and listeners attached right after creation see every status
    // change, from `loading` to `ready` or `unavailable`.
    setTimeout(() => {
      if (disposed || worker !== null) return
      try {
        worker = startWorker()
      } catch (error) {
        fail(error instanceof Error ? error : new Error(String(error)))
        return
      }
      const engine = worker
      engine.addEventListener('error', (event: ErrorEvent) => {
        fail(new Error(event.message || 'Engine failed to load'))
      })
      engine.addEventListener('message', (event: MessageEvent) => {
        if (typeof event.data !== 'string') return
        if (event.data === 'readyok') {
          setStatus('ready')
          resolveReady()
        }
      })
      engine.postMessage('uci')
      engine.postMessage('isready')
    }, 0)
  }

  /**
   * Queues a search for a position at the given level and resolves with
   * its best move. The level is captured here, when the search is queued,
   * not when the queued step runs.
   */
  const queueSearch = (
    fen: string,
    searchLevel: number,
  ): Promise<UciMove | null> => {
    const search = searchQueue.then(
      () =>
        new Promise<UciMove | null>((resolve) => {
          const engine = worker
          if (engine === null) {
            resolve(null)
            return
          }
          const onMessage = (event: MessageEvent): void => {
            if (typeof event.data !== 'string') return
            if (!event.data.startsWith('bestmove')) return
            engine.removeEventListener('message', onMessage)
            resolve(parseBestmove(event.data))
          }
          engine.addEventListener('message', onMessage)
          if (mode === 'test') {
            // Test mode restarts the game and searches a fixed depth at
            // every strength level, so its answers stay repeatable.
            engine.postMessage('ucinewgame')
            engine.postMessage(positionCommand(fen))
            engine.postMessage('go depth 5')
            return
          }
          // The strength settings travel with the search they configure,
          // so a level change never reaches a search that has started.
          engine.postMessage(skillCommand(searchLevel))
          engine.postMessage(positionCommand(fen))
          engine.postMessage(goCommand(searchLevel))
        }),
    )
    // Keep the queue alive even if this search fails.
    searchQueue = search.catch(() => undefined)
    return search
  }

  const readyForSearch = async (): Promise<boolean> => {
    if (disposed) throw new Error('Engine is disposed')
    start()
    await ready
    if (disposed) throw new Error('Engine is disposed')
    return worker !== null
  }

  const bestMove = async (fen: string): Promise<UciMove | null> => {
    if (!(await readyForSearch())) throw new Error('Engine unavailable')
    return queueSearch(fen, level)
  }

  /**
   * A hint is the same search at full strength whatever the selected
   * level: the deepest level's settings (Skill Level 20, `go depth 12`).
   * In test mode the search stays the repeatable fixed-depth one, so a
   * hint the tests ask for is as predictable as any other answer.
   */
  const hintMove = async (fen: string): Promise<UciMove | null> => {
    if (!(await readyForSearch())) throw new Error('Engine unavailable')
    const full = fullStrengthSettings()
    return queueSearch(fen, full.level)
  }

  // Start loading right away so the engine is ready by the time the player
  // has made a move; a page that never asks for a move still reports a
  // status. `start()` defers the heavy part to the next tick so listeners
  // attached immediately below are notified of every status change.
  start()

  return {
    ready,
    bestMove,
    hintMove,
    setStrengthLevel: (next: number) => {
      level = next
    },
    onStatusChange: (listener: EngineStatusListener) => {
      statusListeners.add(listener)
      listener(status)
      return () => {
        statusListeners.delete(listener)
      }
    },
    dispose: () => {
      disposed = true
      worker?.terminate()
      worker = null
    },
  }
}

/**
 * The engine mode from the URL's `engine` parameter: `test` turns on the
 * fixed-depth repeatable mode, anything else (including a missing parameter)
 * is `normal`.
 */
export function engineModeFrom(search: string): EngineMode {
  return new URLSearchParams(search).get('engine') === 'test'
    ? 'test'
    : 'normal'
}

/**
 * Creates the engine and starts loading it right away. Loading does not
 * block the page: follow `onStatusChange` or await `ready`. The mode comes
 * from the page URL's `engine` parameter (`?engine=test` for the repeatable
 * fixed-depth mode); the strength level starts at the default and the page
 * changes it with `setStrengthLevel`.
 *
 * The worker script is a static asset under `public/engines/`, copied from
 * the `stockfish` npm package; it loads the wasm beside it with relative
 * fetches, so the engine is never bundled into the app.
 */
export function createEngine(): ChessEngine {
  return createEngineFrom(
    () =>
      new Worker(
        `${import.meta.env.BASE_URL}engines/stockfish-19/stockfish-19-lite-single.js`,
      ),
    engineModeFrom(window.location.search),
  )
}
