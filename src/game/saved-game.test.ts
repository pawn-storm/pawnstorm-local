import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SAVED_GAME_KEY,
  SAVED_GAME_VERSION,
  clearSavedGame,
  loadSavedGame,
  restoredGame,
  saveGame,
} from './saved-game'

/**
 * PSL-20: the game kept in the browser between visits. The tests below are
 * the storage rules of the story a plain module can show: a save is read
 * back exactly, a record that is missing, damaged or old is refused, and
 * storage that throws simply does not save.
 */

/** Writes raw text under the save's key, as a damaged save would arrive. */
function writeRaw(raw: string): void {
  localStorage.setItem(SAVED_GAME_KEY, raw)
}

/** A well-formed save of a game played to 1. e4. */
const PLAYED = {
  moves: ['e4'],
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  color: 'black' as const,
  orientation: 'black' as const,
  level: 5,
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  localStorage.clear()
})

describe('saveGame', () => {
  it('writes the game under the save key with its version', () => {
    saveGame(PLAYED)
    const raw = localStorage.getItem(SAVED_GAME_KEY)
    expect(raw).not.toBeNull()
    const record = JSON.parse(raw as string) as Record<string, unknown>
    expect(record.version).toBe(SAVED_GAME_VERSION)
    expect(record.moves).toEqual(['e4'])
    expect(record.color).toBe('black')
    expect(record.orientation).toBe('black')
    expect(record.level).toBe(5)
  })

  it('carries the result of a finished game', () => {
    saveGame({ ...PLAYED, result: { kind: 'checkmate', winner: 'white' } })
    const saved = loadSavedGame()
    expect(saved?.result).toEqual({ kind: 'checkmate', winner: 'white' })
  })

  it('leaves no result for a game still to be played', () => {
    saveGame(PLAYED)
    expect(loadSavedGame()?.result).toBeUndefined()
  })
})

describe('loadSavedGame', () => {
  it('reads back a game saved this session', () => {
    saveGame(PLAYED)
    expect(loadSavedGame()).toEqual(PLAYED)
  })

  it('returns null when nothing was ever saved', () => {
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a record that is not JSON', () => {
    writeRaw('{not json')
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a record that is not a save', () => {
    writeRaw('"a string"')
    expect(loadSavedGame()).toBeNull()
    writeRaw('42')
    expect(loadSavedGame()).toBeNull()
    writeRaw('null')
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a record from another version', () => {
    writeRaw(
      JSON.stringify({
        version: SAVED_GAME_VERSION + 1,
        ...PLAYED,
      }),
    )
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a record without a version', () => {
    writeRaw(JSON.stringify(PLAYED))
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses moves that are not all strings', () => {
    writeRaw(
      JSON.stringify({ version: SAVED_GAME_VERSION, ...PLAYED, moves: [1] }),
    )
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a start position that is not a string', () => {
    writeRaw(JSON.stringify({ version: SAVED_GAME_VERSION, ...PLAYED, fen: 7 }))
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a colour the game does not know', () => {
    writeRaw(
      JSON.stringify({ version: SAVED_GAME_VERSION, ...PLAYED, color: 'red' }),
    )
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses an orientation the game does not know', () => {
    writeRaw(
      JSON.stringify({
        version: SAVED_GAME_VERSION,
        ...PLAYED,
        orientation: 'sideways',
      }),
    )
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a level outside the strengths the game knows', () => {
    for (const level of [0, 9, 2.5, '5']) {
      writeRaw(
        JSON.stringify({ version: SAVED_GAME_VERSION, ...PLAYED, level }),
      )
      expect(loadSavedGame()).toBeNull()
    }
  })

  it('refuses a result the page does not know', () => {
    writeRaw(
      JSON.stringify({
        version: SAVED_GAME_VERSION,
        ...PLAYED,
        result: { kind: 'forfeit' },
      }),
    )
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses moves that cannot replay from the start position', () => {
    writeRaw(
      JSON.stringify({
        version: SAVED_GAME_VERSION,
        ...PLAYED,
        moves: ['e4', 'e5', 'zz9'],
      }),
    )
    expect(loadSavedGame()).toBeNull()
  })

  it('refuses a record written to throw from storage', () => {
    // A damaged save stored as the wrong type: reading must not throw.
    writeRaw('[]')
    expect(() => loadSavedGame()).not.toThrow()
  })
})

describe('clearSavedGame', () => {
  it('forgets the saved game', () => {
    saveGame(PLAYED)
    clearSavedGame()
    expect(loadSavedGame()).toBeNull()
  })

  it('leaves storage untouched when nothing was saved', () => {
    expect(() => clearSavedGame()).not.toThrow()
  })
})

describe('restoredGame', () => {
  it('rebuilds the game holding the saved moves', () => {
    saveGame({ ...PLAYED, moves: ['e4', 'e5', 'Nf3'] })
    const restored = restoredGame()
    expect(restored).not.toBeNull()
    expect(restored?.game.moveCount).toBe(3)
    expect(restored?.game.history.map((move) => move.san)).toEqual([
      'e4',
      'e5',
      'Nf3',
    ])
    expect(restored?.color).toBe('black')
    expect(restored?.orientation).toBe('black')
    expect(restored?.level).toBe(5)
  })

  it('carries the result of a finished game into the game', () => {
    saveGame({
      ...PLAYED,
      moves: ['e4', 'e5', 'Qh5'],
      result: { kind: 'checkmate', winner: 'white' },
    })
    const restored = restoredGame()
    expect(restored?.game.result).toEqual({
      kind: 'checkmate',
      winner: 'white',
    })
    expect(restored?.game.over).toBe(true)
  })

  it('returns null when there is nothing to restore', () => {
    expect(restoredGame()).toBeNull()
  })
})

describe('storage that throws', () => {
  it('restores nothing when reading throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    try {
      expect(loadSavedGame()).toBeNull()
      expect(restoredGame()).toBeNull()
    } finally {
      vi.restoreAllMocks()
    }
  })

  it('saves nothing when writing throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    try {
      expect(() => saveGame(PLAYED)).not.toThrow()
      expect(loadSavedGame()).toBeNull()
    } finally {
      vi.restoreAllMocks()
    }
  })
})
