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
 */

async function loadBoardWithoutEngine(page: Page) {
  await page.route('**/engines/**', async (route) => route.abort())
  await page.goto('./')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine unavailable',
    { timeout: 15_000 },
  )
}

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
  await loadBoardWithoutEngine(page)

  // After 1.e4 the from- and to-squares stay highlighted.
  await moveByClicks(page, 'e2', 'e4')
  await expect(onSquare(page, 'e2', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'e4', 'highlight-last-move')).toBeVisible()

  // After the next move the previous pair is no longer highlighted.
  await moveByClicks(page, 'e7', 'e5')
  await expect(onSquare(page, 'e2', 'highlight-last-move')).toHaveCount(0)
  await expect(marked(page, 'highlight-last-move')).toHaveCount(2)
  await expect(onSquare(page, 'e7', 'highlight-last-move')).toBeVisible()
  await expect(onSquare(page, 'e5', 'highlight-last-move')).toBeVisible()
})

test('a capture destination looks different from an empty one', async ({
  page,
}) => {
  // 1.e4 d5, then select the e4 pawn: the pawn on d5 is a capture
  // destination, and e5 (empty) is a plain legal-move destination.
  await loadBoardWithoutEngine(page)

  await moveByClicks(page, 'e2', 'e4')
  await moveByClicks(page, 'd7', 'd5')

  await page.locator('[data-square="e4"]').click()
  await expect(onSquare(page, 'd5', 'highlight-capture')).toBeVisible()
  await expect(onSquare(page, 'e5', 'highlight-legal-move')).toBeVisible()

  // The two marks are styled differently on the marked square itself.
  const styles = await page
    .locator(
      '[data-square="d5"] [data-highlight], [data-square="e5"] [data-highlight]',
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const computed = getComputedStyle(node)
        return {
          highlight: node.getAttribute('data-highlight'),
          boxShadow: computed.boxShadow,
          backgroundImage: computed.backgroundImage,
        }
      }),
    )
  expect(styles).toHaveLength(2)
  expect(styles[0].boxShadow).not.toBe(styles[1].boxShadow)
})

test('a checked king is highlighted and the highlight goes away', async ({
  page,
}) => {
  // The story's line: 1.e4 f5 2.Qh5+ checks black's king on e8.
  await loadBoardWithoutEngine(page)

  await moveByClicks(page, 'e2', 'e4')
  await moveByClicks(page, 'f7', 'f5')
  await moveByClicks(page, 'd1', 'h5')

  await expect(onSquare(page, 'e8', 'highlight-check')).toBeVisible()

  // ...g6 blocks the check and the highlight goes away.
  await moveByClicks(page, 'g7', 'g6')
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
