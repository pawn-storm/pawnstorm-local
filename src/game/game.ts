import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { playSound } from '../sound/sound'

/**
 * The game state: a chess.js position plus which squares the side to move
 * may legally move to. Components call into this instead of touching
 * chess.js themselves, so the rules live in one place.
 */
export class Game {
  private chess: Chess
  private listeners = new Set<() => void>()

  /**
   * `fen` is the position to start from; without one the game starts from
   * the normal opening position.
   */
  constructor(fen?: string) {
    this.chess = new Chess(fen)
  }

  get fen(): string {
    return this.chess.fen()
  }

  /** The squares of the most recent move, or null before any move. */
  get lastMove(): { from: Square; to: Square } | null {
    const history = this.chess.history({ verbose: true })
    const last = history.at(-1)
    return last ? { from: last.from, to: last.to } : null
  }

  /** The square of the king that is in check, or null when not in check. */
  get checkedKingSquare(): Square | null {
    if (!this.chess.inCheck()) return null
    // The king in check is the king of the side to move.
    const turn = this.chess.turn()
    for (const file of 'abcdefgh'.split('')) {
      for (const rank of '12345678') {
        const square = `${file}${rank}` as Square
        const piece = this.chess.get(square)
        if (piece?.type === 'k' && piece.color === turn) return square
      }
    }
    // Unreachable: a legal position always holds the checking side's king.
    return null
  }

  /** Whose turn it is, in the shape the board compares against. */
  get turn(): 'white' | 'black' {
    return this.chess.turn() === 'w' ? 'white' : 'black'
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
   * An illegal move leaves the position untouched. `promotion` is the
   * UCI promotion letter (`q`, `r`, `b`, `n`) for a move that promotes.
   */
  move(from: string, to: string, promotion?: string): boolean {
    if (!this.isLegalMove(from, to)) return false
    const move = this.chess.move({
      from: from as Square,
      to: to as Square,
      ...(promotion === undefined || promotion === ''
        ? {}
        : { promotion: promotion as PieceSymbol }),
    })
    // Every accepted move sounds: a capture when it took a piece (the
    // en passant flag carries one), a plain move otherwise. An illegal
    // move never reaches here, so a refused move stays silent.
    playSound(move.captured !== undefined ? 'capture' : 'move')
    for (const listener of this.listeners) listener()
    return true
  }
}
