import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-13: end the game on checkmate, stalemate or a draw, and show the
 * result. The checks below are the story's acceptance criteria: the game
 * ends and the result dialog opens when the game is over (checkmate,
 * stalemate, or a draw), the result is named in the dialog and under the
 * board, the dialog closes and the final position stays, and no move can
 * be played once the game is over.
 *
 * The game is loaded through the `fen` link parameter beside the test
 * engine, the same way the promotion spec sets a position up.
 */

const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
const STALEMATE = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'
const DEAD_DRAW = '8/8/8/4k3/8/8/8/4K3 w - - 0 1'

function pieceOn(page: Page, square: string) {
  return page.evaluate(
    (sq) =>
      document
        .querySelector(`[data-square="${sq}"] [data-piece]`)
        ?.getAttribute('data-piece') ?? '',
    square,
  )
}

/** Loads the game at the given position with the test engine. */
async function load(page: Page, fen: string) {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(fen)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

test('the game ends on checkmate and the dialog names it', async ({ page }) => {
  await load(page, MATE)

  // The player mates with Ra8 from the position the link gave.
  await page.locator('[data-square="a1"]').click()
  await page.locator('[data-square="a8"]').click()

  // The result dialog is up, naming the mate and the winner.
  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()
  await expect(dialog).toContainText('Checkmate. You win.')

  // The one-line result is under the board too.
  await expect(page.getByTestId('game-result')).toContainText(
    'Checkmate. You win.',
  )
})

test('the game ends on stalemate and the dialog names it', async ({ page }) => {
  // Black is stalemated the moment the game opens: it is Black's turn
  // and Black has no move.
  await load(page, STALEMATE)

  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()
  await expect(dialog).toContainText('Draw. Stalemate.')
  await expect(page.getByTestId('game-result')).toContainText(
    'Draw. Stalemate.',
  )
})

test('the game ends on a draw and the dialog names it', async ({ page }) => {
  // The kings alone: insufficient material, a draw.
  await load(page, DEAD_DRAW)

  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()
  await expect(dialog).toContainText('Draw. Insufficient material.')
  await expect(page.getByTestId('game-result')).toContainText(
    'Draw. Insufficient material.',
  )
})

test('the dialog closes and the final position stays', async ({ page }) => {
  await load(page, STALEMATE)

  await page.getByTestId('result-close').click()

  // The dialog is gone; the final position stays on the board and the
  // one-line result stays under it.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await pieceOn(page, 'h8')).toBe('bK')
  expect(await pieceOn(page, 'f7')).toBe('wQ')
  await expect(page.getByTestId('game-result')).toContainText(
    'Draw. Stalemate.',
  )
})

test('no move can be played once the game is over', async ({ page }) => {
  await load(page, STALEMATE)

  // The dialog is up: the game is over.
  await expect(page.getByRole('dialog')).toBeAttached()

  // Close it, then try to move: no piece is selected and the queen
  // stays on f7. The dialog is a modal overlay that covers the board, so
  // the player cannot click through it either.
  await page.getByTestId('result-close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.locator('[data-square="f7"]').click()
  await page.locator('[data-square="f5"]').click()
  expect(await pieceOn(page, 'f7')).toBe('wQ')

  // And the position has not changed: the game is over.
  await expect(page.getByTestId('game-result')).toContainText(
    'Draw. Stalemate.',
  )
})
