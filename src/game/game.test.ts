import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from './game'
import { setAudioContextForTests, setMuted } from '../sound/sound'

describe('Game', () => {
  it('offers the legal target squares for a piece in the starting position', () => {
    const game = new Game()
    expect(game.legalTargets('e2').sort()).toEqual(['e3', 'e4'])
  })

  it('offers no target squares for an empty square', () => {
    const game = new Game()
    expect(game.legalTargets('e4')).toEqual([])
  })

  it('offers no target squares for the opponent pieces on white to move', () => {
    const game = new Game()
    expect(game.legalTargets('e7')).toEqual([])
  })

  it('accepts a legal move', () => {
    const game = new Game()
    expect(game.move('e2', 'e4')).toBe(true)
  })

  it('rejects an illegal move and leaves the position unchanged', () => {
    const game = new Game()
    const before = game.fen
    expect(game.move('e2', 'e5')).toBe(false)
    expect(game.fen).toBe(before)
  })

  it('rejects moving a piece that is not the side to move', () => {
    const game = new Game()
    const before = game.fen
    expect(game.move('b8', 'c6')).toBe(false)
    expect(game.fen).toBe(before)
  })

  it('lets the opponent move after a legal move', () => {
    const game = new Game()
    game.move('e2', 'e4')
    expect(game.move('e7', 'e5')).toBe(true)
  })

  it('reports whose turn it is', () => {
    const game = new Game()
    expect(game.turn).toBe('white')
    game.move('e2', 'e4')
    expect(game.turn).toBe('black')
    game.move('e7', 'e5')
    expect(game.turn).toBe('white')
  })

  it('allows castling once the squares are free', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 then white castles kingside.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('e7', 'e5')
    game.move('g1', 'f3')
    game.move('b8', 'c6')
    game.move('f1', 'c4')
    game.move('f8', 'c5')
    expect(game.move('e1', 'g1')).toBe(true)
  })

  it('notifies subscribers after an accepted move', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    game.move('e2', 'e4')
    expect(listener).toHaveBeenCalled()
    expect(game.getSnapshot()).toContain('4P3')
  })

  it('does not notify subscribers when a move is rejected', () => {
    const game = new Game()
    const listener = vi.fn()
    game.subscribe(listener)
    game.move('e2', 'e5')
    expect(listener).not.toHaveBeenCalled()
    expect(game.getSnapshot()).toContain('rnbqkbnr/pppppppp')
  })

  it('stops notifying after unsubscribing', () => {
    const game = new Game()
    const listener = vi.fn()
    const unsubscribe = game.subscribe(listener)
    unsubscribe()
    game.move('e2', 'e4')
    expect(listener).not.toHaveBeenCalled()
  })

  it('allows en passant when a pawn just advanced two squares', () => {
    // 1.e4 d5 2.e5 f5 — black's f-pawn passed over f6, so white's pawn
    // on e5 may capture en passant on f6.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('d7', 'd5')
    game.move('e4', 'e5')
    game.move('f7', 'f5')
    expect(game.move('e5', 'f6')).toBe(true)
    // The captured pawn on f5 is gone; white's pawn landed on f6.
    expect(game.fen).toContain('5P2')
  })

  it('reports no last move before anything has been played', () => {
    const game = new Game()
    expect(game.lastMove).toBeNull()
  })

  it('reports the squares of the most recent move', () => {
    const game = new Game()
    game.move('e2', 'e4')
    expect(game.lastMove).toEqual({ from: 'e2', to: 'e4' })
    game.move('e7', 'e5')
    expect(game.lastMove).toEqual({ from: 'e7', to: 'e5' })
  })

  it('reports no check in the starting position', () => {
    const game = new Game()
    expect(game.checkedKingSquare).toBeNull()
  })

  it('names the checked king square when the king is in check', () => {
    // 1.e4 f5 2.Qh5 puts black's king on e8 in check.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('f7', 'f5')
    game.move('d1', 'h5')
    expect(game.checkedKingSquare).toBe('e8')
  })

  it('clears the checked king once the check is blocked', () => {
    // The check from Qh5 runs h5-g6-f7-e8; ...g6 blocks it, so the
    // king stops being in check.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('f7', 'f5')
    game.move('d1', 'h5')
    expect(game.checkedKingSquare).toBe('e8')
    game.move('g7', 'g6')
    expect(game.checkedKingSquare).toBeNull()
  })

  it('names the checked king of whichever side is in check', () => {
    // 1.f3 e5 2.g4 Qh4# — after black's mate it is white to move
    // and white's king on e1 is the one in check.
    const game = new Game()
    game.move('f2', 'f3')
    game.move('e7', 'e5')
    game.move('g2', 'g4')
    game.move('d8', 'h4')
    expect(game.checkedKingSquare).toBe('e1')
  })
})

describe('Game sounds', () => {
  // The sound module plays its sound once it has really started, so
  // these tests stand in for the browser's AudioContext, which jsdom
  // does not have; the stamp on <html> is what the tests read.
  afterEach(() => {
    document.documentElement.removeAttribute('data-last-sound')
  })

  function lastSound(): string | null {
    return document.documentElement.getAttribute('data-last-sound')
  }

  beforeEach(() => {
    setAudioContextForTests(function FakeContext() {
      return {
        createOscillator: () => ({
          frequency: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          start: () => {},
          stop: () => {},
        }),
        createGain: () => ({
          gain: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
        }),
        destination: {},
        currentTime: 0,
      } as unknown as AudioContext
    } as unknown as typeof AudioContext)
  })

  afterEach(() => {
    setAudioContextForTests(null)
  })

  it('plays the move sound when a piece moves to an empty square', () => {
    const game = new Game()
    expect(lastSound()).toBeNull()
    expect(game.move('e2', 'e4')).toBe(true)
    expect(lastSound()).toBe('move')
  })

  it('plays the capture sound when a move captures a piece', () => {
    // 1.e4 d5 2.exd5 — the pawn takes the d5 pawn.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('d7', 'd5')
    expect(lastSound()).toBe('move')
    expect(game.move('e4', 'd5')).toBe(true)
    expect(lastSound()).toBe('capture')
  })

  it('plays the capture sound for en passant', () => {
    // 1.e4 d5 2.e5 f5 3.exf6 e.p.
    const game = new Game()
    game.move('e2', 'e4')
    game.move('d7', 'd5')
    game.move('e4', 'e5')
    game.move('f7', 'f5')
    expect(lastSound()).toBe('move')
    expect(game.move('e5', 'f6')).toBe(true)
    expect(lastSound()).toBe('capture')
  })

  it('plays no sound for a refused move', () => {
    const game = new Game()
    expect(game.move('e2', 'e5')).toBe(false)
    expect(lastSound()).toBeNull()
  })

  it('plays no sound when the game is loaded', () => {
    // Constructing the game must not start any audio: sounds belong to
    // moves, not to the page or the position.
    const game = new Game()
    expect(game.fen).toContain('rnbqkbnr')
    expect(lastSound()).toBeNull()
  })

  it('plays no sound while the player is muted', () => {
    setMuted(true)
    try {
      const game = new Game()
      expect(game.move('e2', 'e4')).toBe(true)
      expect(lastSound()).toBeNull()
    } finally {
      setMuted(false)
    }
  })
})
