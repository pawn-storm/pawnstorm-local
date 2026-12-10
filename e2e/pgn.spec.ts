import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-21: download the game as PGN and start from a pasted position.
 * The checks below are the story's acceptance criteria: the Download
 * PGN button saves the game so far as a .pgn file and Copy PGN copies
 * the same text and says so; a game started from a position carries the
 * SetUp and FEN tags; "Start from position" opens a field to paste a
 * FEN, a valid one starts a new game from it (the engine moving first
 * when it is Black to move) and an invalid one shows an error next to
 * the field and changes nothing; and the controls work at 1280x800 and
 * at 390x844.
 *
 * The engine is the real one in test mode (`?engine=test`), which
 * replies repeatably; the download and the clipboard are read from the
 * browser's own surfaces.
 */

/** Plays one move: two clicks, from square then target square. */
async function playMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/** Loads the page with the repeatable test engine. */
async function load(page: Page) {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toContainText(
    'Engine ready',
    { timeout: 20_000 },
  )
}

/**
 * Plays the player's e4 and waits for the engine's reply, so the game
 * holds two moves to export.
 */
async function playTwoMoves(page: Page) {
  await playMove(page, 'e2', 'e4')
  await expect(page.locator('[data-square="e6"] [data-piece]')).toBeVisible({
    timeout: 20_000,
  })
}

test('Download PGN saves the game so far as a .pgn file', async ({ page }) => {
  await load(page)
  await playTwoMoves(page)

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download-pgn-button').click(),
  ])
  expect(download.suggestedFilename()).toBe('pawnstorm.pgn')

  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(chunk as Buffer)
  const pgn = Buffer.concat(chunks).toString('utf8')

  // The seven standard tags, with * while the game is in progress.
  expect(pgn).toContain('[Event "Pawnstorm game"]')
  expect(pgn).toContain('[Site "?"]')
  expect(pgn).toMatch(/\[Date "\d{4}\.\d{2}\.\d{2}"\]/)
  expect(pgn).toContain('[Round "?"]')
  expect(pgn).toContain('[White "?"]')
  expect(pgn).toContain('[Black "?"]')
  expect(pgn).toContain('[Result "*"]')
  expect(pgn).toContain('e4')
})

test('Copy PGN copies the game and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await load(page)
  await playTwoMoves(page)

  await page.getByTestId('copy-pgn-button').click()
  await expect(page.getByTestId('copy-message')).toContainText('copied')

  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('[Event "Pawnstorm game"]')
  expect(text).toContain('[Result "*"]')
  expect(text).toContain('e4')
})

test('a game from a pasted position exports with SetUp and FEN', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await load(page)

  // The pasted position is Black to move, so the engine moves first.
  const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('start-position-input').fill(fen)
  await page.getByTestId('start-position-confirm').click()

  await page.getByTestId('copy-pgn-button').click()
  await expect(page.getByTestId('copy-message')).toContainText('copied')

  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('[SetUp "1"]')
  expect(text).toContain(`[FEN "${fen}"]`)
})

test('Start from position opens a field to paste a FEN', async ({ page }) => {
  await load(page)
  await page.getByTestId('start-position-button').click()
  const dialog = page.getByTestId('start-position-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('role', 'dialog')
  await expect(page.getByTestId('start-position-input')).toBeVisible()
})

test('a valid FEN starts a new game from it', async ({ page }) => {
  await load(page)
  // Play a move first: the pasted position must discard it.
  await playTwoMoves(page)

  const fen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('start-position-input').fill(fen)
  await page.getByTestId('start-position-confirm').click()

  // The dialog is gone and the board holds the pasted position.
  await expect(page.getByTestId('start-position-dialog')).toHaveCount(0)
  await expect(page.locator('[data-square="a8"] [data-piece]')).toHaveAttribute(
    'data-piece',
    'bK',
  )
  await expect(page.locator('[data-square="e7"] [data-piece]')).toHaveAttribute(
    'data-piece',
    'wP',
  )
  await expect(page.locator('.move-button')).toHaveCount(0)
})

test('the engine moves first when the pasted position is Black to move', async ({
  page,
}) => {
  await load(page)

  // Black to move: after the position is started from, the engine
  // replies with a move of its own.
  const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('start-position-input').fill(fen)
  await page.getByTestId('start-position-confirm').click()

  // The engine's move lands on the board without the player moving.
  await expect
    .poll(() => page.locator('[data-square="e7"] [data-piece]').count(), {
      timeout: 20_000,
    })
    .toBe(0)
})

test('an invalid FEN shows an error next to the field and changes nothing', async ({
  page,
}) => {
  await load(page)
  await playTwoMoves(page)

  await page.getByTestId('start-position-button').click()
  await page.getByTestId('start-position-input').fill('nonsense')
  await page.getByTestId('start-position-confirm').click()

  // The error stands next to the field and nothing has changed.
  await expect(page.getByTestId('start-position-error')).toBeVisible()
  await expect(page.getByTestId('start-position-dialog')).toBeVisible()
  await expect(page.locator('[data-square="e2"] [data-piece]')).toHaveCount(0)
  await expect(page.locator('[data-square="e4"] [data-piece]')).toBeVisible()
})

test('the PGN controls and the paste dialog work on a phone-sized screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await load(page)

  await expect(page.getByTestId('download-pgn-button')).toBeVisible()
  await expect(page.getByTestId('copy-pgn-button')).toBeVisible()
  await expect(page.getByTestId('start-position-button')).toBeVisible()

  await page.getByTestId('start-position-button').click()
  await expect(page.getByTestId('start-position-dialog')).toBeVisible()
  const dialog = page.getByTestId('start-position-dialog')
  const box = await dialog.boundingBox()
  expect(box).not.toBeNull()
  // The dialog fits the phone's width.
  expect(box!.width).toBeLessThanOrEqual(390)
  await page.getByTestId('start-position-input').fill('nonsense')
  await page.getByTestId('start-position-confirm').click()
  await expect(page.getByTestId('start-position-error')).toBeVisible()
})

test('the controls work on a small desktop window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await load(page)

  await expect(page.getByTestId('download-pgn-button')).toBeVisible()
  await expect(page.getByTestId('copy-pgn-button')).toBeVisible()
  await expect(page.getByTestId('start-position-button')).toBeVisible()

  await page.getByTestId('start-position-button').click()
  await expect(page.getByTestId('start-position-dialog')).toBeVisible()
  await page.getByTestId('start-position-input').fill('nonsense')
  await page.getByTestId('start-position-confirm').click()
  await expect(page.getByTestId('start-position-error')).toBeVisible()
})
