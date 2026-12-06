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
