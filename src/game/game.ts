import { Chess } from 'chess.js'
import type { Square } from 'chess.js'

/**
 * The game state: a chess.js position plus which squares the side to move
 * may legally move to. Components call into this instead of touching
 * chess.js themselves, so the rules live in one place.
 */
export class Game {
  private chess = new Chess()
  private listeners = new Set<() => void>()

  get fen(): string {
    return this.chess.fen()
  }

  /** The current position, in the shape React needs for re-rendering. */
  getSnapshot = (): string => this.fen

  /**
   * Registers a listener called after every accepted move, so that a
   * component holding this Game can re-render. Returns an unsubscribe
   * function.
   */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Squares a piece on the given square may legally move to. */
  legalTargets(square: string): Square[] {
    return this.chess
      .moves({ square: square as Square, verbose: true })
      .map((move) => move.to)
  }

  /** Whether a move from one square to another is legal for the side to move. */
  isLegalMove(from: string, to: string): boolean {
    return this.legalTargets(from).includes(to as Square)
  }

  /**
   * Plays the move if it is legal; returns whether it was accepted.
   * An illegal move leaves the position untouched.
   */
  move(from: string, to: string): boolean {
    if (!this.isLegalMove(from, to)) return false
    this.chess.move({ from, to })
    for (const listener of this.listeners) listener()
    return true
  }
}
