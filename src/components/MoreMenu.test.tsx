import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MoreMenu } from './MoreMenu'

function setup() {
  render(
    <>
      <p>the page</p>
      <MoreMenu>
        <button type="button">Inside</button>
      </MoreMenu>
    </>,
  )
  return screen.getByTestId('more-button')
}

describe('MoreMenu', () => {
  it('starts closed, with no panel in the page', () => {
    const button = setup()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: 'More controls' })).toBeNull()
    expect(screen.queryByText('Inside')).toBeNull()
  })

  it('opens the panel on click and names the panel it controls', async () => {
    const user = userEvent.setup()
    const button = setup()
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const panel = screen.getByRole('group', { name: 'More controls' })
    expect(button).toHaveAttribute('aria-controls', panel.id)
    expect(screen.getByText('Inside')).toBeInTheDocument()
  })

  it('closes on a second click of the More button', async () => {
    const user = userEvent.setup()
    const button = setup()
    await user.click(button)
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Inside')).toBeNull()
  })

  it('closes on Escape and returns focus to the More button', async () => {
    const user = userEvent.setup()
    const button = setup()
    await user.click(button)
    screen.getByText('Inside').focus()
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Inside')).toBeNull()
    expect(button).toHaveFocus()
  })

  it('closes on a press outside and returns focus to the More button', async () => {
    const user = userEvent.setup()
    const button = setup()
    await user.click(button)
    await user.click(screen.getByText('the page'))
    expect(screen.queryByText('Inside')).toBeNull()
    await vi.waitFor(() => expect(button).toHaveFocus())
  })

  it('stays open for a press inside the panel', async () => {
    const user = userEvent.setup()
    const button = setup()
    await user.click(button)
    await user.click(screen.getByText('Inside'))
    expect(screen.getByText('Inside')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })
})
