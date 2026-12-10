import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { Game } from '../game/game'

export type MoveListProps = {
  game: Game
  /**
   * Turns the board around. When given, a Flip board button sits with the
   * review controls: like them it changes only what is shown, never the
   * game or the position being reviewed.
   */
  onFlipBoard?: () => void
}

/**
 * The moves played so far, numbered in pairs, with the move whose
 * position is shown carrying `aria-current`.
 */
function movePairs(
  game: Game,
): { number: number; white: string; black?: string }[] {
  const history = game.history
  const pairs: { number: number; white: string; black?: string }[] = []
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({
      number: i / 2 + 1,
      white: history[i].san,
      ...(history[i + 1] === undefined ? {} : { black: history[i + 1].san }),
    })
  }
  return pairs
}

/**
 * The move list: every move played, in standard algebraic notation,
 * numbered in pairs. Clicking a move shows the position after it with
 * that move highlighted, and the move whose position is shown carries
 * `aria-current` so a screen reader reads which one is shown. The list
 * scrolls inside its own area and the newest move is kept in view.
 */
export function MoveList({ game, onFlipBoard }: MoveListProps) {
  // The Game is mutable; the same subscription the board uses keeps this
  // in step with every accepted move and every change of the position
  // shown.
  const shownIndex = useSyncExternalStore(game.subscribe, () =>
    String(game.viewedIndex),
  )
  const index = Number(shownIndex)

  // The scroll container: after every move the newest move is scrolled
  // into view inside the list's own area, never by growing the page.
  // Scroll the container itself rather than the move: scrollIntoView on
  // a child can also scroll the page, and the page must not grow.
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const list = listRef.current
    if (list === null) return
    list.scrollTop = list.scrollHeight
  }, [shownIndex])

  const pairs = movePairs(game)
  // The move carrying aria-current: the position after move `index`, or
  // nothing before the first move.
  const currentMove = index === 0 ? null : index

  return (
    <div className="move-list" data-testid="move-list">
      <ol className="move-list-items" ref={listRef} aria-label="Moves played">
        {pairs.map((pair, i) => (
          <li className="move-pair" key={pair.number}>
            <span className="move-number">{pair.number}.</span>
            <button
              type="button"
              className={`move-button${
                currentMove === i * 2 + 1 ? ' move-current' : ''
              }`}
              data-testid={`move-${i * 2 + 1}`}
              aria-current={currentMove === i * 2 + 1 ? 'step' : undefined}
              onClick={() => game.showMove(i * 2 + 1)}
            >
              {pair.white}
            </button>
            {pair.black !== undefined ? (
              <button
                type="button"
                className={`move-button${
                  currentMove === i * 2 + 2 ? ' move-current' : ''
                }`}
                data-testid={`move-${i * 2 + 2}`}
                aria-current={currentMove === i * 2 + 2 ? 'step' : undefined}
                onClick={() => game.showMove(i * 2 + 2)}
              >
                {pair.black}
              </button>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="move-controls">
        <button
          type="button"
          data-testid="first-move"
          onClick={() => game.showMove(0)}
        >
          First move
        </button>
        <button
          type="button"
          data-testid="previous-move"
          onClick={() => game.showMove(Math.max(0, index - 1))}
        >
          Previous move
        </button>
        <button
          type="button"
          data-testid="next-move"
          onClick={() => game.showMove(index + 1)}
        >
          Next move
        </button>
        <button
          type="button"
          data-testid="latest-move"
          onClick={() => game.showLivePosition()}
        >
          Latest move
        </button>
        {onFlipBoard !== undefined && (
          <button
            type="button"
            data-testid="flip-board-button"
            onClick={onFlipBoard}
          >
            Flip board
          </button>
        )}
      </div>
    </div>
  )
}
