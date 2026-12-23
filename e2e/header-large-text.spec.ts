import { expect, test, type Page } from '@playwright/test'

/**
 * A player can make the browser's text larger. Just above 600 px the
 * header has the least room to spare: its buttons must still stay off
 * the title, and the page must not scroll sideways.
 */

// Text of the title and the tagline that a header button covers, and how
// far the page scrolls sideways, both in pixels.
const measure = (page: Page) =>
  page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.header-button')].map(
      (button) => button.getBoundingClientRect(),
    )
    let covered = 0
    for (const element of document.querySelectorAll('h1, .tagline')) {
      const range = document.createRange()
      range.selectNodeContents(element)
      for (const line of range.getClientRects()) {
        for (const button of buttons) {
          if (line.top < button.bottom && button.top < line.bottom) {
            covered = Math.max(
              covered,
              Math.min(line.right, button.right) -
                Math.max(line.left, button.left),
            )
          }
        }
      }
    }
    const root = document.documentElement
    return { covered, sideways: root.scrollWidth - root.clientWidth }
  })

const cases = [
  // Raises only the text that is smaller than this, so rem stays 16 px.
  { setting: 'minimumFontSize', widths: [601, 640, 700] },
  // Scales rem, and with it every size given in rem.
  { setting: 'defaultFontSize', widths: [640, 700] },
]

for (const { setting, widths } of cases) {
  test(`with a 20 px ${setting} the buttons stay off the title`, async ({
    playwright,
    baseURL,
  }) => {
    // These are browser settings, so the test needs a browser of its own.
    const browser = await playwright.chromium.launch({
      args: [`--blink-settings=${setting}=20`],
    })
    try {
      const page = await browser.newPage({ baseURL })
      await page.goto('./?engine=test')
      // The setting took effect: the button's text is normally 14 px.
      const fontSize = await page
        .getByTestId('theme-toggle')
        .evaluate((button) => parseFloat(getComputedStyle(button).fontSize))
      expect(fontSize).toBeGreaterThan(17)

      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 })
        const { covered, sideways } = await measure(page)
        expect(covered, `covered text at ${width}px`).toBeLessThanOrEqual(0)
        expect(sideways, `sideways scroll at ${width}px`).toBe(0)
      }
    } finally {
      await browser.close()
    }
  })
}
