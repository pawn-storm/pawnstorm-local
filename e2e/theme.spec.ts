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
})
