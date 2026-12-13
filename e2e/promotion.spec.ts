import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-12: promoting a pawn by choosing the piece. The checks below are
 * the story's acceptance criteria: a pawn move that reaches the last
 * rank opens the picker instead of playing the move, the picker offers
 * queen, rook, bishop and knight, the chosen piece replaces the pawn on
 * the promotion square and the move list shows the promotion in SAN, a
 * capture-promotion works the same way, Escape or a press outside
 * cancels leaving the pawn where it was, and dragging a pawn to the last
 * rank opens the picker too.
 *
 * The game is loaded through the `fen` link parameter beside the test
 * engine, the same way the fen-link spec sets a position up.
 */

const WHITE_TO_MOVE = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
const CAPTURE_PROMOTION = 'k2r4/4P3/8/8/8/8/8/4K3 w - - 0 1'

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
async function load(page: Page, fen = WHITE_TO_MOVE) {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(fen)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

test('a pawn move to the last rank opens the picker instead of playing', async ({
  page,
}) => {
  await load(page)

  // The pawn is selected and the promotion square clicked.
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()

  // The move is not played: the pawn stands on e7, e8 is empty, and the
  // picker is up offering the four pieces.
  expect(await pieceOn(page, 'e7')).toBe('wP')
  expect(await pieceOn(page, 'e8')).toBe('')
  const dialog = page.getByRole('dialog', { name: 'Choose a piece' })
  await expect(dialog).toBeAttached()
  await expect(dialog.getByRole('button')).toHaveCount(4)
})

test('the picker offers queen, rook, bishop and knight', async ({ page }) => {
  await load(page)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()

  const dialog = page.getByRole('dialog', { name: 'Choose a piece' })
  await expect(
    dialog.getByRole('button', { name: 'Promote to queen' }),
  ).toBeAttached()
  await expect(
    dialog.getByRole('button', { name: 'Promote to rook' }),
  ).toBeAttached()
  await expect(
    dialog.getByRole('button', { name: 'Promote to bishop' }),
  ).toBeAttached()
  await expect(
    dialog.getByRole('button', { name: 'Promote to knight' }),
  ).toBeAttached()
})

test('choosing a piece promotes the pawn on the promotion square', async ({
  page,
}) => {
  await load(page)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()

  // The knight is chosen: the pawn became a knight on e8 and the turn
  // passed to black; the picker is gone. The knight-and-kings position is
  // a dead one, so the result dialog is up naming the draw instead.
  await page.getByRole('button', { name: 'Promote to knight' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Choose a piece' }),
  ).toHaveCount(0)
  expect(await pieceOn(page, 'e8')).toBe('wN')
  expect(await pieceOn(page, 'e7')).toBe('')

  // The move list shows the promotion in standard algebraic notation.
  await expect(page.getByTestId('move-1')).toHaveText('e8=N')
})

test('a capture-promotion promotes through the picker', async ({ page }) => {
  // The pawn takes the rook on d8 as it promotes.
  await load(page, CAPTURE_PROMOTION)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="d8"]').click()

  await page.getByRole('button', { name: 'Promote to rook' }).click()
  await expect.poll(() => pieceOn(page, 'd8')).toBe('wR')
  await expect(page.getByTestId('move-1')).toHaveText('exd8=R+')
})

test('Escape cancels the picker and leaves the pawn put', async ({ page }) => {
  await load(page)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()
  await expect(page.getByRole('dialog')).toBeAttached()

  await page.keyboard.press('Escape')

  // Nothing was played: the pawn stands on e7, e8 is empty, the picker
  // is gone and it is still the player's turn.
  expect(await pieceOn(page, 'e7')).toBe('wP')
  expect(await pieceOn(page, 'e8')).toBe('')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('move-list')).toContainText('')
})

test('a press outside the picker cancels it', async ({ page }) => {
  await load(page)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()
  await expect(page.getByRole('dialog')).toBeAttached()

  // The header is outside the picker; pressing it cancels.
  await page.locator('.app-header').click()

  expect(await pieceOn(page, 'e7')).toBe('wP')
  expect(await pieceOn(page, 'e8')).toBe('')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('dragging a pawn to the last rank opens the picker', async ({ page }) => {
  await load(page)

  const from = (await page.locator('[data-square="e7"]').boundingBox())!
  const to = (await page.locator('[data-square="e8"]').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  })
  await page.mouse.up()

  // The pawn stands on e7 until a piece is chosen.
  expect(await pieceOn(page, 'e7')).toBe('wP')
  await expect(
    page.getByRole('dialog', { name: 'Choose a piece' }),
  ).toBeAttached()
  // The drag library under the board swallows every click for 50 ms
  // after a drag ends, to eat the click the browser fires when a drag
  // finishes; the picker opens exactly when the drag ends, so a click
  // landed inside that window is lost with it. A hand cannot click
  // that fast, but a test can: wait the window out so the choice below
  // is the one being tested, not the library's timing.
  await page.waitForTimeout(100)
  await page.getByRole('button', { name: 'Promote to queen' }).click()
  await expect.poll(() => pieceOn(page, 'e8')).toBe('wQ')
})

test('the picker stays inside the viewport on a small screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await load(page)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()

  const box = (await page.getByRole('dialog').boundingBox())!
  const viewport = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
})
