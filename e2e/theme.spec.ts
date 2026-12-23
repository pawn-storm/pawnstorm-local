import { expect, test } from '@playwright/test'

/**
 * PSL-4 light and dark themes. The page decides its theme before the
 * first paint; the button names the theme it switches TO, and the
 * choice is remembered on the next visit.
 */

test.describe('theme toggle', () => {
  test('follows a dark system preference on a first visit', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('./')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const toggle = page.getByTestId('theme-toggle')
    await expect(toggle).toHaveAccessibleName('Switch to light theme')
    await expect(toggle).toBeVisible()
  })

  test('follows a light system preference on a first visit', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('./')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(page.getByTestId('theme-toggle')).toHaveAccessibleName(
      'Switch to dark theme',
    )
  })

  test('switches the theme, says what it switched to, and remembers it', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('./?engine=test')

    const toggle = page.getByTestId('theme-toggle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

    await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(toggle).toHaveAccessibleName('Switch to light theme')

    // The choice survives a reload of the page.
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(toggle).toHaveAccessibleName('Switch to light theme')

    // ...and beats the system preference, which now says light.
    await page.emulateMedia({ colorScheme: 'light' })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('a new page shows the saved theme, not the system setting', async ({
    page,
  }) => {
    // A dark-preference browser with a saved light choice must open light.
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.addInitScript(() =>
      localStorage.setItem('pawnstorm-theme', 'light'),
    )
    await page.goto('./?engine=test')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(page.getByTestId('theme-toggle')).toHaveAccessibleName(
      'Switch to dark theme',
    )
  })

  test('a corrupt saved choice falls back to the system theme', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.addInitScript(() =>
      localStorage.setItem('pawnstorm-theme', 'not-a-theme'),
    )
    await page.goto('./')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByTestId('theme-toggle')).toHaveAccessibleName(
      'Switch to light theme',
    )
  })

  test('the first paint uses the saved theme, not the system setting', async ({
    page,
  }) => {
    // A dark-preference browser with a saved light choice: the inline
    // script must set data-theme before the stylesheet applies, so the
    // first frame already paints the light palette (no flash of dark).
    // The recorded observations must include one from before any script
    // ran, otherwise the check would prove nothing.
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.addInitScript(() => {
      localStorage.setItem('pawnstorm-theme', 'light')
      // Record the background colour of the root element whenever it is
      // asked for, so we can see what the very first frame painted. The
      // theme paints light (244, 245, 239) or dark (21, 25, 18); the
      // inline script must have set data-theme before any paint, so even
      // the earliest observation is already light.
      const observations: string[] = []
      ;(window as unknown as { __paint: unknown }).__paint = observations
      const record = () => {
        const { backgroundColor } = getComputedStyle(document.documentElement)
        if (backgroundColor !== 'rgba(0, 0, 0, 0)') {
          observations.push(backgroundColor)
        }
      }
      window.addEventListener('load', record)
      record()
    })
    await page.goto('./?engine=test')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const observations = await page.evaluate(
      () => (window as unknown as { __paint: string[] }).__paint,
    )
    expect(
      observations.length,
      'the background was never observed',
    ).toBeGreaterThan(0)
    for (const painted of observations) {
      expect(
        painted,
        'a dark palette was painted while the saved choice was light',
      ).toBe('rgb(244, 245, 239)')
    }
  })

  test('on a wide window the toggle is only as wide as its text', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('./?engine=test')
    const toggle = page.getByTestId('theme-toggle')

    // A button's width beyond its text: padding plus border.
    const measure = (testId: string) =>
      page.getByTestId(testId).evaluate((button) => {
        const text = document.createRange()
        text.selectNodeContents(button)
        const box = button.getBoundingClientRect()
        return {
          padding: getComputedStyle(button).padding,
          aroundText: box.width - text.getBoundingClientRect().width,
          left: box.left,
          right: document.documentElement.clientWidth - box.right,
        }
      })

    for (const theme of ['light', 'dark']) {
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      for (const width of [601, 700, 1280, 1600]) {
        const where = `${theme} at ${width}px`
        await page.setViewportSize({ width, height: 900 })
        const themeButton = await measure('theme-toggle')
        const muteButton = await measure('mute-toggle')

        expect(themeButton.padding, where).toBe(muteButton.padding)
        expect(themeButton.aroundText, where).toBeCloseTo(
          muteButton.aroundText,
          0,
        )
        expect(themeButton.right, where).toBeCloseTo(muteButton.left, 0)

        const title = (await page
          .getByRole('heading', { name: 'Pawnstorm' })
          .boundingBox())!
        const pageWidth = await page.evaluate(
          () => document.documentElement.clientWidth,
        )
        expect(title.x + title.width / 2, where).toBeCloseTo(pageWidth / 2, 0)
      }
      await toggle.click()
    }
  })

  test('at phone widths the toggle fills the row beside the mute button', async ({
    page,
  }) => {
    await page.goto('./?engine=test')
    for (const width of [390, 600]) {
      await page.setViewportSize({ width, height: 844 })
      const themeBox = (await page.getByTestId('theme-toggle').boundingBox())!
      const muteBox = (await page.getByTestId('mute-toggle').boundingBox())!

      expect(themeBox.y, `row at ${width}px`).toBeCloseTo(muteBox.y, 0)
      expect(themeBox.x, `start at ${width}px`).toBeCloseTo(
        muteBox.x + muteBox.width,
        0,
      )
      expect(
        width - (themeBox.x + themeBox.width),
        `end at ${width}px`,
      ).toBeCloseTo(muteBox.x, 0)
    }
  })

  test('the toggle never overlaps the title at phone widths', async ({
    page,
  }) => {
    for (const width of [320, 360, 390, 414, 480, 600]) {
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: 'light' })
      await page.goto('./?engine=test')

      const toggle = page.getByTestId('theme-toggle')
      await expect(toggle).toBeVisible()

      const toggleBox = await toggle.boundingBox()
      const titleBox = await page
        .getByRole('heading', { name: 'Pawnstorm' })
        .boundingBox()
      expect(toggleBox, `toggle box at ${width}px`).not.toBeNull()
      expect(titleBox, `title box at ${width}px`).not.toBeNull()

      const overlaps =
        toggleBox.x < titleBox.x + titleBox.width &&
        titleBox.x < toggleBox.x + toggleBox.width &&
        toggleBox.y < titleBox.y + titleBox.height &&
        titleBox.y < toggleBox.y + toggleBox.height
      expect(overlaps, `toggle overlaps the title at ${width}px`).toBe(false)

      // The board still fits the viewport width and the toggle stays
      // inside it.
      expect(
        toggleBox.x + toggleBox.width,
        `toggle overflows the viewport at ${width}px`,
      ).toBeLessThanOrEqual(width)
    }
  })
})
