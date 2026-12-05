import { Chessboard } from 'react-chessboard'

type BoardProps = {
  fen: string
  orientation?: 'white' | 'black'
}

export function Board({ fen, orientation = 'white' }: BoardProps) {
  return (
    <div className="board" data-testid="board">
      <Chessboard
        options={{
          id: 'main-board',
          position: fen,
          boardOrientation: orientation,
          allowDragging: false,
        }}
      />
    </div>
  )
}
