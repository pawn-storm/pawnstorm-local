import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Issue #40: the player chooses the colours of the board from the More
 * panel, and the choice is remembered.
 */

const BOARDS = {
  classic: { light: 'rgb(240, 217, 181)', dark: 'rgb(181, 136, 99)' },
  ocean: { light: 'rgb(223, 234, 243)', dark: 'rgb(109, 155, 195)' },
  forest: { light: 'rgb(238, 238, 210)', dark: 'rgb(118, 150, 86)' },
  dusk: { light: 'rgb(207, 210, 230)', dark: 'rgb(124, 131, 181)' },
} as const

/** The background colours the 64 squares are drawn in, with their counts. */
function squareColours(page: Page) {
  return page.evaluate(() => {
    const counts: Record<string, number> = {}
    for (const square of document.querySelectorAll('[data-square]')) {
      const colour = getComputedStyle(square).backgroundColor
      counts[colour] = (counts[colour] ?? 0) + 1
    }
    return counts
  })
}

async function expectBoard(page: Page, board: keyof typeof BOARDS) {
  const { light, dark } = BOARDS[board]
  await expect
    .poll(() => squareColours(page))
    .toEqual({ [light]: 32, [dark]: 32 })
}

async function openPanel(page: Page) {
  await page.getByTestId('more-button').click()
  await expect(page.getByTestId('more-panel')).toBeVisible()
}

test('the panel offers four named boards, each with a sample', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await openPanel(page)
  const group = page.getByRole('group', { name: 'Board colours' })
  await expect(group.getByRole('radio')).toHaveCount(4)
  for (const [id, { light, dark }] of Object.entries(BOARDS)) {
    const name = id[0].toUpperCase() + id.slice(1)
    await expect(group.getByRole('radio', { name })).toBeVisible()
    const sample = page.getByTestId(`board-colour-${id}`).locator('span span')
    await expect(sample.nth(0)).toHaveCSS('background-color', light)
    await expect(sample.nth(1)).toHaveCSS('background-color', dark)
  }
  await expect(group.getByRole('radio', { name: 'Classic' })).toBeChecked()
  await expectBoard(page, 'classic')
})

test('choosing changes every square and nothing else, and the panel stays', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect(page.getByTestId('move-2')).toBeVisible({ timeout: 20_000 })

  const state = () =>
    page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      moves: document.querySelector('[data-testid="move-list"]')?.textContent,
      pieces: Array.from(document.querySelectorAll('[data-piece]'), (piece) =>
        [
          piece.getAttribute('data-piece'),
          piece.closest('[data-square]')?.getAttribute('data-square'),
        ].join(' '),
      ),
    }))
  const before = await state()

  await openPanel(page)
  for (const board of ['ocean', 'forest', 'dusk', 'classic'] as const) {
    await page.getByTestId(`board-colour-${board}`).click()
    await expect(
      page.getByTestId(`board-colour-${board}`).getByRole('radio'),
    ).toBeChecked()
    await expectBoard(page, board)
    await expect(page.getByTestId('more-panel')).toBeVisible()
  }
  expect(await state()).toEqual(before)
})

test('the choice is kept after a reload and for a new game', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await openPanel(page)
  await page.getByTestId('board-colour-forest').click()

  await page.reload()
  await expectBoard(page, 'forest')

  await page.getByTestId('new-game-button').click()
  await page.getByTestId('choose-black').click()
  await expectBoard(page, 'forest')
  await openPanel(page)
  await expect(page.getByRole('radio', { name: 'Forest' })).toBeChecked()
})

test('without storage the board is Classic and can still be changed', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  await page.goto('./?engine=test')
  await expectBoard(page, 'classic')
  await openPanel(page)
  await page.getByTestId('board-colour-dusk').click()
  await expectBoard(page, 'dusk')
})

test('the marks and coordinates are drawn on every board', async ({ page }) => {
  // Ra8 is mate: the check mark stays, as the engine has no reply to make.
  await page.goto(
    './?engine=test&fen=' +
      encodeURIComponent('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1'),
  )
  await openPanel(page)
  for (const board of Object.keys(BOARDS) as (keyof typeof BOARDS)[]) {
    await page.getByTestId(`board-colour-${board}`).click()
    await expectBoard(page, board)
    await expect(
      page.locator('[data-square="a1"]').getByText('a', { exact: true }),
    ).toHaveCSS('color', 'rgb(20, 24, 15)')
  }
  await page.keyboard.press('Escape')

  await page.locator('[data-square="a1"]').click()
  await expect(
    page.locator('[data-highlight="highlight-legal-move"]').first(),
  ).toBeVisible()
  await page.locator('[data-square="a8"]').click()
  await expect(page.locator('[data-highlight="highlight-check"]')).toBeVisible()
  await expect(
    page.locator('[data-highlight="highlight-last-move"]').first(),
  ).toBeVisible()
})

test('the choices work with the keyboard', async ({ page }) => {
  await page.goto('./?engine=test')
  await page.getByTestId('more-button').focus()
  await page.keyboard.press('Enter')
  const classic = page.getByRole('radio', { name: 'Classic' })
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab')
    if (await classic.evaluate((el) => el === document.activeElement)) break
  }
  await expect(classic).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: 'Ocean' })).toBeChecked()
  await expectBoard(page, 'ocean')

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('more-button')).toBeFocused()
})

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
  { width: 1600, height: 900 },
]) {
  test(`at ${viewport.width}x${viewport.height} the open panel leaves the board to be seen`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto('./?engine=test')
    await openPanel(page)
    const board = (await page.getByTestId('board').boundingBox())!
    const panel = (await page.getByTestId('more-panel').boundingBox())!

    expect(panel.x).toBeGreaterThanOrEqual(0)
    expect(panel.y).toBeGreaterThanOrEqual(0)
    expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width)
    expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height)
    // Everything in the panel is on screen without scrolling it.
    expect(
      await page
        .getByTestId('more-panel')
        .evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(0)

    const overlap = (from: number, size: number, other: number, len: number) =>
      Math.max(0, Math.min(from + size, other + len) - Math.max(from, other))
    const covered =
      overlap(panel.x, panel.width, board.x, board.width) *
      overlap(panel.y, panel.height, board.y, board.height)
    if (viewport.width >= 1280) expect(covered).toBe(0)
    else expect(covered).toBeLessThan((board.width * board.height) / 2)

    const scroll = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - window.innerWidth,
      y: document.documentElement.scrollHeight - window.innerHeight,
    }))
    expect(scroll.x).toBeLessThanOrEqual(0)
    expect(scroll.y).toBeLessThanOrEqual(0)
  })
}

// QA on #41: the panel grew over the More button and its row. These are
// sizes where the panel left every one of them free before.
for (const [width, height] of [
  [390, 844],
  [412, 915],
  [414, 896],
  [768, 1024],
  [932, 430],
  [1024, 768],
  [1280, 800],
]) {
  test(`at ${width}x${height} the open panel hides none of the game buttons, and More closes it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./?engine=test')
    // Two moves each on a phone: the move list grows and pushes the
    // buttons down towards the panel.
    if (width === 390) {
      for (const [from, to, ply] of [
        ['e2', 'e4', 2],
        ['d2', 'd4', 4],
      ]) {
        await page.locator(`[data-square="${from}"]`).click()
        await page.locator(`[data-square="${to}"]`).click()
        await expect(page.getByTestId(`move-${ply}`)).toBeVisible({
          timeout: 20_000,
        })
      }
    }
    await openPanel(page)

    for (const id of ['resign', 'new-game', 'take-back', 'hint', 'more']) {
      const onTop = await page.getByTestId(`${id}-button`).evaluate((el) => {
        const box = el.getBoundingClientRect()
        return [box.top + 1, box.bottom - 1].every((y) =>
          el.contains(document.elementFromPoint(box.x + box.width / 2, y)),
        )
      })
      expect(onTop, `${id} is under the panel`).toBe(true)
    }

    await page.getByTestId('more-button').click()
    await expect(page.getByTestId('more-panel')).toHaveCount(0)
  })
}
