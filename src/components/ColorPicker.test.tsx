import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ColorPicker } from './ColorPicker'

describe('ColorPicker', () => {
  it('asks which colour to play, with the current choice preselected', () => {
    render(<ColorPicker value="white" onChoose={vi.fn()} onCancel={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Choose your colour' })
    expect(dialog).toHaveFocus()
    expect(screen.getByTestId('choose-white')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('choose-black')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('preselects Black when Black is the current choice', () => {
    render(<ColorPicker value="black" onChoose={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByTestId('choose-black')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('reports the colour chosen', async () => {
    const onChoose = vi.fn()
    render(<ColorPicker value="white" onChoose={onChoose} onCancel={vi.fn()} />)
    await userEvent.setup().click(screen.getByTestId('choose-black'))
    expect(onChoose).toHaveBeenCalledWith('black')
  })

  it('cancels with the Cancel button and with Escape, choosing nothing', async () => {
    const onChoose = vi.fn()
    const onCancel = vi.fn()
    render(
      <ColorPicker value="white" onChoose={onChoose} onCancel={onCancel} />,
    )
    await userEvent.setup().click(screen.getByTestId('color-cancel'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(2)
    expect(onChoose).not.toHaveBeenCalled()
  })
})
