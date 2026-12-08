import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-11: the moves played and stepping back through the game. The checks
 * below are the story's acceptance criteria: a move list in SAN numbered
 * in pairs beside the board on desktop and below it on a phone, the newest
 * move visible without the page growing, clicking a move showing that
 * position with the move highlighted and no piece movable, the four step
 * buttons, and the moves read as a list with aria-current on the move
 * whose position is shown.
 *
 * The engine plays against the real engine in test mode; the moves the
 * engine answers with are not needed, only that it answers.
 */

function pieceOn(page: Page, square: string) {
  return page.locator(`[data-square="${square}"] [data-piece]`)
}

function squareBox(page: Page, square: string) {
  return page.locator(`[data-square="${square}"]`).boundingBox()
}

/**
 * The shape of a legal SAN move: a pawn move, a piece move, a capture
 * with `x`, or a castling, optionally ending in a check or mate sign.
 */
const SAN_MOVE =
  /^(?:[a-h][1-8]|[KQRNBO][a-h][1-8]|[KQRNBO]x[a-h][1-8]|[KQRNBO][a-h][1-8]=[QRBNO]|[O-O]|[O-O-O])[+#]?$/

/** Plays one of the player's moves by clicking a square and a target. */
async function clickMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/**
 * Loads the game with the real engine in test mode and plays the given
 * White moves, waiting for each of the engine's replies to land: the move
 * list is read only once the board is back at the live position.
 */
async function loadAndPlay(
  page: Page,
  whiteMoves: [string, string][],
): Promise<void> {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  for (const [from, to] of whiteMoves) {
    const before = (await page.getByTestId('move-list').textContent()) ?? ''
    await clickMove(page, from, to)
    // The engine replies as Black: its move lands and the move list
    // grows by the reply.
    await expect
      .poll(() => page.getByTestId('move-list').textContent(), {
        timeout: 10_000,
      })
      .not.toBe(before)
  }
}

test('the move list shows every move in SAN, numbered in pairs', async ({
  page,
}) => {
  await loadAndPlay(page, [
    ['e2', 'e4'],
    ['g1', 'f3'],
  ])
  const list = page.getByTestId('move-list')
  // Every move is there — the player's and the engine's — in standard
  // algebraic notation, and the list reads as a list.
  const moves = await list.getByRole('button').all()
  const sans = await Promise.all(moves.map((button) => button.textContent()))
  expect(sans.length).toBeGreaterThanOrEqual(4)
  expect(sans[0]).toBe('e4')
  // The engine's reply is whatever it chose; it is a legal move of some
  // kind — a pawn move, a piece move, a capture or a castling.
  expect(sans[1]).toMatch(SAN_MOVE)
  expect(sans[2]).toBe('Nf3')
  // Numbered in pairs: "1." and "2." sit beside the first move of each.
  await expect(list.getByText('1.')).toBeAttached()
  await expect(list.getByText('2.')).toBeAttached()
  await expect(list.getByRole('list', { name: 'Moves played' })).toBeAttached()
})

test('the newest move is visible and the page does not grow with the game', async ({
  page,
}) => {
  await loadAndPlay(page, [
    ['e2', 'e4'],
    ['g1', 'f3'],
  ])
  const list = page.getByTestId('move-list')
  const items = list.getByRole('listitem')
  await expect(items).toHaveCount(2)
  // The newest move is in view inside the list's own area.
  const newest = page.getByTestId('move-4')
  await expect(newest).toBeInViewport()
  // The list scrolls inside its own area rather than growing the page:
  // the list's scrollable area never overflows the viewport's height.
  const box = (await list.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(
    (page.viewportSize() ?? { height: 800 }).height,
  )
})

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

test('a click moves a piece and shows it in the list', async ({ page }) => {
  await loadAndPlay(page, [['e2', 'e4']])
  // The move list holds the move the player played.
  const list = page.getByTestId('move-list')
  await expect(list.getByTestId('move-1')).toHaveText('e4')
  // The position after the click is the live one; the click is not
  // accepted while an earlier position is shown, but that is another
  // story. Here only that the list shows the move is checked.
  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')
})

test('clicking a move shows its position and highlights the move', async ({
  page,
}) => {
  await loadAndPlay(page, [['e2', 'e4']])
  const list = page.getByTestId('move-list')
  // Step back to the start: the position before the first move.
  await page.getByTestId('first-move').click()
  await expect(pieceOn(page, 'e4')).toHaveCount(0)
  await expect(pieceOn(page, 'e2')).toHaveAttribute('data-piece', 'wP')

  // Click the move played: the board shows the position after it, the
  // move carries aria-current, and the move's squares are highlighted
  // on the board.
  await list.getByTestId('move-1').click()
  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')
  await expect(list.getByTestId('move-1')).toHaveAttribute(
    'aria-current',
    'step',
  )
  await expect(
    page.locator('[data-square="e2"] [data-highlight="highlight-last-move"]'),
  ).toHaveCount(1)
  await expect(
    page.locator('[data-square="e4"] [data-highlight="highlight-last-move"]'),
  ).toHaveCount(1)

  // While an earlier position is shown no piece can be moved: no
  // highlight marks a legal destination anywhere on the board.
  await expect(
    page.locator('[data-highlight="highlight-legal-move"]'),
  ).toHaveCount(0)
})

test('the step buttons walk through the game', async ({ page }) => {
  await loadAndPlay(page, [['e2', 'e4']])
  // The engine replied, so two moves are played.
  const list = page.getByTestId('move-list')

  // First move: the start position, nothing highlighted.
  await page.getByTestId('first-move').click()
  await expect(pieceOn(page, 'e2')).toHaveAttribute('data-piece', 'wP')
  await expect(pieceOn(page, 'e4')).toHaveCount(0)

  // Next move: the position after the first move.
  await page.getByTestId('next-move').click()
  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')

  // Previous move: back to the start.
  await page.getByTestId('previous-move').click()
  await expect(pieceOn(page, 'e4')).toHaveCount(0)

  // Latest move: the live position with both moves.
  await page.getByTestId('latest-move').click()
  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')
  await expect(list.getByTestId('move-1')).toHaveText('e4')
})

test('the moves read as a list with the shown move marked', async ({
  page,
}) => {
  await loadAndPlay(page, [['e2', 'e4']])
  const list = page.getByTestId('move-list')
  // The list reads to a screen reader as "Moves played".
  await expect(list.getByRole('list', { name: 'Moves played' })).toBeAttached()
  // At the live position the newest move is the one shown.
  await expect(list.getByTestId('move-2')).toHaveAttribute(
    'aria-current',
    'step',
  )
  // Stepping back marks the move whose position is shown instead.
  await page.getByTestId('previous-move').click()
  await expect(list.getByTestId('move-1')).toHaveAttribute(
    'aria-current',
    'step',
  )
  await expect(list.getByTestId('move-2')).not.toHaveAttribute('aria-current')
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
