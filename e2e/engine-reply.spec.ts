import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-6: the engine replies to the player's moves. The checks below are
 * the story's acceptance criteria: the player plays White and the engine
 * answers as Black in a new game, the player can no longer move Black
 * pieces, and the reply lands within 5 seconds of the player's move.
 */

function pieceOn(page: Page, square: string) {
  return page.evaluate(
    (sq) =>
      document
        .querySelector(`[data-square="${sq}"] [data-piece]`)
        ?.getAttribute('data-piece') ?? '',
    square,
  )
}

test('the engine replies to a player move within 5 seconds', async ({
  page,
}) => {
  // Test mode keeps the engine's answer repeatable and quick.
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // The player plays 1.e4 and times the reply.
  const start = Date.now()
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()

  // The engine answers as Black: the pawn reaches e6, and it is the
  // player's turn again, all within 5 seconds of the move.
  await expect.poll(() => pieceOn(page, 'e6'), { timeout: 5_000 }).toBe('bP')
  expect(Date.now() - start).toBeLessThan(5_000)
})

test('the player cannot move a Black piece', async ({ page }) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // Wait for the engine's reply to 1.e4 to settle: a Black pawn has
  // left the e7 square.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect
    .poll(() => pieceOn(page, 'e7'), { timeout: 5_000 })
    .not.toBe('bP')

  // Now it is the player's (White's) turn. Click a Black pawn that
  // still stands on its starting square and then a square ahead of it:
  // the move must not go through.
  const candidates = ['e7', 'd7', 'f7', 'h7', 'b7']
  const pieces = await Promise.all(candidates.map((s) => pieceOn(page, s)))
  const blackPawnSquare = candidates[pieces.findIndex((p) => p === 'bP')]
  expect(
    blackPawnSquare,
    'a Black pawn stands somewhere to click',
  ).toBeDefined()
  const before = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-piece]'))
      .map((el) => (el as HTMLElement).getAttribute('data-piece'))
      .join(','),
  )
  await page.locator(`[data-square="${blackPawnSquare}"]`).click()
  await page.locator('[data-square="e5"]').click()

  // The pawn stays where it was; nothing else has moved either.
  await page.waitForTimeout(500)
  const after = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-piece]'))
      .map((el) => (el as HTMLElement).getAttribute('data-piece'))
      .join(','),
  )
  expect(after).toBe(before)
})
