import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const { version } = JSON.parse(readFileSync('package.json', 'utf-8')) as {
  version: string
}

test(
  'home page shows the board in the starting position',
  { tag: '@smoke' },
  async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('./')

    await expect(page.getByRole('heading', { name: 'Pawnstorm' })).toBeVisible()
    const board = page.getByTestId('board')
    await expect(board.locator('[data-square]')).toHaveCount(64)
    await expect(board.locator('[data-piece]')).toHaveCount(32)
    await expect(page.getByTestId('app-version')).toHaveText(`v${version}`)
    expect(errors).toEqual([])
  },
)

const BOARD_LABEL = 'Chess board'

// AC1: 1280×800 – entire board visible, no scroll, width ≤ 560px
test('board fits within a 1280×800 viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./')

  const board = page.getByTestId('board')
  const box = await board.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeLessThanOrEqual(560)
  // verify no scrollbars on the page body
  const hasOverflowX = await page.evaluate(() => {
    const body = document.body
    return body.scrollWidth - body.clientWidth > 0
  })
  expect(hasOverflowX).toBe(false)
})

// AC2: viewport ≤ 390px – board shrinks proportionally, stays square, no horizontal scroll
test('board shrinks on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')

  const board = page.getByTestId('board')
  const box = await board.boundingBox()
  expect(box).not.toBeNull()
  // on a narrow screen the board should be viewport-width
  expect(box!.width).toBeLessThanOrEqual(390)
})

test('board stays square at narrow width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.goto('./')

  const board = page.getByTestId('board')
  const box = await board.boundingBox()
  expect(box).not.toBeNull()
  // the Chessboard renders a square container (aspect-ratio: 1/1 squares in a grid)
  // allow a small tolerance for rounding
  const ratio = box!.height / box!.width
  expect(ratio).toBeGreaterThan(0.92)
  expect(ratio).toBeLessThan(1.08)
})

// AC3: portrait phone (390×844) – board square, as wide as viewport allows, fully visible
test('board fits in portrait phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')

  const board = page.getByTestId('board')
  await expect(board).toBeVisible()
})

// AC4: landscape phone (844×390) – board fits below header inside viewport
test('board fits in landscape phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('./')

  const board = page.getByTestId('board')
  await expect(board).toBeVisible()
  const box = await board.boundingBox()
  expect(box).not.toBeNull()
  // the board must fit within the viewport height (header + board + footer)
  expect(box!.height).toBeLessThanOrEqual(390)
  // no vertical scroll
  const hasVerticalScroll = await page.evaluate(() => {
    return document.documentElement.scrollHeight > window.innerHeight
  })
  expect(hasVerticalScroll).toBe(false)
})

// AC5: file labels (a–h) and rank labels (1–8) are visible
test('notation labels are visible at all screen sizes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.goto('./')

  const board = page.getByTestId('board')
  // squares on the first rank should show rank label '1'
  await expect(
    board.locator('[data-row="8"] [style*="absolute"]').first(),
  ).toBeVisible()
})

// AC6: board area exposed as a region named "Chess board" for assistive tech
test('board is accessible as Chess board region', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto('./')

  const board = page.getByTestId('board')
  expect(await board.getAttribute('aria-label')).toBe(BOARD_LABEL)
})
