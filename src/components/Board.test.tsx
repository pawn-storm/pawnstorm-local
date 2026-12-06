import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Board } from './Board'
import { START_FEN } from '../game/position'

describe('Board', () => {
  it('exposes the board area as a region named "Chess board"', () => {
    render(<Board fen={START_FEN} />)
    expect(
      screen.getByRole('region', { name: 'Chess board' }),
    ).toBeInTheDocument()
  })
})
