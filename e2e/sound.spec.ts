import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-9: the page sounds its moves and carries a mute button. A
 * headless browser cannot hear, so the checks go through the sound
 * module's own record: every sound that plays stamps data-last-sound on
 * the <html> element as move or capture, and while muted the attribute
 * is not touched.
 *
 * The tests use a scripted engine published on window.pawnstormEngine
 * before the app starts (the same pattern as e2e/highlights.spec.ts),
 * so both colours move without waiting for a real engine.
 */

/**
 * Loads the page with a scripted engine that answers bestMove with the
 * given UCI moves in order, repeating the last one for extra queries.
 * The scripted engine is published on window before the app starts, so
 * the hook adopts it instead of starting a real worker.
 */
async function loadBoardWithScriptedEngine(page: Page, replies: string[]) {
  await page.addInitScript((script: string[]) => {
    const hook = window as unknown as Record<string, unknown>
    const scripted = {
      replies: [...script],
      queries: 0,
      lastMove: null as string | null,
    }
    hook.pawnstormEngine = {
      ready: Promise.resolve(),
      bestMove: async () => {
        // A short pause before answering so the engine's move lands a
        // beat after the player's, like a real engine.
        await new Promise((resolve) => setTimeout(resolve, 50))
        const reply = scripted.replies.shift() ?? null
        scripted.lastMove = reply
        scripted.queries += 1
        return reply
      },
      onStatusChange: (listener: (status: string) => void) => {
        listener('ready')
        return () => {}
      },
      setStrengthLevel: () => {},
      dispose: () => {},
    }
    hook.pawnstormScripted = scripted
  }, replies)
  await page.goto('./')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )
}

/**
 * Waits until the scripted engine has answered `count` queries and the
 * latest reply has landed on the board: the reply's from- and to-squares
 * carry the last-move highlight, which is the board's own record that
 * the move has been applied.
 */
async function waitEngineReply(page: Page, count = 1) {
  await page.waitForFunction(
    (n: number) => {
      const scripted = (
        window as unknown as {
          pawnstormScripted?: {
            queries: number
            lastMove: string | null
          }
        }
      ).pawnstormScripted
      if (scripted === undefined || scripted.queries < n) return false
      if (scripted.lastMove === null) return true
      const marked = (square: string) =>
        document.querySelector(
          `[data-square="${square}"] [data-highlight="highlight-last-move"]`,
        ) !== null
      return (
        marked(scripted.lastMove.slice(0, 2)) &&
        marked(scripted.lastMove.slice(2, 4))
      )
    },
    count,
    { timeout: 10_000 },
  )
}

/** The sound the page last announced, or null when there is none. */
async function lastSound(page: Page): Promise<string | null> {
  return page.evaluate(() =>
    document.documentElement.getAttribute('data-last-sound'),
  )
}

test('a page load plays no sound', async ({ page }) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])
  // Nothing has moved: the attribute is not even set.
  expect(await lastSound(page)).toBeNull()
})

test('a quiet move plays the move sound', async ({ page }) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect.poll(() => lastSound(page), { timeout: 5_000 }).toBe('move')
})

test('the engine reply sounds as a move too', async ({ page }) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  // The player's move sounds first.
  await expect.poll(() => lastSound(page), { timeout: 5_000 }).toBe('move')
  // The engine's reply goes through the same game code and sounds as
  // a move (the pawn takes an empty square).
  await waitEngineReply(page)
  expect(await lastSound(page)).toBe('move')
})

test('a capture plays the capture sound', async ({ page }) => {
  // The scripted engine offers d7d5 as its reply to e2e4, so the
  // player's next move e4d5 is a capture.
  await loadBoardWithScriptedEngine(page, ['d7d5'])
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect.poll(() => lastSound(page), { timeout: 5_000 }).toBe('move')
  await waitEngineReply(page)
  await page.locator('[data-square="e4"]').click()
  await page.locator('[data-square="d5"]').click()
  await expect.poll(() => lastSound(page), { timeout: 5_000 }).toBe('capture')
})

test('an en passant capture plays the capture sound', async ({ page }) => {
  // 1.e4 (move) d7d5 (reply) 2.e5 (move) f7f5 (reply) 3.exf6 e.p. —
  // white's pawn takes the f5 pawn on f6 without landing on it.
  await loadBoardWithScriptedEngine(page, ['d7d5', 'f7f5'])
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await waitEngineReply(page)
  await page.locator('[data-square="e4"]').click()
  await page.locator('[data-square="e5"]').click()
  await waitEngineReply(page, 2)
  await page.locator('[data-square="e5"]').click()
  await page.locator('[data-square="f6"]').click()
  await expect.poll(() => lastSound(page), { timeout: 5_000 }).toBe('capture')
})

test('a refused move plays no sound', async ({ page }) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])
  // e2 to e5 is not legal: the pawn may reach e3 or e4 only.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e5"]').click()
  await page.waitForTimeout(500)
  expect(await lastSound(page)).toBeNull()
})

test('the mute button silences the sounds and turns them back on', async ({
  page,
}) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])

  const button = page.getByTestId('mute-toggle')
  await expect(button).toBeVisible()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await expect(button).toHaveAccessibleName('Mute sounds')

  // Press mute: the button says what pressing it does next.
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(button).toHaveAccessibleName('Unmute sounds')

  // A move while muted plays nothing, and neither does the engine's
  // reply to it: the attribute stays unset.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await waitEngineReply(page)
  expect(await lastSound(page)).toBeNull()

  // Press again: the sounds are back and the next move sounds.
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await page.locator('[data-square="g1"]').click()
  await page.locator('[data-square="f3"]').click()
  await expect.poll(() => lastSound(page), { timeout: 5_000 }).toBe('move')
})

test('the mute choice survives a reload', async ({ page }) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])
  const button = page.getByTestId('mute-toggle')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )
  // The button comes back muted.
  await expect(page.getByTestId('mute-toggle')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  // And the page still plays no sound for a move.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await page.waitForTimeout(500)
  expect(await lastSound(page)).toBeNull()
})

test('the mute button works by keyboard', async ({ page }) => {
  await loadBoardWithScriptedEngine(page, ['e7e5'])
  const button = page.getByTestId('mute-toggle')
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(button).toHaveAttribute('aria-pressed', 'false')
})
