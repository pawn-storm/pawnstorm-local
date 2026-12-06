import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-2: pieces move by dragging or by clicking, and only legal moves are
 * played. Pieces are SVG inside react-chessboard, so mouse drag coordinates
 * are used for drags; clicks use the data-square hooks.
 */

function squareBox(page: Page, square: string) {
  return page.locator(`[data-square="${square}"]`).boundingBox()
}

function pieceOn(page: Page, square: string) {
  return page.locator(`[data-square="${square}"] [data-piece]`)
}

test('a piece moves to a legal square by dragging', async ({ page }) => {
  await page.goto('./')

  const from = (await squareBox(page, 'e2'))!
  const to = (await squareBox(page, 'e4'))!

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  })
  await page.mouse.up()

  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')
  await expect(pieceOn(page, 'e2')).toHaveCount(0)
})

test('a piece moves to a legal square by clicking twice', async ({ page }) => {
  await page.goto('./')

  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()

  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')
  await expect(pieceOn(page, 'e2')).toHaveCount(0)
})

test('an illegal click-move leaves the piece on its square', async ({
  page,
}) => {
  await page.goto('./')

  // e2 -> e5 is not a legal move for the pawn.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e5"]').click()

  await expect(pieceOn(page, 'e2')).toHaveAttribute('data-piece', 'wP')
  await expect(pieceOn(page, 'e5')).toHaveCount(0)
})

test('an illegal drag returns the piece to its square', async ({ page }) => {
  await page.goto('./')

  // e2 -> e5 is not a legal move for the pawn.
  const from = (await squareBox(page, 'e2'))!
  const to = (await squareBox(page, 'e5'))!

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  })
  await page.mouse.up()

  await expect(pieceOn(page, 'e2')).toHaveAttribute('data-piece', 'wP')
  await expect(pieceOn(page, 'e5')).toHaveCount(0)
})

test('a player cannot drag the opponent pieces before it is their turn', async ({
  page,
}) => {
  await page.goto('./')

  const from = (await squareBox(page, 'e7'))!
  const to = (await squareBox(page, 'e5'))!

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  })
  await page.mouse.up()

  await expect(pieceOn(page, 'e7')).toHaveAttribute('data-piece', 'bP')
  await expect(pieceOn(page, 'e5')).toHaveCount(0)
})
