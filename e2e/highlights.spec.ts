import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-5: legal destinations, the last move and check are highlighted on
 * the board. Every highlight carries a data-highlight attribute (the
 * full list is in src/game/highlights.ts) on an inner div inside the
 * square's [data-square] element.
 *
 * The board keeps working when the engine fails to load, which lets a
 * test play both colours and reach positions like the story's
 * 1.e4 f5 2.Qh5+ without waiting for engine replies.
 *
 * PSL-6 made Black's moves the engine's to make, so a test that needs
 * both colours to move publishes a scripted engine on
 * window.pawnstormEngine before the app starts; the hook adopts it
 * instead of loading a real worker, and the scripted moves land on the
 * board as the engine's replies.
 */

async function loadBoardWithoutEngine(page: Page) {
  await page.route('**/engines/**', async (route) => route.abort())
  await page.goto('./')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine unavailable',
    { timeout: 15_000 },
  )
}

/**
 * Loads the board with a scripted engine that answers bestMove with the
 * given UCI moves in order, then repeats the last one for any extra
 * queries. The scripted engine is published on window before the app
 * starts, so the hook adopts it instead of starting a real worker; every
 * query is recorded so a test can wait for a reply to land.
 */
async function loadBoardWithScriptedEngine(page: Page, replies: string[]) {
  await page.addInitScript((script: string[]) => {
    const hook = window as unknown as Record<string, unknown>
    const scripted = {
      replies: [...script],
      queries: 0,
      lastMove: null as string | null,
      // When set, the next query waits until the test releases it, so
      // the position the engine was asked about stands still for as
      // long as the assertion needs.
      hold: false,
      release: null as null | (() => void),
    }
    hook.pawnstormEngine = {
      ready: Promise.resolve(),
      // A short pause before answering so the engine's move lands a
      // beat after the player's, like a real engine.
      bestMove: async () => {
        if (scripted.hold) {
          await new Promise<void>((resolve) => {
            scripted.release = resolve
          })
        } else {
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
        const reply = scripted.replies.shift() ?? null
        scripted.lastMove = reply
        scripted.queries += 1
        return reply
      },
      onStatusChange: (listener: (status: string) => void) => {
        listener('ready')
        return () => {}
      },
      // The app pushes the strength level through this; the scripted
      // engine ignores it, its answers are fixed.
      setStrengthLevel: () => {},
      dispose: () => {},
    }
    hook.pawnstormScripted = scripted
  }, replies)
  await page.goto('./')
  // The footer carries the strength level next to the status (PSL-17);
  // the scripted engine reports ready at once.
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )
}

/**
 * Waits until the scripted engine has answered `count` queries and the
 * latest reply has landed on the board: the reply's from- and
 * to-squares carry the last-move highlight, which is the board's own
 * record of the applied move. A null reply (the script ran out) is
 * reported as landed as soon as the engine has answered.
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
      // The last-move highlight must sit on both ends of the reply,
      // which is the board's own record that the move has landed.
      const marked = (square: string) =>
        document.querySelector(
          `[data-square="${square}"] [data-highlight="highlight-last-move"]`,
        ) !== null
      const from = scripted.lastMove.slice(0, 2)
      const to = scripted.lastMove.slice(2, 4)
      return marked(from) && marked(to)
    },
    count,
    { timeout: 10_000 },
  )
}

/**
 * Plays one move: two clicks, from square then target square.
 */
async function moveByClicks(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

function marked(page: Page, highlight: string) {
  return page.locator(`[data-highlight="${highlight}"]`)
}

function onSquare(page: Page, square: string, highlight: string) {
  return page.locator(
    `[data-square="${square}"] [data-highlight="${highlight}"]`,
  )
}

test('selecting the g1 knight marks exactly f3 and h3', async ({ page }) => {
  await loadBoardWithoutEngine(page)

  await page.locator('[data-square="g1"]').click()

  await expect(marked(page, 'highlight-legal-move')).toHaveCount(2)
  await expect(onSquare(page, 'f3', 'highlight-legal-move')).toBeVisible()
  await expect(onSquare(page, 'h3', 'highlight-legal-move')).toBeVisible()
  // No other square is marked in any way.
  await expect(marked(page, 'highlight-capture')).toHaveCount(0)
  await expect(marked(page, 'highlight-last-move')).toHaveCount(0)
  await expect(marked(page, 'highlight-check')).toHaveCount(0)
})

test('starting to drag the g1 knight also marks f3 and h3', async ({
  page,
}) => {
  await loadBoardWithoutEngine(page)

  const from = (await page.locator('[data-square="g1"]').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()

  await expect(marked(page, 'highlight-legal-move')).toHaveCount(2)
  await expect(onSquare(page, 'f3', 'highlight-legal-move')).toBeVisible()
  await expect(onSquare(page, 'h3', 'highlight-legal-move')).toBeVisible()

  // Drop on an illegal square: the drag is cancelled and the marks go.
  const to = (await page.locator('[data-square="e5"]').boundingBox())!
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  })
  await page.mouse.up()
  await expect(marked(page, 'highlight-legal-move')).toHaveCount(0)
})

test('selecting the e2 pawn marks e3 and e4, and the marks clear', async ({
  page,
}) => {
  await loadBoardWithoutEngine(page)

  await page.locator('[data-square="e2"]').click()
  await expect(onSquare(page, 'e3', 'highlight-legal-move')).toBeVisible()
  await expect(onSquare(page, 'e4', 'highlight-legal-move')).toBeVisible()

  // Moving the piece clears the marks and highlights the last move.
  await page.locator('[data-square="e4"]').click()
  await expect(marked(page, 'highlight-legal-move')).toHaveCount(0)
  await expect(marked(page, 'highlight-last-move')).toHaveCount(2)
})

test('clicking the selected piece again deselects it', async ({ page }) => {
  await loadBoardWithoutEngine(page)

  await page.locator('[data-square="e2"]').click()
  await expect(onSquare(page, 'e3', 'highlight-legal-move')).toBeVisible()

  // Clicking the selected piece again deselects it and clears the marks.
  await page.locator('[data-square="e2"]').click()
  await expect(marked(page, 'highlight-legal-move')).toHaveCount(0)
})

test('the last move stays highlighted until the next move', async ({
  page,
}) => {
  // The engine answers 1.e4 with ...e5 and 2.Nf3 with ...Nf6; Black
  // only ever moves through the engine.
  await loadBoardWithScriptedEngine(page, ['e7e5', 'g8f6'])

  // After 1.e4 ...e5 answers and its pair becomes the highlighted one.
  await moveByClicks(page, 'e2', 'e4')
  await waitEngineReply(page)
  await expect(onSquare(page, 'e7', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'e5', 'highlight-last-move')).toBeVisible()

  // 2.Nf3 is played and ...Nf6 answers; once its pair is highlighted it
  // is the only one. Every mark is checked after the reply has landed:
  // the click that played the move resolves before React commits it, so
  // asserting on the marks before the reply would race.
  await moveByClicks(page, 'g1', 'f3')
  await waitEngineReply(page, 2)
  await expect(onSquare(page, 'g8', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'f6', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'e2', 'highlight-last-move')).toHaveCount(0)
  await expect(onSquare(page, 'e4', 'highlight-last-move')).toHaveCount(0)
  await expect(onSquare(page, 'e7', 'highlight-last-move')).toHaveCount(0)
  await expect(onSquare(page, 'e5', 'highlight-last-move')).toHaveCount(0)
})

test('a capture destination looks different from an empty one', async ({
  page,
}) => {
  // 1.e4 d5, then select the e4 pawn: the pawn on d5 is a capture
  // destination, and e5 (empty) is a plain legal-move destination.
  await loadBoardWithScriptedEngine(page, ['d7d5'])

  await moveByClicks(page, 'e2', 'e4')
  await waitEngineReply(page)
  await expect(onSquare(page, 'd7', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'd5', 'highlight-last-move')).toBeVisible()
  await expect(marked(page, 'highlight-legal-move')).toHaveCount(0)

  await page.locator('[data-square="e4"]').click()
  await expect(onSquare(page, 'd5', 'highlight-capture')).toBeVisible()
  await expect(onSquare(page, 'e5', 'highlight-legal-move')).toBeVisible()

  // The two marks are styled differently on the marked square itself.
  const styles = await page
    .locator(
      '[data-square="d5"] [data-highlight], [data-square="e5"] [data-highlight]',
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        highlight: node.getAttribute('data-highlight'),
        boxShadow: getComputedStyle(node).boxShadow,
      })),
    )
  expect(styles).toHaveLength(2)
  expect(styles[0].boxShadow).not.toBe(styles[1].boxShadow)
})

test('a checked king is highlighted and the highlight goes away', async ({
  page,
}) => {
  // The story's line: 1.e4 f5 2.Qh5+ checks black's king on e8;
  // ...g6 blocks the check and the highlight goes away. The scripted
  // engine answers the player's move with the next UCI in the list.
  await loadBoardWithScriptedEngine(page, ['f7f5', 'g7g6'])

  // 1.e4 ...f5: the reply lands on the board a beat after the move.
  await moveByClicks(page, 'e2', 'e4')
  await waitEngineReply(page)
  await expect(onSquare(page, 'f7', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'f5', 'highlight-last-move')).toBeVisible()

  // 2.Qh5+ checks the king on e8. The scripted engine would apply its
  // blocking answer (...g6) a beat after the click, so the check
  // would stand on the board for exactly that beat and a poll could
  // miss it. The engine holds its answer instead, leaving the checked
  // position standing still while the test looks at it.
  await page.evaluate(() => {
    const scripted = (
      window as unknown as {
        pawnstormScripted?: { hold: boolean; release: (() => void) | null }
      }
    ).pawnstormScripted
    if (scripted === undefined) throw new Error('scripted engine not found')
    scripted.hold = true
  })
  await moveByClicks(page, 'd1', 'h5')
  // The check must be visible while the engine holds its answer, which
  // is the position the player is looking at after the click.
  await expect(onSquare(page, 'e8', 'highlight-check')).toBeVisible()

  // ...g6 blocks the check and the highlight goes away. Releasing the
  // scripted engine lets its blocking reply land.
  await page.evaluate(() => {
    const scripted = (
      window as unknown as {
        pawnstormScripted?: { hold: boolean; release: (() => void) | null }
      }
    ).pawnstormScripted
    if (scripted === undefined) return
    scripted.hold = false
    scripted.release?.()
    scripted.release = null
  })
  await waitEngineReply(page, 2)
  await expect(marked(page, 'highlight-check')).toHaveCount(0)
})

test('the highlights are visible in the dark appearance', async ({ page }) => {
  await page.route('**/engines/**', async (route) => route.abort())
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('./')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine unavailable',
    { timeout: 15_000 },
  )

  await page.locator('[data-square="g1"]').click()
  await expect(onSquare(page, 'f3', 'highlight-legal-move')).toBeVisible()

  // The mark carries a visible style on the marked square's inner node.
  const style = await page
    .locator('[data-square="f3"] [data-highlight]')
    .evaluate((node) => {
      const computed = getComputedStyle(node)
      return {
        backgroundImage: computed.backgroundImage,
        boxShadow: computed.boxShadow,
      }
    })
  expect(style.backgroundImage).not.toBe('none')
})
