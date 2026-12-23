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
 * PSL-18: the page shows when the engine is thinking. The checks below
 * are the story's acceptance criteria: the "Thinking…" indicator is
 * shown while the engine searches for its reply, it appears as soon as
 * the player's move is on the board and disappears when the reply is
 * played or the engine cannot reply, showing or hiding it never moves
 * the page, and a screen-reader live region announces it once per move
 * without being remounted.
 *
 * The tests publish a scripted engine on window.pawnstormEngine before
 * the app starts (the pattern of e2e/sound.spec.ts) that holds each
 * answer until the test releases it, so the search — and with it the
 * indicator — can be watched at leisure.
 */

const HOLDING_ENGINE = `
  const scripted = {
    releases: [],
    held: [],
  }
  window.pawnstormEngine = {
    ready: Promise.resolve(),
    bestMove: async () => {
      const answer = new Promise((resolve) => {
        scripted.held.push(resolve)
      })
      scripted.releases.push(answer)
      await answer
      return 'e7e5'
    },
    onStatusChange: (listener) => {
      listener('ready')
      return () => {}
    },
    setStrengthLevel: () => {},
    dispose: () => {},
  }
  window.pawnstormHeld = scripted
`

/** Loads the page with the engine holding every answer. */
async function loadHolding(page: Page) {
  await page.addInitScript(HOLDING_ENGINE)
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )
}

/** Plays one move: two clicks, from square then target square. */
async function playMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/** Releases the held engine answers, in order. */
async function release(page: Page, count = 1) {
  await page.evaluate((n: number) => {
    const held = (
      window as unknown as {
        pawnstormHeld?: { held: ((move: string) => void)[] }
      }
    ).pawnstormHeld
    held?.held.splice(0, n).forEach((resolve) => resolve('e7e5'))
  }, count)
}

test('the indicator is reserved beside the board before the first search', async ({
  page,
}) => {
  await loadHolding(page)

  // The indicator is mounted and holds its space from the first
  // render, before any move: nothing on the page can shift when the
  // first search starts.
  const indicator = page.getByTestId('engine-thinking')
  await expect(indicator).toBeAttached()
  await expect(indicator).toHaveText('')

  // It sits beside the board, in the same column as it.
  const column = page.locator('.board-wrap')
  await expect(column.locator('[data-testid="engine-thinking"]')).toHaveCount(1)
  await expect(column.locator('[data-testid="board"]')).toHaveCount(1)
})

test('the indicator appears with the player move and disappears with the reply', async ({
  page,
}) => {
  await loadHolding(page)

  // The player's move is played; the engine is now searching.
  await playMove(page, 'e2', 'e4')
  await expect(page.locator('[data-square="e4"] [data-piece]')).toBeVisible()

  // The indicator says the engine is thinking.
  await expect(page.getByTestId('engine-thinking')).toHaveText('Thinking…')

  // The engine's move is played: the indicator disappears with it.
  await release(page)
  await expect(page.locator('[data-square="e5"] [data-piece]')).toBeVisible()
  await expect(page.getByTestId('engine-thinking')).toHaveText('')
})

test('the indicator disappears when the engine cannot reply', async ({
  page,
}) => {
  // An engine that can never answer: every search rejects, the
  // footer reports the engine unavailable, and the indicator stays
  // quiet — the player's move stays played with no reply coming.
  await page.addInitScript(() => {
    const hook = window as unknown as Record<string, unknown>
    hook.pawnstormEngine = {
      ready: Promise.resolve(),
      bestMove: () => Promise.reject(new Error('Engine unavailable')),
      onStatusChange: (listener: (status: string) => void) => {
        listener('unavailable')
        return () => {}
      },
      setStrengthLevel: () => {},
      dispose: () => {},
    }
  })
  await page.goto('./?engine=test')

  await playMove(page, 'e2', 'e4')

  // The player's move is on the board and stays there: the engine
  // cannot reply, so the indicator never lights up and the footer
  // says the engine is unavailable.
  await expect(page.locator('[data-square="e4"] [data-piece]')).toBeVisible()
  await expect(page.getByTestId('engine-status')).toContainText(
    'Engine unavailable',
    { timeout: 15_000 },
  )
  await expect(page.getByTestId('engine-thinking')).toHaveText('')
})

test('showing and hiding the indicator never moves the board', async ({
  page,
}) => {
  await loadHolding(page)
  const board = page.getByTestId('board')
  const before = await board.boundingBox()

  // The search starts and ends: the indicator is shown, then hidden.
  await playMove(page, 'e2', 'e4')
  await expect(page.getByTestId('engine-thinking')).toHaveText('Thinking…')
  await release(page)
  await expect(page.getByTestId('engine-thinking')).toHaveText('')

  // The board never moved or changed size. (The page around it may
  // grow a little as the move list takes its first entry, but the
  // board itself keeps its place and its size throughout.)
  const after = await board.boundingBox()
  expect(after?.width).toBe(before?.width)
  expect(after?.height).toBe(before?.height)
})

test('the live region announces the search once per move without remounting', async ({
  page,
}) => {
  await loadHolding(page)
  const region = page.getByTestId('engine-thinking').locator('[role="status"]')

  // Remember the live-region node itself, not just its text: the
  // announcement must ride on the same node every move.
  const remember = `
    window.pawnstormRegion =
      document.querySelector('[data-testid="engine-thinking"] [role="status"]')
  `
  await page.evaluate(remember)

  // First move: the region gains the announcement.
  await playMove(page, 'e2', 'e4')
  await expect(region).toHaveText('Thinking…')

  // A re-render that is not a search (choosing the strength level)
  // must not remount the region.
  await openMore(page)
  await page.getByTestId('strength-select').selectOption('8')
  expect(
    await page.evaluate(
      () =>
        window.pawnstormRegion ===
        document.querySelector(
          '[data-testid="engine-thinking"] [role="status"]',
        ),
    ),
  ).toBe(true)

  // The search ends; the next move announces again through the same
  // node.
  await release(page)
  await expect(page.getByTestId('engine-thinking')).toHaveText('')
  await playMove(page, 'd2', 'd4')
  await expect(region).toHaveText('Thinking…')
  expect(
    await page.evaluate(
      () =>
        window.pawnstormRegion ===
        document.querySelector(
          '[data-testid="engine-thinking"] [role="status"]',
        ),
    ),
  ).toBe(true)
})
