import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { playSound } from '../sound/sound'
import { START_FEN } from './position'
import { gameResult } from './result'
import type { GameResult } from './result'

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
   * The resignation that ended the game, or `null` while it has not been
   * resigned: the player pressed Resign and confirmed, and the game is
   * over on that decision rather than on a position verdict. Kept apart
   * from the position so the moves played still stand and a New game or
   * a Take back can open the game again.
   */
  private resigned: GameResult | null = null

  /**
   * Where the game came from: the position it was opened from and the
   * moves replayed onto it. A restored game carries both so the page can
   * write the same save back after the next change; they never feed the
   * rules. A new game writes them again from its own start.
   */
  private originFen: string
  private originMoves: string[]

  /**
   * The record of how the game ended when it was rebuilt from a save
   * (PSL-20): the result the save actually stored — a resignation
   * included, since it ends on the player's decision rather than on the
   * position. A restored game with no stored result has its verdict
   * recomputed from the live position after every move, exactly as an
   * ordinary game does; the record is only ever set from a save that
   * carried a result.
   */
  private savedResult?: GameResult | null

  /**
   * Whether the game was rebuilt from a save (PSL-20) rather than built
   * by the ordinary constructor: the board reads this to keep the result
   * dialog shut on a game that was restored rather than played on this
   * page, whose ending the reload already carries.
   */
  private restoredFromSave = false

  get restored(): boolean {
    return this.restoredFromSave
  }

  /**
   * Whether the game was already over when it opened: the position the
   * link gave is itself a mate or a draw (the story's stalemate and
   * insufficient material positions). A dead-but-playable opening — a
   * lone king and a pawn, as in the promotion story — is not over: a
   * game that starts with no move played is a game to play.
   */
  private readonly openedOver: boolean

  /**
   * `fen` is the position to start from; without one the game starts from
   * the normal opening position.
   */
  constructor(fen?: string) {
    this.live = new Chess(fen)
    this.originFen = fen ?? START_FEN
    this.originMoves = []
    // Only a link's position can be over before the first move: a game
    // started from the normal position is never over at move zero, and
    // a dead-but-playable opening (a lone king and a pawn) is a game.
    this.openedOver =
      fen !== undefined &&
      fen !== START_FEN &&
      this.readResult(new Chess(fen)) !== null
  }

  /**
   * A game rebuilt from a save (PSL-20): the position the save's moves
   * were replayed onto, already holding them. The save's record of how
   * the game ended is carried along when it has one — a resignation ends
   * on the player's decision, not on the position, so a restored
   * finished game shows the same result line the save shows, whatever
   * the moves read. Without one the game goes on like an ordinary game:
   * its verdict is read from the live position after every move, never
   * frozen from the position the save happened to hold.
   */
  static restore(startFen: string, moves: string[], result?: GameResult): Game {
    const game = new Game(startFen)
    for (const move of moves) game.live.move(move)
    game.originFen = startFen
    game.originMoves = [...moves]
    game.restoredFromSave = true
    game.savedResult = result
    return game
  }

  /**
   * Where the game came from: the position it was opened from and the
   * moves played onto it, as SAN. The page reads these back after every
   * change to write the same save back (PSL-20); they never feed the
   * rules.
   */
  get origin(): { fen: string; moves: string[] } {
    return { fen: this.originFen, moves: [...this.originMoves] }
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

  /** The result of a position, read from the position itself. */
  private readResult(position: Chess): GameResult | null {
    return gameResult({
      turn: position.turn(),
      isCheckmate: position.isCheckmate(),
      isStalemate: position.isStalemate(),
      isThreefoldRepetition: position.isThreefoldRepetition(),
      isDrawByFiftyMoves: position.isDrawByFiftyMoves(),
      isInsufficientMaterial: position.isInsufficientMaterial(),
    })
  }

  /**
   * How the game ended, or `null` while it can still go on. The game is
   * over only at the live position, and either before the first move —
   * when the position the link opened from was already finished — or
   * once a move has been played into it. A restored game carries the
   * result the save ended it on when the save carried one, a resignation
   * included; otherwise its verdict is read from the live position like
   * an ordinary game's. A dead but playable opening (a lone king and a
   * pawn, say) is a game to play, not a finished one.
   */
  get result(): GameResult | null {
    if (this.resigned !== null) return this.resigned
    if (this.reviewing) return null
    return this.liveResult()
  }

  /** Whether the game has ended, in checkmate, a draw or a resignation. */
  get over(): boolean {
    return this.result !== null
  }

  /**
   * Whether the game has ended, even while an earlier position is shown:
   * the verdict of the game itself, unlike `over`, which reads nothing
   * while the player reviews.
   */
  get ended(): boolean {
    return this.resigned !== null || this.liveResult() !== null
  }

  /** Whose turn it is in the live game, whatever position is shown. */
  get liveTurn(): 'white' | 'black' {
    return this.live.turn() === 'w' ? 'white' : 'black'
  }

  /** The verdict of the live game, from the save or the live position. */
  private liveResult(): GameResult | null {
    if (this.savedResult !== undefined) return this.savedResult
    if (this.moveCount === 0)
      return this.openedOver ? this.readResult(this.live) : null
    return this.readResult(this.live)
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
   * Ends the game by resignation, on the player's decision: the side that
   * resigns is the side the player holds (`playerIsWhite` says which —
   * White by default), so the loser is the player's colour and the engine
   * wins. The moves played stand — the game ends where it was played
   * to — and a New game or a Take back can still open it again. The
   * game ends on the player's decision rather than on a move, so the
   * position does not change and the board is told of the end through
   * the result the game now carries. Returns whether the game was still
   * playable and has now ended by resignation; once the game is over
   * there is nothing to resign and nothing changes.
   */
  resign(playerIsWhite = true): boolean {
    if (this.over) return false
    this.resigned = {
      kind: 'resignation',
      loser: playerIsWhite ? 'white' : 'black',
    }
    // The game ends at the live position: a review of the earlier game
    // is discarded with the rest of the play.
    this.viewIndex = null
    this.notify()
    return true
  }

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
   * made while an earlier position is shown or once the game is over.
   * `promotion` is the UCI promotion letter (`q`, `r`, `b`, `n`) for a
   * move that promotes.
   */
  move(from: string, to: string, promotion?: string): boolean {
    if (this.reviewing) return false
    // Once the game has ended no piece moves: the mate, stalemate or
    // draw that ended it is final.
    if (this.over) return false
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
   * Puts the position back to a game to be played, starting from
   * `fen`: the normal opening position unless one is given. Every move
   * played, every resignation and every step-back review is discarded,
   * the game is open again — a new game discards a finished one, a mate,
   * a draw and a resignation included — and a listener is notified.
   * Pressing New game on a game that is already the untouched opening
   * and was never resigned changes nothing and notifies no one.
   */
  newGame(fen?: string): void {
    const fresh = new Chess(fen)
    if (
      fresh.fen() === this.live.fen() &&
      this.viewIndex === null &&
      this.resigned === null &&
      this.restoredFromSave === false
    )
      return
    this.live = fresh
    this.viewIndex = null
    this.resigned = null
    this.restoredFromSave = false
    this.savedResult = undefined
    this.originFen = fen ?? START_FEN
    this.originMoves = []
    this.notify()
  }

  /**
   * Undoes the player's last move in the live game, with the engine's
   * reply after it when there is one, and returns to the live position,
   * so the player (White unless `playerIsWhite` is false) is on the move
   * again. With no move of the player's played — nothing at all, or only
   * the engine's opening — nothing changes. After the mate of an ended
   * game the position before the player's last move is playable again,
   * and a resignation is discarded with it: a take back opens the game
   * again. Returns whether a move was undone.
   */
  takeBack(playerIsWhite = true): boolean {
    const player = playerIsWhite ? 'w' : 'b'
    const history = this.live.history({ verbose: true })
    const last = history.findLastIndex((move) => move.color === player)
    if (last === -1) return false
    for (let i = history.length; i > last; i--) this.live.undo()
    // The take back lands on the live position: a review of the earlier
    // game is discarded with it, and so is a resignation — the game is
    // open again. The restored record of the save goes too: the position
    // the take back leaves is a game to play on, and the page will save
    // it as an ordinary game's from here on.
    this.viewIndex = null
    this.resigned = null
    this.restoredFromSave = false
    this.savedResult = undefined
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
