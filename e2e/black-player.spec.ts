import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Opens the More panel (PSL-28) unless it is already open: the Flip
 * board, engine strength, PGN and Start from position controls live in it.
 */
async function openMore(page: Page): Promise<void> {
  if ((await page.getByTestId('more-panel').count()) === 0) {
    await page.getByTestId('more-button').click()
  }
}

/**
 * PSL-16: play as Black and flip the board. The checks below are the
 * story's acceptance criteria the player can see in a browser: the New
 * game control asks for a colour, choosing Black starts a new game with
 * the board facing the player's side and the engine opening as White,
 * the board can be flipped at any time — mid-game or while reviewing —
 * without changing who plays which side, and a Black promotion, reached
 * through the link rather than by playing to it, opens the same picker
 * as White's.
 */

/** The piece code on a square, read from the board. */
function pieceOn(page: Page, square: string) {
  return page.evaluate(
    (sq) =>
      document
        .querySelector(`[data-square="${sq}"] [data-piece]`)
        ?.getAttribute('data-piece') ?? '',
    square,
  )
}

/**
 * The square shown at the board's bottom-left corner, read from where the
 * squares are drawn on screen rather than from their order in the page.
 */
function bottomLeftSquare(page: Page) {
  return page.evaluate(() => {
    let best: { square: string; x: number; y: number } | null = null
    for (const el of document.querySelectorAll('[data-square]')) {
      const box = el.getBoundingClientRect()
      const square = el.getAttribute('data-square') ?? ''
      if (
        best === null ||
        box.bottom > best.y + 1 ||
        (Math.abs(box.bottom - best.y) <= 1 && box.left < best.x)
      ) {
        best = { square, x: box.left, y: box.bottom }
      }
    }
    return best?.square ?? ''
  })
}

/** The coordinate labels drawn in a square, as one string. */
function labelsIn(page: Page, square: string) {
  return page.evaluate(
    (sq) =>
      document.querySelector(`[data-square="${sq}"]`)?.textContent?.trim() ??
      '',
    square,
  )
}

async function load(page: Page, query = '') {
  await page.goto(`./?engine=test${query}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

async function move(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

test('New game asks for a colour and choosing Black starts the game on it', async ({
  page,
}) => {
  await load(page)

  // The New game control opens the colour picker, White preselected.
  await page.getByTestId('new-game-button').click()
  const picker = page.getByRole('dialog', { name: 'Choose your colour' })
  await expect(picker).toBeVisible()
  await expect(page.getByTestId('choose-white')).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // Choosing Black starts a new game facing the player's side: rank 8
  // and the h-file meet at the bottom-left corner.
  await page.getByTestId('choose-black').click()
  await expect(picker).toBeHidden()
  await expect.poll(() => bottomLeftSquare(page)).toBe('h8')
  await expect.poll(() => labelsIn(page, 'h8')).toContain('h')
  await expect.poll(() => labelsIn(page, 'h8')).toContain('8')

  // The engine holds White and opens the game without the player moving.
  await expect(page.getByTestId('move-1')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('move-2')).toHaveCount(0)

  // The engine's opening carries the last-move marks, and selecting a
  // Black pawn marks its two legal squares.
  await expect(
    page.locator('[data-highlight="highlight-last-move"]'),
  ).toHaveCount(2)
  await page.locator('[data-square="e7"]').click()
  await expect(
    page.locator('[data-square="e6"] [data-highlight="highlight-legal-move"]'),
  ).toBeVisible()
  await expect(
    page.locator('[data-square="e5"] [data-highlight="highlight-legal-move"]'),
  ).toBeVisible()

  // The player moves a Black piece, and the engine answers as White.
  await page.locator('[data-square="e5"]').click()
  await expect.poll(() => pieceOn(page, 'e5')).toBe('bP')
  await expect(page.getByTestId('move-3')).toBeVisible({ timeout: 15_000 })
})

test('Flip board turns the board, labels included, without moving a piece', async ({
  page,
}) => {
  await load(page)
  await openMore(page)
  const flip = page.getByTestId('flip-board-button')

  await flip.click()
  await expect.poll(() => bottomLeftSquare(page)).toBe('h8')
  await expect.poll(() => labelsIn(page, 'h8')).toContain('h')
  await expect.poll(() => labelsIn(page, 'h8')).toContain('8')
  await expect.poll(() => pieceOn(page, 'e2')).toBe('wP')
  await expect.poll(() => pieceOn(page, 'e7')).toBe('bP')

  // The player still holds White on the flipped board. The move is a
  // press on the board, outside the More panel, so the panel closes.
  await move(page, 'e2', 'e4')
  await expect.poll(() => pieceOn(page, 'e4')).toBe('wP')

  await openMore(page)
  await flip.click()
  await expect.poll(() => bottomLeftSquare(page)).toBe('a1')
})

test('Flip board works while reviewing an earlier move', async ({ page }) => {
  await load(page)
  await move(page, 'e2', 'e4')
  await expect(page.getByTestId('move-2')).toBeVisible({ timeout: 15_000 })

  // Reviewing the position after White's first move, the board turns
  // and the review stays where it was.
  await page.getByTestId('move-1').click()
  await openMore(page)
  await page.getByTestId('flip-board-button').click()
  await expect.poll(() => bottomLeftSquare(page)).toBe('h8')
  await expect(page.getByTestId('move-1')).toHaveAttribute(
    'aria-current',
    'step',
  )
  await expect.poll(() => pieceOn(page, 'e4')).toBe('wP')

  // Back at the live position the player still moves White's pieces.
  // The open More panel covers the move controls on a phone, so Escape
  // closes it first.
  await page.keyboard.press('Escape')
  await page.getByTestId('latest-move').click()
  await move(page, 'd2', 'd4')
  await expect.poll(() => pieceOn(page, 'd4')).toBe('wP')
})

test('a Black promotion from the link opens the picker over the square', async ({
  page,
}) => {
  // The Black pawn on e2 is one step from promoting, Black to move, and
  // the link asks for the player to hold Black.
  const fen = '7k/8/8/8/8/8/4p3/7K b - - 0 1'
  await load(page, `&color=black&fen=${encodeURIComponent(fen)}`)
  await expect.poll(() => bottomLeftSquare(page)).toBe('h8')

  await move(page, 'e2', 'e1')
  const dialog = page.getByRole('dialog', { name: 'Choose a piece' })
  await expect(dialog).toBeVisible()
  await expect.poll(() => pieceOn(page, 'e2')).toBe('bP')

  // The picker opens over the promotion square.
  const square = (await page.locator('[data-square="e1"]').boundingBox())!
  const box = (await dialog.boundingBox())!
  expect(box.x).toBeLessThan(square.x + square.width)
  expect(box.x + box.width).toBeGreaterThan(square.x)
  expect(Math.abs(box.y - square.y)).toBeLessThanOrEqual(2)

  await page.getByRole('button', { name: 'Promote to queen' }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => pieceOn(page, 'e1')).toBe('bQ')
  await expect(page.getByTestId('move-1')).toHaveText('e1=Q+')
  // The new queen checks the White king. The engine answers the check at
  // once, so the checked position is looked at by reviewing move 1.
  await expect(page.getByTestId('move-2')).toBeVisible({ timeout: 15_000 })
  await page.getByTestId('move-1').click()
  await expect(
    page.locator('[data-square="h1"] [data-highlight="highlight-check"]'),
  ).toBeVisible()
})

test('Take back as Black undoes the reply and the move, Black to move', async ({
  page,
}) => {
  await load(page)
  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-black').click()
  await expect(page.getByTestId('move-1')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('take-back-button')).toBeDisabled()

  await move(page, 'e7', 'e5')
  await expect(page.getByTestId('move-3')).toBeVisible({ timeout: 15_000 })
  await page.getByTestId('take-back-button').click()

  // The engine's opening stays; Black is to move again.
  await expect(page.getByTestId('move-2')).toHaveCount(0)
  await expect(page.getByTestId('move-1')).toBeVisible()
  await expect.poll(() => pieceOn(page, 'e7')).toBe('bP')
  await move(page, 'd7', 'd5')
  await expect.poll(() => pieceOn(page, 'd5')).toBe('bP')
})
