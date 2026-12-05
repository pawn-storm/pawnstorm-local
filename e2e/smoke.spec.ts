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
