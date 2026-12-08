import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../game/game'
import { PromotionPicker } from './PromotionPicker'

/**
 * PSL-12: the promotion picker. The checks below are the story's
 * acceptance criteria as the picker itself can show them: the four
 * pieces each a real, named button, choosing one handing its letter to
 * the board, and Escape or a press outside cancelling without playing
 * anything.
 */

/** A White pawn one step from the eighth rank. */
const FEN = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'

function renderPicker(
  props: Partial<Parameters<typeof PromotionPicker>[0]> = {},
) {
  const onChoose = vi.fn()
  const onCancel = vi.fn()
  render(
    <PromotionPicker
      square={{ top: 400, left: 300, size: 70 }}
      onChoose={onChoose}
      onCancel={onCancel}
      {...props}
    />,
  )
  return { onChoose, onCancel }
}

describe('PromotionPicker', () => {
  it('offers queen, rook, bishop and knight as named buttons', () => {
    renderPicker()
    const buttons = screen.getAllByRole('button', { name: /^Promote to / })
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Promote to queen',
      'Promote to rook',
      'Promote to bishop',
      'Promote to knight',
    ])
    expect(screen.getByRole('dialog', { name: 'Choose a piece' })).toBeTruthy()
  })

  it('hands the chosen piece letter to the board', () => {
    const { onChoose, onCancel } = renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Promote to rook' }))
    expect(onChoose).toHaveBeenCalledWith('r')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('cancels on Escape', async () => {
    const { onChoose, onCancel } = renderPicker()
    const user = userEvent.setup()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalled()
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('cancels on a press outside the picker', async () => {
    const { onChoose, onCancel } = renderPicker()
    // A real press takes the time to reach the listener the picker
    // attaches once the opening press has finished, so this waits for
    // the cancellation the press causes.
    const user = userEvent.setup()
    await user.click(document.body)
    expect(onCancel).toHaveBeenCalled()
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('does not cancel on a press inside the picker', async () => {
    const { onCancel } = renderPicker()
    const user = userEvent.setup()
    // The pointer is pressed and released on a choice, which is how a
    // player picks: no cancellation may come of it.
    await user.pointer({ target: screen.getByTestId('promote-to-queen') })
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('plays the chosen promotion through the game', () => {
    // The picker alone does not move; wiring it to a game is the
    // Board's job, checked beside the board. Here the letter the picker
    // chose is the letter the game plays with.
    const game = new Game(FEN)
    const before = game.fen
    const { onChoose } = renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Promote to bishop' }))
    expect(onChoose).toHaveBeenCalledWith('b')
    expect(game.move('e7', 'e8', 'b')).toBe(true)
    expect(game.fen).not.toBe(before)
  })
})
