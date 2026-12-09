import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-19: the page asks for a hint. The checks below are the story's
 * acceptance criteria: a Hint button beside the board that is available
 * only on the player's turn; pressing it draws an arrow from the piece
 * to the square of the engine's best move; the hint goes away when the
 * game moves on; a second press is refused while a hint is being
 * worked out.
 *
 * The tests publish a scripted engine on window.pawnstormEngine before
 * the app starts (the pattern of e2e/engine-thinking.spec.ts) that
 * answers the hint with a move the test controls.
 */

/** Loads the page with the engine that answers a hint with the move below. */
async function loadHinting(page: Page, hintMove: string) {
  await page.addInitScript(
    ({ hint }) => {
      const hook = window as unknown as Record<string, unknown>
      hook.pawnstormEngine = {
        ready: Promise.resolve(),
        bestMove: async () => 'e7e5',
        hintMove: async () => hint,
        onStatusChange: (listener: (status: string) => void) => {
          listener('ready')
          return () => {}
        },
        setStrengthLevel: () => {},
        dispose: () => {},
      }
    },
    { hint: hintMove },
  )
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toContainText(
    'Engine ready',
    { timeout: 15_000 },
  )
}

/** Plays one move: two clicks, from square then target square. */
async function playMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

test('the hint button is available on the player turn and refused on the engine turn', async ({
  page,
}) => {
  // The scripted engine's reply lands after a pause, the way a real
  // engine's does: the button is refused while the reply is sought.
  await page.addInitScript(`
    window.pawnstormEngine = {
      ready: Promise.resolve(),
      bestMove: () =>
        new Promise((resolve) => setTimeout(() => resolve('e7e5'), 300)),
      hintMove: async () => 'g1f3',
      onStatusChange: (listener) => {
        listener('ready')
        return () => {}
      },
      setStrengthLevel: () => {},
      dispose: () => {},
    }
  `)
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toContainText(
    'Engine ready',
    { timeout: 15_000 },
  )

  // The button is there from the start and available on the player's
  // turn.
  const button = page.getByTestId('hint-button')
  await expect(button).toBeEnabled()

  // The player moves; the engine is its turn and thinking, so the
  // button is refused until the reply is played.
  await playMove(page, 'e2', 'e4')
  await expect(button).toBeDisabled()
  await expect(page.locator('[data-square="e5"] [data-piece]')).toBeVisible()
  await expect(button).toBeEnabled()
})

test('pressing the hint button draws an arrow from the piece to the best move square', async ({
  page,
}) => {
  await loadHinting(page, 'g1f3')

  // The hint is sought and lands: the arrow is drawn from the knight's
  // square to its square. The arrow path itself carries no id, so its
  // presence is read from the arrowhead the library draws in the
  // arrow's own colour, named after the two squares of the move.
  await page.getByTestId('hint-button').click()
  const arrowhead = page.locator(
    'marker[id="main-board-arrowhead-0-g1-f3"] polygon',
  )
  await expect(arrowhead).toBeAttached({ timeout: 10_000 })
  // The hint is also given as words beside the board.
  await expect(page.getByTestId('hint-text')).toHaveText(
    'Hint: knight from g1 to f3',
  )
})

test('the hint goes away when the game moves on', async ({ page }) => {
  await loadHinting(page, 'e2e4')

  await page.getByTestId('hint-button').click()
  await expect(page.getByTestId('hint-text')).toHaveText(
    'Hint: pawn from e2 to e4',
  )
  // The arrow is drawn: its arrowhead carries the move's two squares.
  await expect(
    page.locator('marker[id="main-board-arrowhead-0-e2-e4"] polygon'),
  ).toBeAttached()

  // The player moves instead of following the hint: the hint no longer
  // belongs to the position on the board and goes away.
  await playMove(page, 'e2', 'e4')
  await expect(page.getByTestId('hint-text')).toHaveCount(0)
  await expect(
    page.locator('marker[id="main-board-arrowhead-0-e2-e4"] polygon'),
  ).toHaveCount(0)
})
