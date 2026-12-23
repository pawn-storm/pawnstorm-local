import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Issue #36: the browser tab's title says whose move it is. The checks
 * below are the story's acceptance criteria, read with the browser's own
 * title: "Your move · Pawnstorm" on the player's turn, "Thinking… ·
 * Pawnstorm" while the engine searches, "Game over · Pawnstorm" once the
 * game has ended (and after its dialog closes), the title follows New
 * game, Start from position and a reload as White or as Black, and the
 * plain "Pawnstorm" shows on the engine's turn when the engine cannot
 * reply.
 *
 * The engine is scripted before the app starts (the pattern of
 * e2e/engine-thinking.spec.ts): each answer is held until the test
 * releases it with `window.pawnstormRelease(move)`, so the title can be
 * read while the engine thinks.
 */

const HOLDING_ENGINE = `
  let release = () => {}
  window.pawnstormRelease = (move) => release(move)
  window.pawnstormEngine = {
    ready: Promise.resolve(),
    bestMove: () =>
      new Promise((resolve) => {
        release = resolve
      }),
    onStatusChange: (listener) => {
      listener('ready')
      return () => {}
    },
    setStrengthLevel: () => {},
    dispose: () => {},
  }
`

const UNAVAILABLE_ENGINE = `
  window.pawnstormEngine = {
    ready: new Promise(() => {}),
    bestMove: () => Promise.reject(new Error('no engine')),
    onStatusChange: (listener) => {
      listener('unavailable')
      return () => {}
    },
    setStrengthLevel: () => {},
    dispose: () => {},
  }
`

const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
const BLACK_TO_MOVE = '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1'

/** Loads the page with the holding engine ready at the default level. */
async function load(page: Page, query = '') {
  await page.addInitScript(HOLDING_ENGINE)
  await page.goto(`./?engine=test${query}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

/** Plays one of the player's moves by clicking a square and a target. */
async function clickMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/** Releases the engine's held answer with the move it plays. */
async function releaseEngine(page: Page, move: string) {
  await page.evaluate((played) => window.pawnstormRelease(played), move)
}

/** Opens the More panel unless it is already open. */
async function openMore(page: Page) {
  if ((await page.getByTestId('more-panel').count()) === 0) {
    await page.getByTestId('more-button').click()
  }
}

test('the tab says it is the player’s move, then that the engine is thinking', async ({
  page,
}) => {
  await load(page)
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await clickMove(page, 'e2', 'e4')
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'e7e5')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('a new game as Black starts with the engine thinking', async ({
  page,
}) => {
  await load(page)
  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-black').click()
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'e2e4')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('a finished game says so, and keeps saying so after its dialog closes', async ({
  page,
}) => {
  await load(page, `&fen=${encodeURIComponent(MATE)}`)
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await clickMove(page, 'a1', 'a8')
  await expect(page).toHaveTitle('Game over · Pawnstorm')
  await expect(page.getByTestId('result-dialog')).toBeVisible()
  await page.getByTestId('result-close').click()
  await expect(page.getByTestId('result-dialog')).toHaveCount(0)
  await expect(page).toHaveTitle('Game over · Pawnstorm')
})

test('a resignation says the game is over, and a new game is the move again', async ({
  page,
}) => {
  await load(page)
  await page.getByTestId('resign-button').click()
  await page.getByTestId('resign-confirm').click()
  await expect(page).toHaveTitle('Game over · Pawnstorm')
  await page.getByTestId('result-close').click()
  await expect(page).toHaveTitle('Game over · Pawnstorm')
  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-white').click()
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('a reload in the middle of a game keeps the title for the move', async ({
  page,
}) => {
  await load(page)
  await clickMove(page, 'e2', 'e4')
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'e7e5')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await page.reload()
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('Start from position sets the title for whose move it is, as Black', async ({
  page,
}) => {
  await load(page)
  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-black').click()
  await releaseEngine(page, 'e2e4')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await openMore(page)
  await page.getByTestId('start-position-button').click()
  // White is to move in this position, so the engine plays it while the
  // player is Black: the title shows the engine thinking.
  await page.getByTestId('position-input').fill(MATE)
  await page.getByTestId('position-start').click()
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'a1a7')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('the plain app name shows on the engine’s turn when the engine cannot reply', async ({
  page,
}) => {
  await page.addInitScript(UNAVAILABLE_ENGINE)
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine unavailable',
    { timeout: 20_000 },
  )
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await clickMove(page, 'e2', 'e4')
  await expect(page.getByTestId('engine-message')).toBeVisible()
  await expect(page).toHaveTitle('Pawnstorm')
})

test('reviewing the first move during a search keeps the title on thinking', async ({
  page,
}) => {
  await load(page)
  await clickMove(page, 'e2', 'e4')
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  // Reviewing drops the search the page was running, so the engine's
  // move is still owed: the title stays on thinking until the player
  // returns to the latest move, where the engine searches again.
  await page.getByTestId('first-move').click()
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await page.getByTestId('latest-move').click()
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'e7e5')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('Take back sets the title back to the player’s move', async ({ page }) => {
  await load(page)
  await clickMove(page, 'e2', 'e4')
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'e7e5')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await page.getByTestId('take-back-button').click()
  await expect(page.getByTestId('move-1')).toHaveCount(0)
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('Start from position as White shows the engine thinking when Black is to move', async ({
  page,
}) => {
  await load(page)
  await openMore(page)
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('position-input').fill(BLACK_TO_MOVE)
  await page.getByTestId('position-start').click()
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'g8h8')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})

test('a reload as Black after Start from position as White keeps the title for the engine’s turn', async ({
  page,
}) => {
  await load(page)
  await openMore(page)
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('position-input').fill(MATE)
  await page.getByTestId('position-start').click()
  await expect(page).toHaveTitle('Your move · Pawnstorm')
  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-black').click()
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await page.reload()
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  await expect(page).toHaveTitle('Thinking… · Pawnstorm')
  await releaseEngine(page, 'e2e4')
  await expect(page).toHaveTitle('Your move · Pawnstorm')
})
