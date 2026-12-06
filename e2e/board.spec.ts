import { expect, test } from '@playwright/test'

/**
 * PSL-8: the board fits any screen. Checked with fixed viewports rather than
 * the shared desktop/mobile projects, because the story names exact sizes.
 */

const CHROME = {
  desktop: { width: 1280, height: 800 },
  portrait: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
  narrow: { width: 320, height: 700 },
} as const

test.describe('board sizing', () => {
  for (const [name, viewport] of Object.entries(CHROME)) {
    test(`the whole board fits without scrolling at ${name} (${viewport.width}x${viewport.height})`, async ({
      browser,
    }) => {
      const page = await browser.newPage({ viewport })
      await page.goto('./')

      const board = page.getByTestId('board')
      await expect(board).toBeVisible()

      const box = (await board.boundingBox())!
      // No sideways or vertical scrolling, and the board is fully on screen.
      const overflow = await page.evaluate(() => ({
        x: document.documentElement.scrollWidth - window.innerWidth,
        y: document.documentElement.scrollHeight - window.innerHeight,
      }))
      expect(overflow.x).toBeLessThanOrEqual(0)
      expect(overflow.y).toBeLessThanOrEqual(0)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)

      // The board stays square.
      expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1)

      await page.close()
    })
  }

  test('at 1280x800 the board is 560px wide', async ({ page }) => {
    await page.setViewportSize(CHROME.desktop)
    await page.goto('./')

    const box = (await page.getByTestId('board').boundingBox())!
    expect(box.width).toBeCloseTo(560, 0)
  })

  test('the board shrinks with a 320px-wide window and stays square', async ({
    page,
  }) => {
    await page.setViewportSize(CHROME.narrow)
    await page.goto('./')

    const board = page.getByTestId('board')
    const box = (await board.boundingBox())!
    expect(box.width).toBeLessThanOrEqual(320)
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0)
  })

  test('in landscape the board is limited by the height left below the header', async ({
    page,
  }) => {
    await page.setViewportSize(CHROME.landscape)
    await page.goto('./')

    const box = (await page.getByTestId('board').boundingBox())!
    // Height-limited, not width-limited: much smaller than the viewport width.
    expect(box.width).toBeLessThan(CHROME.landscape.width / 2)
    // And it fills the vertical space it is allowed.
    expect(box.height).toBeGreaterThan(200)
  })

  test('file and rank labels are visible and readable at every size', async ({
    browser,
  }) => {
    for (const viewport of Object.values(CHROME)) {
      const page = await browser.newPage({ viewport })
      await page.goto('./')

      const board = page.getByTestId('board')
      for (const label of ['a', 'h', '1', '8']) {
        const marker = board.locator(`text="${label}"`).first()
        await expect(marker).toBeVisible()
        const fontSize = await marker.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        )
        expect(fontSize).toBeGreaterThanOrEqual(10)
      }
      await page.close()
    }
  })
})

test('the board area is a region named "Chess board"', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('region', { name: 'Chess board' })).toBeAttached()
})
