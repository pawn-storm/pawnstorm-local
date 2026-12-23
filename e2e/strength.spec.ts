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
 * PSL-17: the player chooses how strongly the engine plays. The checks
 * below are the story's acceptance criteria a player can see: the labelled
 * control offers levels 1 to 8 named from "1, beginner" to "8, strongest"
 * with level 3 selected by default, the footer shows the level next to the
 * engine status, the control is usable at desktop and phone sizes, and
 * with `?engine=test` the engine's moves stay fixed and repeatable at
 * every level.
 */

/** The engine hook the app publishes on `window`, so a test can ask it. */
async function bestMove(page: Page, fen: string): Promise<string | null> {
  return page.evaluate(async (fen) => {
    const engine = (
      window as unknown as {
        pawnstormEngine?: {
          bestMove(fen: string): Promise<string | null>
          setStrengthLevel(level: number): void
        }
      }
    ).pawnstormEngine
    if (engine === undefined) throw new Error('no engine hook')
    return engine.bestMove(fen)
  }, fen)
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

test('offers levels 1 to 8, named from "1, beginner" to "8, strongest"', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await openMore(page)
  const select = page.getByTestId('strength-select')
  await expect(select).toBeVisible()
  // The control is labelled: an accessible name exists on it.
  await expect(page.getByLabel('Engine strength')).toHaveAttribute(
    'data-testid',
    'strength-select',
  )
  await expect(select.locator('option')).toHaveCount(8)
  await expect(select.locator('option').first()).toHaveText('1, beginner')
  await expect(select.locator('option').last()).toHaveText('8, strongest')
})

test('defaults to level 3', async ({ page }) => {
  await page.goto('./?engine=test')
  await openMore(page)
  await expect(page.getByTestId('strength-select')).toHaveValue('3')
})

test('the footer shows the level next to the engine status', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
  )
})

test('a new level applies from the engine next move and shows in the footer', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await openMore(page)
  await page.getByLabel('Engine strength').selectOption('8')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 8',
  )
})

test('in test mode the engine replies stay fixed and repeatable at every level', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
  )

  // Ask at the default level, then change the level and ask again: the
  // answers must be the same move each time.
  const first = await bestMove(page, START_FEN)
  expect(first).toMatch(/^[a-h][1-8][a-h][1-8][qrb]?$/)

  await page.evaluate(async (fen) => {
    const engine = (
      window as unknown as {
        pawnstormEngine?: { setStrengthLevel(level: number): void }
      }
    ).pawnstormEngine
    engine?.setStrengthLevel(1)
    await engine?.bestMove(fen)
  }, START_FEN)
  const atLevel1 = await bestMove(page, START_FEN)
  expect(atLevel1).toBe(first)

  await page.evaluate(async (fen) => {
    const engine = (
      window as unknown as {
        pawnstormEngine?: { setStrengthLevel(level: number): void }
      }
    ).pawnstormEngine
    engine?.setStrengthLevel(8)
    await engine?.bestMove(fen)
  }, START_FEN)
  const atLevel8 = await bestMove(page, START_FEN)
  expect(atLevel8).toBe(first)
})
