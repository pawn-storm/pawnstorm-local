import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-15: resign the game. The checks below are the story's acceptance
 * criteria: the Resign button is available while the game is in progress,
 * hidden or disabled when the game is over; pressing it opens a
 * confirmation that asks whether the player really means to resign;
 * confirming ends the game with a resignation result and the result
 * dialog; cancelling leaves the game unchanged; and the resignation is
 * visible to assistive technology through the accessible result text.
 *
 * The game is loaded through the `fen` link parameter beside the test
 * engine, the same way the result spec sets a position up.
 */

const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'

/** Plays one of the player's moves by clicking a square and a target. */
async function clickMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/** Loads the page at the given position with the test engine. */
async function load(page: Page, fen: string) {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(fen)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

test('the Resign button is available while the game is in progress', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // The button is visible and enabled from the opening position.
  await expect(page.getByTestId('resign-button')).toBeVisible()
  await expect(page.getByTestId('resign-button')).toBeEnabled()
})

test('the Resign button is disabled when the game is over', async ({
  page,
}) => {
  // A mate position: the game ends on the board, and the Resign button
  // must be disabled so it cannot be pressed to resign a finished game.
  await load(page, MATE)

  // The player mates with Ra8 from the position the link gave.
  await page.locator('[data-square="a1"]').click()
  await page.locator('[data-square="a8"]').click()

  // The result dialog is up, naming the mate and the winner.
  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()

  // The Resign button is disabled: the game is over.
  await expect(page.getByTestId('resign-button')).toBeDisabled()
})

test('pressing Resign opens a confirmation dialog', async ({ page }) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // Pressing Resign opens the confirmation dialog asking whether the
  // player really means to resign.
  await page.getByTestId('resign-button').click()

  const confirm = page.getByTestId('resign-confirm')
  await expect(confirm).toBeVisible()

  // The game has not ended yet: the confirmation is still up.
  await expect(
    page.getByRole('dialog', { name: 'Resign this game?' }),
  ).toBeVisible()
})

test('confirming the resignation ends the game with a resignation result', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // Press Resign, then confirm.
  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-confirm').click()

  // The result dialog is up, naming the resignation and the engine as
  // the winner.
  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()
  await expect(dialog).toContainText('You resigned. The engine wins.')

  // The one-line result is under the board too.
  await expect(page.getByTestId('game-result')).toContainText(
    'You resigned. The engine wins.',
  )
})

test('cancelling the resignation leaves the game unchanged', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // Press Resign, then cancel.
  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-cancel').click()

  // The confirmation dialog is gone; the game still goes on.
  await expect(
    page.getByRole('dialog', { name: 'Resign this game?' }),
  ).toHaveCount(0)
  await expect(page.getByTestId('game-result')).toHaveCount(0)

  // The player can still move: e2-e4 is played.
  await clickMove(page, 'e2', 'e4')
  await expect(page.locator('[data-square="e4"] [data-piece]')).toBeVisible()
})

test('the resignation is visible to assistive technology through the accessible result text', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // Press Resign, then confirm.
  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-confirm').click()

  // The one-line result is a live region announcing the end of the game
  // to assistive technology.
  const result = page.getByTestId('game-result')
  await expect(result).toHaveAttribute('role', 'status')
  await expect(result).toContainText('You resigned. The engine wins.')
})
