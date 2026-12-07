import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Board } from './Board'
import { Game } from '../game/game'

function pieceOn(container: HTMLElement, square: string): string | null {
  return (
    container
      .querySelector(`[data-square="${square}"] [data-piece]`)
      ?.getAttribute('data-piece') ?? null
  )
}

/** Presses and clicks a square, as a real pointer click does. */
function clickSquare(container: HTMLElement, square: string) {
  const target = container.querySelector(`[data-square="${square}"]`)!
  act(() => {
    fireEvent.mouseDown(target)
    fireEvent.click(target)
  })
}

describe('Board', () => {
  it('exposes the board area as a region named "Chess board"', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)
    expect(
      screen.getByRole('region', { name: 'Chess board' }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64)
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('moves a piece by clicking the piece and then a legal square', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'g1')
    clickSquare(container, 'f3')
    expect(pieceOn(container, 'f3')).toBe('wN')
    expect(pieceOn(container, 'g1')).toBeNull()
    expect(game.fen).toContain('5N2')
  })

  it('keeps the piece put when the destination square is not legal', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    // e2 to e5 is not a legal move: the pawn may reach e3 or e4 only.
    clickSquare(container, 'e2')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e2')).toBe('wP')
    expect(pieceOn(container, 'e5')).toBeNull()
    // The failed attempt deselected the pawn, so clicking e4 alone
    // does nothing.
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e4')).toBeNull()
  })

  it('does not move a black piece on white to move', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e7')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e7')).toBe('bP')
    expect(pieceOn(container, 'e5')).toBeNull()
    expect(game.fen).toContain('rnbqkbnr/pppppppp')
  })

  it('lets black move after white has moved', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e4')).toBe('wP')

    clickSquare(container, 'e7')
    clickSquare(container, 'e5')
    expect(pieceOn(container, 'e5')).toBe('bP')
    expect(pieceOn(container, 'e7')).toBeNull()
  })

  it('deselects the selected piece when it is clicked again', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'e2')
    clickSquare(container, 'e2')
    // Nothing moved.
    expect(pieceOn(container, 'e2')).toBe('wP')
    expect(pieceOn(container, 'e4')).toBeNull()
    // The deselect left no selection: one click on e4 does nothing.
    clickSquare(container, 'e4')
    expect(pieceOn(container, 'e4')).toBeNull()
    expect(pieceOn(container, 'e2')).toBe('wP')
  })

  it('deselects when an unreachable square is clicked after selecting', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    clickSquare(container, 'g1')
    // a5 is not reachable from g1; clicking it deselects without moving.
    clickSquare(container, 'a5')
    expect(pieceOn(container, 'g1')).toBe('wN')
    // The selection is gone, so a single click on f3 does not move it.
    clickSquare(container, 'f3')
    expect(pieceOn(container, 'f3')).toBeNull()
    expect(pieceOn(container, 'g1')).toBe('wN')
  })
})

describe('Board notation', () => {
  it('paints the coordinate labels with high contrast on their square', () => {
    const game = new Game()
    const { container } = render(<Board game={game} />)

    const styleOf = (element: Element | null) =>
      element instanceof HTMLElement ? element.style : null

    // a1 is a dark square: its labels use a dark colour that keeps the
    // 4.5:1 contrast the story asks for.
    const a1 = container.querySelector<HTMLElement>('[data-square="a1"]')!
    expect(a1.style.backgroundColor).toBe('rgb(181, 136, 99)')
    expect(styleOf(a1.querySelector('span'))?.color).toBe('rgb(20, 24, 15)')

    // h1 is a light square: its labels use the other dark colour that
    // reaches the same contrast on the light background.
    const h1 = container.querySelector<HTMLElement>('[data-square="h1"]')!
    expect(h1.style.backgroundColor).toBe('rgb(240, 217, 181)')
    expect(styleOf(h1.querySelector('span'))?.color).toBe('rgb(47, 58, 40)')
  })
})
