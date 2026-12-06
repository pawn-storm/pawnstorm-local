import { useCallback, useMemo, useSyncExternalStore, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import type {
  ChessboardOptions,
  PieceDropHandlerArgs,
  SquareHandlerArgs,
} from 'react-chessboard'
import type { Game } from '../game/game'

export type BoardProps = {
  game: Game
  orientation?: 'white' | 'black'
}

export function Board({ game, orientation = 'white' }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null)
  // The Game is mutable; subscribing through useSyncExternalStore is what
  // makes an accepted move re-render the board with the new position.
  const fen = useSyncExternalStore(game.subscribe, game.getSnapshot)

  const select = useCallback(
    (square: string) => {
      setSelected(game.legalTargets(square).length > 0 ? square : null)
    },
    [game],
  )

  const move = useCallback(
    (from: string, to: string) => {
      const moved = game.move(from, to)
      setSelected(null)
      return moved
    },
    [game],
  )

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (targetSquare === null) {
        setSelected(null)
        return false
      }
      return move(sourceSquare, targetSquare)
    },
    [move],
  )

  const handleSquareClick = useCallback(
    ({ square, piece }: SquareHandlerArgs) => {
      if (selected !== null && game.isLegalMove(selected, square)) {
        move(selected, square)
        return
      }
      // Selecting a piece that cannot move (empty square, opponent's
      // piece) does nothing; clicking the selected piece deselects it.
      if (selected === square) setSelected(null)
      else if (piece) select(square)
      else setSelected(null)
    },
    [game, move, select, selected],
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
      onPieceDrop: handlePieceDrop,
      onSquareClick: handleSquareClick,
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
    [fen, orientation, handlePieceDrop, handleSquareClick],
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
