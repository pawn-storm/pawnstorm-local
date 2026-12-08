import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
  useState,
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
import { squareHighlights } from '../game/highlights'
import type { SquareHighlights } from '../game/highlights'

export type BoardProps = {
  game: Game
  orientation?: 'white' | 'black'
  /**
   * The engine the board asks for its reply after an accepted player move.
   * Without one the board never replies to a move.
   */
  engine?: ChessEngine
}

export function Board({ game, orientation = 'white', engine }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null)
  // The Game is mutable; subscribing through useSyncExternalStore is what
  // makes an accepted move re-render the board with the new position.
  const fen = useSyncExternalStore(game.subscribe, game.getSnapshot)
  // While the engine searches for its reply, player input is blocked: the
  // board is only interactive on the player's turn and only between the
  // engine's searches.
  const thinking = engine !== undefined && game.turn !== 'white'

  // After an accepted player move, ask the engine for a Black move and play
  // it through the same Game code, so the rules stay in one place. The move
  // is applied only when it is still Black's turn: a fast remount or a
  // position where the game is over must not get a stale reply.
  //
  // fen is read from the board's own subscription, not from the mutable
  // Game: a move can land after the render (a queued click), and the
  // effect must then ask about the position the click produced, not an
  // older one or the game's end state.
  useEffect(() => {
    if (engine === undefined || game.turn !== 'black') return
    // The engine is asked only about the live position: while the player
    // reviews an earlier one, a reply to it belongs to no position shown.
    if (game.reviewing) return
    let cancelled = false
    const reply = async (): Promise<void> => {
      try {
        const move = await engine.bestMove(fen)
        if (cancelled || move === null || game.turn !== 'black') return
        // The move is applied only when it is still Black's turn: a fast
        // remount or a finished game must not get a stale reply. The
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
  }, [engine, fen, game])

  // The effect and the event handlers below consult the turn through the
  // Game itself, never a captured value: a queued click must be refused at
  // the moment it lands, after the engine has replied.
  const select = useCallback(
    (square: string) => {
      if (game.turn !== 'white') return
      setSelected(game.legalTargets(square).length > 0 ? square : null)
    },
    [game],
  )

  const move = useCallback(
    (from: string, to: string) => {
      // Only the player (White) moves pieces; the engine's move goes
      // through the same Game.move but not through the board's input.
      if (game.turn !== 'white') return false
      const moved = game.move(from, to)
      setSelected(null)
      return moved
    },
    [game],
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
      if (thinking) return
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
    [game, selected, thinking],
  )

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (thinking) {
        setSelected(null)
        return false
      }
      if (targetSquare === null) {
        setSelected(null)
        return false
      }
      return move(sourceSquare, targetSquare)
    },
    [move, thinking],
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
  // selected piece can reach the clicked square, make the move.
  const handleSquareClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      if (thinking) return
      if (selected !== null && game.isLegalMove(selected, square)) {
        move(selected, square)
      }
    },
    [game, move, selected, thinking],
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
      squareStyles,
      squareRenderer,
    ],
  )

  return (
    <div
      className="board"
      data-testid="board"
      role="region"
      aria-label="Chess board"
    >
      <Chessboard options={options} />
    </div>
  )
}
