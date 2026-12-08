import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { playSound } from '../sound/sound'

/**
 * The game state: the game's move history plus which squares the side to
 * move may legally move to. Components call into this instead of touching
 * chess.js themselves, so the rules live in one place.
 *
 * The game is kept as the moves played since the start, not as a single
 * FEN: the move list and the step-back review need the history, and the
 * end-of-game, save/resume and PGN stories build on it too. The live
 * position is the chess.js game itself; the position shown may be an
 * earlier one, rebuilt from the history when the player steps back through
 * the game.
 */
export class Game {
  private live: Chess
  /**
   * The index of the position being reviewed: the position after this many
   * moves, or `null` for the live position, the one the game is played in.
   */
  private viewIndex: number | null = null
  private listeners = new Set<() => void>()

  /**
   * `fen` is the position to start from; without one the game starts from
   * the normal opening position.
   */
  constructor(fen?: string) {
    this.live = new Chess(fen)
  }

  /**
   * The moves played since the start, in order, as chess.js verbose
   * moves; the SAN the move list shows comes from these.
   */
  get history(): Move[] {
    return this.live.history({ verbose: true }) as Move[]
  }

  /** The number of moves played since the start. */
  get moveCount(): number {
    return this.live.history().length
  }

  /**
   * The shown position: the live game, or the position after the move
   * being reviewed.
   */
  private get view(): Chess {
    if (this.viewIndex === null || this.viewIndex === this.moveCount) {
      return this.live
    }
    // The position after the first `viewIndex` moves. Each move in the
    // history carries the position it was played from, so the earlier
    // position is read straight from it: index 0 is the position the
    // first move started from, index n the position after move n.
    const before =
      this.viewIndex === 0
        ? this.history[0].before
        : this.history[this.viewIndex - 1].after
    return new Chess(before)
  }

  get fen(): string {
    return this.view.fen()
  }

  /**
   * The index of the position being shown: the number of moves the shown
   * position is after. A move index (never null; the move list reads it).
   */
  get viewedIndex(): number {
    return this.viewIndex ?? this.moveCount
  }

  /** Whether the shown position is the live one the game is played in. */
  get atLivePosition(): boolean {
    return this.viewIndex === null || this.viewIndex === this.moveCount
  }

  /** Whether an earlier position than the live one is shown. */
  get reviewing(): boolean {
    return !this.atLivePosition
  }

  /** The squares of the move being shown, or null before any move. */
  get lastMove(): { from: Square; to: Square } | null {
    const shown = this.viewedIndex
    if (shown === 0) return null
    const last = this.history[shown - 1]
    return last ? { from: last.from, to: last.to } : null
  }

  /** The square of the king that is in check, or null when not in check. */
  get checkedKingSquare(): Square | null {
    const view = this.view
    if (!view.inCheck()) return null
    // The king in check is the king of the side to move.
    const turn = view.turn()
    for (const file of 'abcdefgh'.split('')) {
      for (const rank of '12345678') {
        const square = `${file}${rank}` as Square
        const piece = view.get(square)
        if (piece?.type === 'k' && piece.color === turn) return square
      }
    }
    // Unreachable: a legal position always holds the checking side's king.
    return null
  }

  /** Whose turn it is, in the shape the board compares against. */
  get turn(): 'white' | 'black' {
    return this.view.turn() === 'w' ? 'white' : 'black'
  }

  /** The shown position, in the shape React needs for re-rendering. */
  getSnapshot = (): string => this.fen

  /**
   * Registers a listener called after every accepted move and after every
   * change of the position shown, so that a component holding this Game
   * can re-render. Returns an unsubscribe function.
   */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }

  /** Squares a piece on the given square may legally move to. */
  legalTargets(square: string): Square[] {
    // Only in the live position may a piece move: while an earlier
    // position is shown, no piece can be moved.
    if (this.reviewing) return []
    // A promoting pawn's move is listed once per piece it may become,
    // so the same square arrives four times; each square is offered
    // once.
    const seen = new Set<Square>()
    const targets: Square[] = []
    for (const move of this.live.moves({
      square: square as Square,
      verbose: true,
    })) {
      if (!seen.has(move.to)) {
        seen.add(move.to)
        targets.push(move.to)
      }
    }
    return targets
  }

  /**
   * The promotion letters (`q`, `r`, `b`, `n`) a move from one square
   * to another may take, or an empty list when the move promotes
   * nothing. chess.js lists a promoting pawn move once per piece it may
   * become, so the destination square alone does not say which move it
   * is; the board reads this to open its promotion picker.
   */
  promotions(from: string, to: string): string[] {
    if (this.reviewing) return []
    const seen = new Set<string>()
    for (const move of this.live.moves({
      square: from as Square,
      verbose: true,
    })) {
      if (move.to === to && move.promotion !== undefined) {
        seen.add(move.promotion)
      }
    }
    return [...seen]
  }

  /** Whether a move from one square to another is legal for the side to move. */
  isLegalMove(from: string, to: string): boolean {
    return this.legalTargets(from).includes(to as Square)
  }

  /**
   * Plays the move if it is legal; returns whether it was accepted.
   * An illegal move leaves the position untouched, and so does a move
   * made while an earlier position is shown. `promotion` is the UCI
   * promotion letter (`q`, `r`, `b`, `n`) for a move that promotes.
   */
  move(from: string, to: string, promotion?: string): boolean {
    if (this.reviewing) return false
    if (!this.isLegalMove(from, to)) return false
    // A move that promotes needs its letter: chess.js throws on a
    // promoting move played without one (and the engine's reply path
    // can carry no letter for a position it cannot promote in), so the
    // move is refused quietly instead, leaving the position untouched.
    if (this.promotions(from, to).length > 0 && !promotion) return false
    const move = this.live.move({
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
    this.notify()
    return true
  }

  /**
   * Shows the position after `count` moves; `count` reaching the number
   * played returns to the live position. A negative index or one past the
   * last move changes nothing. Returns whether a listener was notified.
   */
  showMove(count: number): boolean {
    if (count < 0 || count > this.moveCount) return false
    if (count === this.moveCount) return this.showLivePosition()
    this.viewIndex = count
    this.notify()
    return true
  }

  /**
   * Returns to the live position the game is played in. Returns whether
   * the shown position changed; a live position already shown notifies
   * nothing.
   */
  showLivePosition(): boolean {
    if (this.viewIndex === null) return false
    this.viewIndex = null
    this.notify()
    return true
  }
}
