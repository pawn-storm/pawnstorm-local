import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { StartPositionDialog } from './StartPositionDialog'

/**
 * PSL-21: the dialog "Start from position" opens. The checks below are
 * the story's acceptance criteria as the dialog itself can show them:
 * a field to paste a FEN, a valid one handed to the page with a Start
 * press, an invalid one showing an error next to the field and
 * changing nothing, and Cancel or Escape closing it without starting.
 */

function renderDialog(
  props: Partial<Parameters<typeof StartPositionDialog>[0]> = {},
) {
  const onStart = vi.fn()
  const onCancel = vi.fn()
  render(
    <StartPositionDialog onStart={onStart} onCancel={onCancel} {...props} />,
  )
  return { onStart, onCancel }
}

describe('StartPositionDialog', () => {
  it('opens a labelled field to paste a FEN and moves focus into it', () => {
    renderDialog()
    const dialog = screen.getByTestId('start-position-dialog')
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(dialog).toHaveAttribute('aria-label', 'Start from a position')
    const input = screen.getByTestId('start-position-input')
    expect(input).toHaveFocus()
    expect(screen.getByText('Paste a FEN')).toBeInTheDocument()
  })

  it('shows the position the page loaded from in the field', () => {
    const fen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
    renderDialog({ initialFen: fen })
    expect(screen.getByTestId('start-position-input')).toHaveValue(fen)
  })

  it('hands a valid FEN to the page when Start is pressed', async () => {
    const user = userEvent.setup()
    const { onStart } = renderDialog()
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    await user.type(screen.getByTestId('start-position-input'), fen)
    await user.click(screen.getByTestId('start-position-confirm'))
    expect(onStart).toHaveBeenCalledWith(fen)
  })

  it('shows an error next to the field for an invalid FEN and starts nothing', async () => {
    const user = userEvent.setup()
    const { onStart } = renderDialog()
    await user.type(screen.getByTestId('start-position-input'), 'nonsense')
    await user.click(screen.getByTestId('start-position-confirm'))
    const error = screen.getByTestId('start-position-error')
    expect(error).toHaveTextContent(/not a valid chess position/)
    expect(screen.getByTestId('start-position-input')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(onStart).not.toHaveBeenCalled()
  })

  it('clears the error once the field is typed in again', async () => {
    const user = userEvent.setup()
    renderDialog()
    const input = screen.getByTestId('start-position-input')
    await user.type(input, 'nonsense')
    await user.click(screen.getByTestId('start-position-confirm'))
    expect(screen.getByTestId('start-position-error')).toBeInTheDocument()
    await user.type(input, 'x')
    expect(screen.queryByTestId('start-position-error')).not.toBeInTheDocument()
  })

  it('starts from a valid FEN typed with Enter too', async () => {
    const user = userEvent.setup()
    const { onStart } = renderDialog()
    const fen = '4k3/8/8/8/8/8/4P3/RNBQK3 w - - 0 1'
    await user.type(screen.getByTestId('start-position-input'), fen)
    await user.type(screen.getByTestId('start-position-input'), '{Enter}')
    expect(onStart).toHaveBeenCalledWith(fen)
  })

  it('cancels with the Cancel button and with Escape, starting nothing', async () => {
    const user = userEvent.setup()
    const first = renderDialog()
    await user.click(screen.getByTestId('start-position-cancel'))
    expect(first.onCancel).toHaveBeenCalled()
    expect(first.onStart).not.toHaveBeenCalled()
  })

  it('cancels with Escape', () => {
    const { onCancel } = renderDialog()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalled()
  })
})
