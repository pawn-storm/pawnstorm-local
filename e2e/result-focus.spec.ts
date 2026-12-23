import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Issue #34: the game-over dialog keeps the keyboard inside, and gives
 * focus back to the page's New game button when it closes, however the
 * game ended. The checks below are the story's acceptance criteria, run
 * with real key presses and clicks at the desktop and phone sizes of the
 * projects.
 */

/**
 * The rook on a1 mates on a8, and the game is open until then: the same
 * position the result spec uses, so either ending can be reached from it.
 */
const POSITION = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'

/** Loads the page with the test engine at the given position, ready. */
async function load(page: Page, fen: string) {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(fen)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

/** Whether keyboard focus is inside the game-over dialog. */
async function focusInsideResult(page: Page): Promise<boolean> {
  return page
    .getByRole('dialog', { name: 'Game result' })
    .evaluate((dialog) => dialog.contains(document.activeElement))
}

/** Ends the game by checkmate: the player mates with Ra8. */
async function mate(page: Page) {
  await page.locator('[data-square="a1"]').click()
  await page.locator('[data-square="a8"]').click()
  await expect(page.getByRole('dialog', { name: 'Game result' })).toBeVisible()
}

/** Ends the game by resigning from the position. */
async function resign(page: Page) {
  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-confirm').click()
  await expect(page.getByRole('dialog', { name: 'Game result' })).toBeVisible()
}

/** The ways the game-over dialog can be ended, each from a fresh game. */
const ENDINGS: Array<{ name: string; end: (page: Page) => Promise<void> }> = [
  { name: 'checkmate', end: mate },
  { name: 'resigning', end: resign },
]

for (const { name, end } of ENDINGS) {
  test(`criterion 1 (${name}): Tab and Shift+Tab stay inside the game-over dialog`, async ({
    page,
  }) => {
    await load(page, POSITION)
    await end(page)

    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      expect(await focusInsideResult(page)).toBe(true)
    }
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await focusInsideResult(page)).toBe(true)
    }
  })

  test(`criterion 2 (${name}): Escape and Close return focus to New game`, async ({
    page,
  }) => {
    await load(page, POSITION)
    await end(page)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Game result' })).toHaveCount(
      0,
    )
    await expect(page.getByTestId('new-game-button')).toBeFocused()

    await load(page, POSITION)
    await end(page)
    await page.getByTestId('result-close').click()
    await expect(page.getByRole('dialog', { name: 'Game result' })).toHaveCount(
      0,
    )
    await expect(page.getByTestId('new-game-button')).toBeFocused()
  })

  test(`criterion 3 (${name}): New game in the dialog starts a game and focuses New game`, async ({
    page,
  }) => {
    await load(page, POSITION)
    await end(page)
    await page.getByTestId('result-new-game').click()

    await expect(page.getByRole('dialog', { name: 'Game result' })).toHaveCount(
      0,
    )
    await expect(page.getByTestId('game-result')).toHaveCount(0)
    await expect(page.getByTestId('new-game-button')).toBeFocused()
  })

  test(`criterion 4 (${name}): the dialog takes focus when it opens`, async ({
    page,
  }) => {
    await load(page, POSITION)
    await end(page)
    await expect(
      page.getByRole('dialog', { name: 'Game result' }),
    ).toBeFocused()
  })
}
