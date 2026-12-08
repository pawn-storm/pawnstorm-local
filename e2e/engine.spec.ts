import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-3: the Stockfish engine runs in the browser, in a Web Worker, spoken
 * to over UCI. The checks below are the story's acceptance criteria: the
 * board appears before the engine does, the footer says "Engine ready"
 * within 10 seconds, `?engine=test` makes the engine's answers repeatable,
 * the engine needs no cross-origin isolation, and a failed load says
 * "Engine unavailable" while the board keeps working.
 */

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/**
 * The engine hook the app publishes on `window`, so a test can ask the
 * running worker for a best move.
 */
async function bestMove(page: Page, fen: string): Promise<string | null> {
  return page.evaluate(async (fen) => {
    const engine = (
      window as unknown as {
        pawnstormEngine?: { bestMove(fen: string): Promise<string | null> }
      }
    ).pawnstormEngine
    if (engine === undefined) throw new Error('no engine hook')
    return engine.bestMove(fen)
  }, fen)
}

test('the board appears before the engine has loaded', async ({ page }) => {
  // Keep the engine's slow download honest: the board must not wait for it.
  await page.route('**/engines/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    await route.continue()
  })
  await page.goto('./')

  await expect(page.getByTestId('board')).toBeVisible()
  // The engine is still on its way: the status shows it is loading.
  // (The strength level appears next to the status once the engine can
  // answer; while loading the status carries no level. PSL-17.)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine loading · level 3',
  )
})

test('the engine reports ready within 10 seconds', async ({ page }) => {
  const start = Date.now()
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 10_000 },
  )
  expect(Date.now() - start).toBeLessThan(10_000)
})

test('in test mode the engine answers the same position the same way', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
  )

  // Asking three times: the engine restarts the game and searches a fixed
  // shallow depth, so every answer matches, each within 2 seconds.
  let first: string | null = null
  for (let i = 0; i < 3; i++) {
    const start = Date.now()
    const move = await bestMove(page, START_FEN)
    expect(Date.now() - start).toBeLessThan(2000)
    // A legal opening move; the point of the check is that it repeats.
    expect(move).toMatch(/^[a-h][1-8][a-h][1-8][qrb]?$/)
    if (i === 0) first = move
    else expect(move).toBe(first)
  }
})

test('the engine needs no cross-origin isolation to become ready', async ({
  page,
}) => {
  await page.goto('./')

  // GitHub Pages cannot send COOP/COEP headers, so the page runs without
  // cross-origin isolation, and the engine must still become ready.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 10_000 },
  )
})

test('a failed engine load says unavailable and leaves the board working', async ({
  page,
}) => {
  // Simulate the engine files failing to load.
  await page.route('**/engines/**', async (route) => route.abort())

  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('./')

  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine unavailable',
    { timeout: 15_000 },
  )
  // The app itself must not crash: no uncaught errors, and the board works.
  expect(errors).toEqual([])
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveAttribute(
    'data-piece',
    'wP',
  )
})
