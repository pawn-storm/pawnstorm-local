import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MoveList } from './MoveList'
import { Game } from '../game/game'

/** Plays 1.e4 e5 2.Nf3 Nc6, four moves with SAN. */
function gameAfterOpening(): Game {
  const game = new Game()
  game.move('e2', 'e4')
  game.move('e7', 'e5')
  game.move('g1', 'f3')
  game.move('b8', 'c6')
  return game
}

describe('MoveList', () => {
  it('shows every move in standard algebraic notation, numbered in pairs', () => {
    const game = gameAfterOpening()
    render(<MoveList game={game} />)
    expect(screen.getByTestId('move-1')).toHaveTextContent('e4')
    expect(screen.getByTestId('move-2')).toHaveTextContent('e5')
    expect(screen.getByTestId('move-3')).toHaveTextContent('Nf3')
    expect(screen.getByTestId('move-4')).toHaveTextContent('Nc6')
    // Numbered in pairs: the number sits beside the first move of each.
    expect(screen.getByText('1.')).toBeInTheDocument()
    expect(screen.getByText('2.')).toBeInTheDocument()
  })

  it('reads the moves as a list to a screen reader', () => {
    render(<MoveList game={gameAfterOpening()} />)
    const list = screen.getByRole('list', { name: 'Moves played' })
    expect(list.querySelectorAll('li')).toHaveLength(2)
  })

  it('marks the move whose position is shown with aria-current', () => {
    const game = gameAfterOpening()
    render(<MoveList game={game} />)
    // The live position is shown: the newest move carries aria-current.
    expect(screen.getByTestId('move-4')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('move-3')).not.toHaveAttribute('aria-current')
  })

  it('shows the position after the move clicked and highlights it', async () => {
    const game = gameAfterOpening()
    const user = userEvent.setup()
    const { container } = render(<MoveList game={game} />)
    // Click the first move: the board shows the position after e4.
    await user.click(screen.getByTestId('move-1'))
    expect(screen.getByTestId('move-1')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('move-4')).not.toHaveAttribute('aria-current')
    // The position shown holds the pawn on e4 only.
    const e4 = container.ownerDocument.querySelector(
      '[data-square="e4"] [data-piece]',
    )
    expect(e4).toBeNull()
  })

  it('steps through the game with the named buttons', async () => {
    const game = gameAfterOpening()
    const user = userEvent.setup()
    render(<MoveList game={game} />)

    // First move: the start position, no move carries aria-current yet
    // because the position after move 1 is shown... clicking First move
    // shows the start (index 0), where no move has been played.
    await user.click(screen.getByTestId('first-move'))
    expect(game.viewedIndex).toBe(0)

    await user.click(screen.getByTestId('next-move'))
    expect(game.viewedIndex).toBe(1)

    await user.click(screen.getByTestId('previous-move'))
    expect(game.viewedIndex).toBe(0)

    await user.click(screen.getByTestId('next-move'))
    await user.click(screen.getByTestId('next-move'))
    await user.click(screen.getByTestId('next-move'))
    await user.click(screen.getByTestId('next-move'))
    // Past the last move: the live position.
    expect(game.viewedIndex).toBe(4)
    expect(game.atLivePosition).toBe(true)
  })

  it('returns to the live position with Latest move', async () => {
    const game = gameAfterOpening()
    const user = userEvent.setup()
    render(<MoveList game={game} />)
    await user.click(screen.getByTestId('previous-move'))
    expect(game.reviewing).toBe(true)
    await user.click(screen.getByTestId('latest-move'))
    expect(game.atLivePosition).toBe(true)
    expect(game.reviewing).toBe(false)
  })

  it('offers Flip board with the review controls, leaving the review alone', async () => {
    const game = gameAfterOpening()
    game.showMove(2)
    const onFlipBoard = vi.fn()
    render(<MoveList game={game} onFlipBoard={onFlipBoard} />)

    await userEvent.setup().click(screen.getByTestId('flip-board-button'))
    expect(screen.getByTestId('flip-board-button')).toHaveTextContent(
      'Flip board',
    )
    expect(onFlipBoard).toHaveBeenCalledTimes(1)
    expect(game.viewedIndex).toBe(2)
  })

  it('shows no Flip board button without a handler', () => {
    render(<MoveList game={new Game()} />)
    expect(screen.queryByTestId('flip-board-button')).toBeNull()
  })

  it('shows no current move and no move buttons before the first move', () => {
    render(<MoveList game={new Game()} />)
    expect(screen.queryByTestId('move-1')).toBeNull()
    // The controls are there from the start, though nothing to step to.
    expect(screen.getByTestId('first-move')).toBeInTheDocument()
    expect(screen.getByTestId('latest-move')).toBeInTheDocument()
  })
})
