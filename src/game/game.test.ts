import { describe, expect, it, vi } from 'vitest'
import { Game } from './game'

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
})
