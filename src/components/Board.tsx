import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Chessboard } from 'react-chessboard'
import type {
  ChessboardOptions,
  PieceDropHandlerArgs,
  PieceHandlerArgs,
  SquareHandlerArgs,
  SquareRenderer,
} from 'react-chessboard'
import type { ChessEngine } from '../engine'
import type { Game } from '../game/game'
import type { HintArrow } from '../game/hint'
import { squareHighlights } from '../game/highlights'
import type { SquareHighlights } from '../game/highlights'
import { resultText } from '../game/result'
import { PromotionPicker } from './PromotionPicker'
import type { PromotionLetter } from './PromotionPicker'
import { ResultDialog } from './ResultDialog'

export type BoardProps = {
  game: Game
  /**
   * Which colour the player holds. The board accepts the player's moves
   * on this side's turn only, and the engine replies whenever it is the
   * other side's turn. Defaults to White.
   */
  playerColor?: 'white' | 'black'
  /**
   * Which way the board faces: the side at the bottom. Independent of
   * the colour the player plays — flipping the board changes nothing
   * about who moves which pieces.
   */
  orientation?: 'white' | 'black'
  /**
   * The engine the board asks for its reply after the player's move.
   * Without one the board never replies to a move.
   */
  engine?: ChessEngine
  /**
   * Bumped by the page each time a new game starts, so a move or a
   * pending engine reply from the game that was just left can never land
   * on the board below.
   */
  gameId?: number
  /**
   * Called after a New game started from the result dialog, so the page
   * can bump its own record of which game is being played.
   */
  onNewGame?: (color: 'white' | 'black') => void
  /**
   * The hint to show: the arrow from the piece to the square of the
   * engine's best move, and the words it is also given as, for a screen
   * reader. `null` (the default) shows no hint; the page clears it
   * whenever the game changes.
   */
  hint?: { arrow: HintArrow; text: string } | null
}

export function Board({
  game,
  playerColor = 'white',
  orientation = 'white',
  engine,
  gameId = 0,
  onNewGame,
  hint = null,
}: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null)
  /**
   * The promotion waiting for a piece choice: the squares of the pawn's
   * move and the picker's position in the viewport. While it stands, no
   * move is played until a piece is chosen.
   */
  const [promotion, setPromotion] = useState<{
    from: string
    to: string
    square: { top: number; left: number; size: number }
  } | null>(null)
  // The dialog is dismissed once per game. The dismissal is remembered
  // with the game and the game identity it was dismissed for, so a New
  // game that leaves the game behind clears it with the game: the next
  // finished game opens its dialog again instead of inheriting the
  // dismissal of a game that is no longer played.
  //
  // A game opened from a save (PSL-20) comes back already finished and
  // carries its result from the start: that is what the reload is meant
  // to restore, not a surprise dialog, so the dialog stays shut for a
  // game that was restored rather than played on this page.
  const [dismissedFor, setDismissedFor] = useState<{
    game: Game
    gameId: number
  } | null>(null)
  const resultOpen =
    game.restored === false &&
    (dismissedFor === null ||
      dismissedFor.game !== game ||
      dismissedFor.gameId !== gameId)
  const boardRef = useRef<HTMLDivElement>(null)
  // The Game is mutable; subscribing through useSyncExternalStore is what
  // makes an accepted move re-render the board with the new position.
  const fen = useSyncExternalStore(game.subscribe, game.getSnapshot)
  // The engine's side: the colour the player does not hold. The engine
  // replies whenever it is the engine's turn, whichever colour that is.
  const engineColor: 'white' | 'black' =
    playerColor === 'white' ? 'black' : 'white'
  // While the engine searches for its reply, player input is blocked: the
  // board is only interactive on the player's turn and only between the
  // engine's searches.
  const thinking = engine !== undefined && game.turn !== playerColor

  // After an accepted player move, ask the engine for a move of its own
  // and play it through the same Game code, so the rules stay in one
  // place. The move is applied only when it is still the engine's turn:
  // a fast remount or a position where the game is over must not get a
  // stale reply.
  //
  // fen is read from the board's own subscription, not from the mutable
  // Game: a move can land after the render (a queued click), and the
  // effect must then ask about the position the click produced, not an
  // older one or the game's end state.
  //
  // Every search is tagged with the game it was asked for (the gameId
  // prop bumps on every New game) and the position it was asked about.
  // When the reply arrives the tag is read back: a New game or a take
  // back that landed while the engine searched left a game or a position
  // the reply no longer belongs to, and the reply is discarded without
  // ever reaching the board or the move list.
  useEffect(() => {
    if (engine === undefined || game.turn !== engineColor) return
    // The engine is asked only about the live position: while the player
    // reviews an earlier one, a reply to it belongs to no position shown.
    if (game.reviewing) return
    // The engine is not asked about a finished game: the mate or draw
    // that ended it needs no reply.
    if (game.over) return
    let cancelled = false
    const tag = `${gameId}:${fen}`
    const reply = async (): Promise<void> => {
      try {
        // When the engine opens the game as White it may still be
        // loading: bestMove waits until it is ready rather than refusing.
        const move = await engine.bestMove(fen)
        if (
          cancelled ||
          move === null ||
          // A resignation that landed while the engine searched ended the
          // game: the move it was thinking about is discarded.
          game.over ||
          game.turn !== engineColor ||
          `${gameId}:${game.getSnapshot()}` !== tag
        )
          return
        // The move is applied only when it is still the engine's turn: a
        // fast remount or a finished game must not get a stale reply. The
        // UCI move can carry a promotion letter (e7e8q); Game.move reads
        // the promotion itself.
        game.move(move.slice(0, 2), move.slice(2, 4), move.slice(4))
      } catch {
        // The engine failed (or became unavailable mid-search): the move
        // stays played and the page reports the engine cannot reply,
        // which the footer status already carries.
      }
    }
    void reply()
    return () => {
      cancelled = true
    }
  }, [engine, fen, game, gameId, engineColor])

  // The effect and the event handlers below consult the turn through the
  // Game itself, never a captured value: a queued click must be refused at
  // the moment it lands, after the engine has replied.
  const select = useCallback(
    (square: string) => {
      if (game.turn !== playerColor) return
      // Once the game is over no piece moves, so nothing is selected.
      if (game.over) return
      setSelected(game.legalTargets(square).length > 0 ? square : null)
    },
    [game, playerColor],
  )

  /**
   * Where the promotion picker opens: over the promotion square, in
   * viewport pixels, measured from the square's own node so the picker
   * covers the square it promotes on at any board size.
   */
  const measureSquare = useCallback((square: string) => {
    const node = boardRef.current?.querySelector(`[data-square="${square}"]`)
    if (node == null) return null
    const box = node.getBoundingClientRect()
    return { top: box.top, left: box.left, size: box.width }
  }, [])

  /**
   * Offers the move to the picker when it would promote, and plays it
   * otherwise. Returns whether the move was played; a promotion is not
   * played here — choosing a piece in the picker plays it.
   */
  const offerOrMove = useCallback(
    (from: string, to: string): boolean => {
      if (game.turn !== playerColor) return false
      // The board refuses to move once the game is over, the same way
      // Game.move does.
      if (game.over) return false
      const pieces = game.promotions(from, to)
      if (pieces.length > 0) {
        const square = measureSquare(to)
        if (square === null) return false
        setPromotion({ from, to, square })
        setSelected(null)
        return false
      }
      const moved = game.move(from, to)
      setSelected(null)
      return moved
    },
    [game, measureSquare, playerColor],
  )

  const handlePieceDragBegin = useCallback(
    ({ square }: PieceHandlerArgs) => {
      if (thinking) return
      if (square) select(square)
    },
    [select, thinking],
  )

  // Selection is owned by the press (mousedown), not the click: the
  // library only reports a drag after the pointer has moved past its
  // activation threshold, so a bare press on a piece must already select
  // it for the legal-move marks to show while the drag is being started.
  // Pressing a piece toggles its selection; pressing a legal destination
  // leaves the selection alone so the click that follows can make the
  // move; pressing anywhere else clears the selection.
  const handleSquareMouseDown = useCallback(
    ({ square, piece }: SquareHandlerArgs) => {
      if (thinking || promotion !== null) return
      if (selected !== null && game.isLegalMove(selected, square)) return
      if (piece === null) {
        setSelected(null)
        return
      }
      setSelected((current) =>
        current === square
          ? null
          : game.legalTargets(square).length > 0
            ? square
            : null,
      )
    },
    [game, promotion, selected, thinking],
  )

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (thinking || promotion !== null) {
        setSelected(null)
        return false
      }
      if (targetSquare === null) {
        setSelected(null)
        return false
      }
      return offerOrMove(sourceSquare, targetSquare)
    },
    [offerOrMove, promotion, thinking],
  )

  // The piece standing on a square, read from the FEN; the board keeps
  // no other record of the position. The library's own piece map is not
  // consulted because it can lag the FEN by a render.
  const pieceAt = useCallback(
    (square: string): string | undefined => {
      const field = fen.split(' ')[0]
      const rank = 8 - Number(square[1])
      const file = square.charCodeAt(0) - 97
      // Walk the placement field to the target rank: a slash ends a
      // rank. Then walk that rank counting squares — a digit counts as
      // that many empty squares, a letter is one piece.
      let i = 0
      for (let row = 0; row < rank; row++) {
        const slash = field.indexOf('/', i)
        if (slash === -1) return undefined
        i = slash + 1
      }
      let seen = 0
      while (i < field.length && field[i] !== '/') {
        const ch = field[i]
        if (ch >= '1' && ch <= '8') {
          seen += Number(ch)
        } else {
          if (seen === file) return ch
          seen += 1
        }
        i += 1
      }
      return undefined
    },
    [fen],
  )

  // Whether a square holds a piece of the other colour. The colour is
  // not guessed from the case of a FEN character: the game knows whose
  // turn it is, so a lowercase letter on White's move is the enemy.
  const enemyOn = useCallback(
    (square: string): boolean => {
      const piece = pieceAt(square)
      if (piece === undefined || selected === null) return false
      const own = pieceAt(selected)
      if (own === undefined) return false
      const ownIsWhite = own === own.toUpperCase()
      const pieceIsWhite = piece === piece.toUpperCase()
      return ownIsWhite !== pieceIsWhite
    },
    [pieceAt, selected],
  )

  // The press already selected or cleared the piece (see
  // handleSquareMouseDown), so a click only has one job left: when the
  // selected piece can reach the clicked square, make the move — or,
  // when the move would promote, open the picker instead.
  const handleSquareClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      if (thinking || promotion !== null) return
      if (selected !== null && game.isLegalMove(selected, square)) {
        offerOrMove(selected, square)
      }
    },
    [game, offerOrMove, promotion, selected, thinking],
  )

  const squareStyles = useMemo<SquareHighlights>(
    () =>
      squareHighlights({
        targets: selected === null ? [] : game.legalTargets(selected),
        lastMove: game.lastMove,
        checkedKing: game.checkedKingSquare,
        // A marked destination is a capture when the piece there is
        // of the other colour.
        pieceOn: enemyOn,
      }),
    [selected, game, enemyOn],
  )

  // The game's end: null while the game goes on, the result's line when
  // it has ended (the game decides it, from the live position).
  const result = game.result
  const resultLine =
    result === null ? null : resultText(result, playerColor === 'white')

  // The data-highlight attribute on the inner div is the test hook.
  // react-chessboard renders the highlight styles from squareStyles on
  // the square's own node; the marker rides along in the style map, and
  // the renderer puts it on a real DOM node and drops it from the inline
  // style so nothing invalid is rendered.
  const squareRenderer = useCallback<SquareRenderer>(
    ({ square, children }) => {
      const { 'data-highlight': highlight, ...style } =
        squareStyles[square] ?? {}
      return (
        <div
          data-highlight={highlight}
          // The square node itself carries the light/dark colour; this
          // layer is transparent so both marks stay visible.
          style={{ width: '100%', height: '100%', ...style }}
        >
          {children}
        </div>
      )
    },
    [squareStyles],
  )

  // The hint is drawn by the library's own arrows prop: one arrow from
  // the piece to the square of the engine's best move.
  const arrows = useMemo(() => (hint === null ? [] : [hint.arrow]), [hint])

  const options = useMemo<ChessboardOptions>(
    () => ({
      id: 'main-board',
      position: fen,
      boardOrientation: orientation,
      // The library animates a position change asynchronously; with
      // animations off the new position is shown immediately, which
      // keeps the board in step with the game.
      showAnimations: false,
      onPieceDrag: handlePieceDragBegin,
      onPieceDrop: handlePieceDrop,
      onSquareClick: handleSquareClick,
      onSquareMouseDown: handleSquareMouseDown,
      arrows,
      squareStyles,
      squareRenderer,
      // The square colours are the library's own; the notation colours are
      // picked so the coordinate labels reach a 4.5:1 contrast ratio
      // against the square they sit on (#2f3a28 on #f0d9b5 is ~8.7:1,
      // #14180f on #b58863 is ~5.7:1). The dark square's label is the dark
      // colour rather than the light one, which cannot reach the ratio.
      lightSquareStyle: { backgroundColor: '#f0d9b5' },
      darkSquareStyle: { backgroundColor: '#b58863' },
      lightSquareNotationStyle: { color: '#2f3a28' },
      darkSquareNotationStyle: { color: '#14180f' },
    }),
    [
      fen,
      orientation,
      handlePieceDragBegin,
      handlePieceDrop,
      handleSquareClick,
      handleSquareMouseDown,
      arrows,
      squareStyles,
      squareRenderer,
    ],
  )

  const handleChoosePromotion = useCallback(
    (piece: PromotionLetter) => {
      if (promotion === null) return
      // The chosen piece is played through the same Game.move as any
      // other move: the pawn becomes it on the promotion square, the
      // move or capture sound plays, and the engine reply effect picks
      // the new position up from the board's own subscription.
      const played = game.move(promotion.from, promotion.to, piece)
      setPromotion(null)
      if (played) setSelected(null)
    },
    [game, promotion],
  )

  const handleCancelPromotion = useCallback(() => {
    // Cancelling plays nothing: the pawn stays where it was and it is
    // still the player's turn.
    setPromotion(null)
  }, [])

  return (
    <div
      ref={boardRef}
      className="board"
      data-testid="board"
      role="region"
      aria-label="Chess board"
    >
      <Chessboard options={options} />
      {/* The hint also as words, for a screen reader; a sighted player
          reads the same words from the arrow's move. The element is
          mounted once the hint exists and never remounted while it
          stands, so the live region announces the hint once. */}
      {hint !== null && (
        <p className="hint-text" data-testid="hint-text">
          {hint.text}
        </p>
      )}
      {promotion !== null && (
        <PromotionPicker
          square={promotion.square}
          onChoose={handleChoosePromotion}
          onCancel={handleCancelPromotion}
        />
      )}
      {resultLine !== null && resultOpen && (
        <ResultDialog
          text={resultLine}
          onClose={() => setDismissedFor({ game, gameId })}
          onNewGame={() => {
            // The dialog's New game discards the finished game (the
            // page bumps its gameId, so a pending engine reply from
            // this game is discarded with it), clears the selection,
            // the promotion and the result-dialog dismissal with it,
            // and closes this dialog with it.
            game.newGame()
            onNewGame?.(playerColor)
            setSelected(null)
            setPromotion(null)
            setDismissedFor(null)
          }}
        />
      )}
      {resultLine !== null && (
        <p className="game-result" data-testid="game-result" role="status">
          {resultLine}
        </p>
      )}
    </div>
  )
}
