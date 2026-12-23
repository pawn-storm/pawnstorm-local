import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Issue #32: the Resign, New game and Start from position dialogs keep the
 * keyboard inside, and give focus back to the control that opened them.
 * The checks below are the story's acceptance criteria, run with real key
 * presses and mouse clicks at the desktop and phone sizes of the projects.
 */

/** A valid position with the Start from position dialog's FEN. */
const POSITION = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'

/** Loads the page with the test engine, ready to play. */
async function load(page: Page, path = './?engine=test') {
  await page.goto(path)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

/** Whether keyboard focus is inside the dialog with the given name. */
async function focusInside(page: Page, name: string): Promise<boolean> {
  return page
    .getByRole('dialog', { name })
    .evaluate((dialog) => dialog.contains(document.activeElement))
}

test('criterion 1: Resign and New game return focus to their buttons on Escape and Cancel', async ({
  page,
}) => {
  await load(page)

  await page.getByTestId('resign-button').click()
  await expect(page.getByTestId('resign-dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('resign-button')).toBeFocused()

  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-cancel').click()
  await expect(page.getByTestId('resign-button')).toBeFocused()

  await page.getByTestId('new-game-button').click()
  await expect(page.getByTestId('color-dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('new-game-button')).toBeFocused()

  await page.getByTestId('new-game-button').click()
  await page.getByTestId('color-cancel').click()
  await expect(page.getByTestId('new-game-button')).toBeFocused()
})

test('criterion 2: Start from position closes the More panel and returns focus to More', async ({
  page,
}) => {
  await load(page)
  const more = page.getByTestId('more-button')

  await more.click()
  await page.getByTestId('start-position-button').click()
  await expect(page.getByTestId('position-dialog')).toBeVisible()
  await expect(page.getByTestId('more-panel')).toHaveCount(0)

  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await expect(page.getByTestId('more-panel')).toHaveCount(0)

  await more.click()
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('position-cancel').click()
  await expect(more).toBeFocused()
  await expect(page.getByTestId('more-panel')).toHaveCount(0)
})

test('criterion 3: New game and Resign opened from the keyboard close an open More panel', async ({
  page,
}) => {
  await load(page)
  const more = page.getByTestId('more-button')

  await more.click()
  await expect(page.getByTestId('more-panel')).toBeVisible()
  await page.getByTestId('new-game-button').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('color-dialog')).toBeVisible()
  await expect(page.getByTestId('more-panel')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('new-game-button')).toBeFocused()

  await more.click()
  await expect(page.getByTestId('more-panel')).toBeVisible()
  await page.getByTestId('resign-button').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('resign-dialog')).toBeVisible()
  await expect(page.getByTestId('more-panel')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('resign-button')).toBeFocused()
})

test('criterion 4: Tab and Shift+Tab stay inside each dialog', async ({
  page,
}) => {
  await load(page)

  const cases: Array<{ open: () => Promise<void>; name: string }> = [
    {
      name: 'Resign this game?',
      open: () => page.getByTestId('resign-button').click(),
    },
    {
      name: 'Choose your colour',
      open: () => page.getByTestId('new-game-button').click(),
    },
    {
      name: 'Start from position',
      open: async () => {
        await page.getByTestId('more-button').click()
        await page.getByTestId('start-position-button').click()
      },
    },
  ]

  for (const { name, open } of cases) {
    await open()
    await expect(page.getByRole('dialog', { name })).toBeVisible()
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
      expect(await focusInside(page, name)).toBe(true)
    }
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await focusInside(page, name)).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name })).toHaveCount(0)
  }
})

test('criterion 5: resigning hands focus to the game-over dialog, not to nothing', async ({
  page,
}) => {
  await load(page, `./?engine=test&fen=${encodeURIComponent(POSITION)}`)

  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-confirm').click()
  // Resigning ends the game and the game-over dialog takes focus; that
  // dialog is outside this story, so focus must sit on a control in it.
  await expect(page.getByRole('dialog', { name: 'Game result' })).toBeVisible()
  expect(await focusInside(page, 'Game result')).toBe(true)
  await expect(page.getByTestId('resign-button')).toBeDisabled()
})

test('criterion 5: choosing a colour leaves focus on New game', async ({
  page,
}) => {
  await load(page)

  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-black').click()
  await expect(page.getByTestId('color-dialog')).toHaveCount(0)
  await expect(page.getByTestId('new-game-button')).toBeFocused()
  await expect(page.getByTestId('new-game-button')).toBeVisible()
})

test('criterion 5: starting from a position leaves focus on More', async ({
  page,
}) => {
  await load(page)

  await page.getByTestId('more-button').click()
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('position-input').fill(POSITION)
  await page.getByTestId('position-start').click()
  await expect(page.getByTestId('position-dialog')).toHaveCount(0)
  await expect(page.getByTestId('more-button')).toBeFocused()
  await expect(page.getByTestId('more-button')).toBeVisible()
})

test('criterion 5 by keyboard: Enter on Choose your colour returns focus to New game', async ({
  page,
}) => {
  await load(page)
  await page.getByTestId('new-game-button').focus()
  await page.keyboard.press('Enter')
  await page.getByTestId('choose-white').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('color-dialog')).toHaveCount(0)
  await expect(page.getByTestId('new-game-button')).toBeFocused()
})
