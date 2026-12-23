import { useId } from 'react'
import { BOARD_COLOURS, type BoardColoursId } from '../theme/board-colours'

export type BoardColourPickerProps = {
  value: BoardColoursId
  onChange: (value: BoardColoursId) => void
}

/**
 * The "Board colours" group of the More panel (issue #40): one radio
 * button per board, each with its name and a sample of its two squares.
 * Real radio buttons carry the keyboard and screen-reader behaviour, and
 * their dot marks the current choice without relying on colour.
 */
export function BoardColourPicker({ value, onChange }: BoardColourPickerProps) {
  const name = useId()
  return (
    <fieldset className="board-colours">
      <legend>Board colours</legend>
      {BOARD_COLOURS.map((board) => (
        <label
          key={board.id}
          className="board-colour"
          data-testid={`board-colour-${board.id}`}
        >
          <input
            type="radio"
            name={name}
            value={board.id}
            checked={value === board.id}
            onChange={() => onChange(board.id)}
          />
          <span className="board-colour-sample" aria-hidden="true">
            <span style={{ backgroundColor: board.light }} />
            <span style={{ backgroundColor: board.dark }} />
          </span>
          <span className="board-colour-name">{board.name}</span>
        </label>
      ))}
    </fieldset>
  )
}
