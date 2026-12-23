import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-28: the game controls fit a small phone, with room for more. Checked
 * at the story's four sizes with a game of 26 plies, so the move list is
 * full and scrolls inside its own area. The board's own sizes are checked
 * in board.spec.ts; this file covers the controls, the More panel and the
 * landscape layout.
 */

const SIZES = {
  narrow: { width: 320, height: 700 },
  portrait: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
  desktop: { width: 1280, height: 800 },
} as const

/** A Ruy Lopez: 26 plies, White to move next. */
const MOVES = [
  'e4',
  'e5',
  'Nf3',
  'Nc6',
  'Bb5',
  'a6',
  'Ba4',
  'Nf6',
  'O-O',
  'Be7',
  'Re1',
  'b5',
  'Bb3',
  'd6',
  'c3',
  'O-O',
  'h3',
  'Nb8',
  'd4',
  'Nbd7',
  'c4',
  'c6',
  'cxb5',
  'axb5',
  'Nc3',
  'Bb7',
]

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/**
 * Opens the page at the given size with the 26-ply game restored from
 * storage, and waits for the last move to show in the move list.
 */
async function openWithGame(
  page: Page,
  size: { width: number; height: number },
): Promise<void> {
  await page.setViewportSize(size)
  await page.goto('./?engine=test')
  await page.evaluate(
    ([moves, fen]) =>
      localStorage.setItem(
        'pawnstorm-game',
        JSON.stringify({
          version: 1,
          moves,
          fen,
          color: 'white',
          orientation: 'white',
          level: 3,
        }),
      ),
    [MOVES, START_FEN] as const,
  )
  await page.reload()
  await expect(page.getByTestId('move-26')).toBeVisible({ timeout: 20_000 })
}

/** The page's scroll overflow in each direction; zero or less means none. */
function overflow(page: Page) {
  return page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    y: document.documentElement.scrollHeight - window.innerHeight,
  }))
}

/**
 * Every control outside the board and the move list: its name, its box,
 * and how many lines its label takes. The move list scrolls inside its own
 * area, so the moves scrolled out of it are not on screen to be checked.
 */
function controls(page: Page) {
  return page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>('.app button, .app select'),
    )
      .filter(
        (el) =>
          el.offsetParent !== null &&
          el.closest('.board, .move-list-items') === null,
      )
      .map((el) => {
        const box = el.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(el)
        const lines = new Set(
          Array.from(range.getClientRects()).map((rect) =>
            Math.round(rect.top),
          ),
        ).size
        return {
          name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim(),
          testid: el.dataset.testid ?? '',
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          lines,
        }
      }),
  )
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`at ${size} (${viewport.width}x${viewport.height}) the page does not scroll and every control is on screen`, async ({
    page,
  }) => {
    await openWithGame(page, viewport)

    const scroll = await overflow(page)
    expect(scroll.x).toBeLessThanOrEqual(0)
    expect(scroll.y).toBeLessThanOrEqual(0)

    const all = await controls(page)
    expect(all.length).toBeGreaterThan(5)
    for (const control of all) {
      const label = control.testid || control.name
      expect(control.name, `${label} has no name`).not.toBe('')
      expect(control.x, `${label} is off the left edge`).toBeGreaterThanOrEqual(
        0,
      )
      expect(control.y, `${label} is off the top edge`).toBeGreaterThanOrEqual(
        0,
      )
      expect(
        control.x + control.width,
        `${label} is off the right edge`,
      ).toBeLessThanOrEqual(viewport.width)
      expect(
        control.y + control.height,
        `${label} is off the bottom edge`,
      ).toBeLessThanOrEqual(viewport.height)
      expect(
        control.width,
        `${label} is narrower than 24px`,
      ).toBeGreaterThanOrEqual(24)
      expect(
        control.height,
        `${label} is shorter than 24px`,
      ).toBeGreaterThanOrEqual(24)
      expect(control.lines, `${label} wraps onto a second line`).toBe(1)
    }
  })
}

test('the More button and the controls it leaves behind are named and disclosed', async ({
  page,
}) => {
  await openWithGame(page, SIZES.portrait)
  const more = page.getByTestId('more-button')
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('more-panel')).toHaveCount(0)
  await expect(page.getByTestId('flip-board-button')).toHaveCount(0)
  await expect(page.getByTestId('strength-select')).toHaveCount(0)

  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('group', { name: 'More controls' })).toBeVisible()
  for (const testid of [
    'flip-board-button',
    'strength-select',
    'download-pgn-button',
    'copy-pgn-button',
    'start-position-button',
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible()
  }
  await expect(page.getByLabel('Engine strength')).toHaveAttribute(
    'data-testid',
    'strength-select',
  )
})

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`the open More panel stays inside the viewport at ${size} and moves nothing else`, async ({
    page,
  }) => {
    await openWithGame(page, viewport)
    const board = page.getByTestId('board')
    const moveList = page.getByTestId('move-list')
    const boardBefore = (await board.boundingBox())!
    const listBefore = (await moveList.boundingBox())!

    await page.getByTestId('more-button').click()
    const panel = (await page.getByTestId('more-panel').boundingBox())!
    expect(panel.x).toBeGreaterThanOrEqual(0)
    expect(panel.y).toBeGreaterThanOrEqual(0)
    expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width)
    expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height)

    expect(await board.boundingBox()).toEqual(boardBefore)
    expect(await moveList.boundingBox()).toEqual(listBefore)
    const scroll = await overflow(page)
    expect(scroll.x).toBeLessThanOrEqual(0)
    expect(scroll.y).toBeLessThanOrEqual(0)
  })
}

test('Escape closes the More panel and returns focus to the More button', async ({
  page,
}) => {
  await openWithGame(page, SIZES.portrait)
  const more = page.getByTestId('more-button')
  await more.click()
  await page.getByTestId('flip-board-button').focus()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('more-panel')).toHaveCount(0)
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(more).toBeFocused()
})

test('a press outside the panel closes it and the More button takes focus back', async ({
  page,
}) => {
  await openWithGame(page, SIZES.portrait)
  const more = page.getByTestId('more-button')
  await more.click()
  // A press on the page's heading, which takes no focus of its own.
  await page.locator('h1').click()
  await expect(page.getByTestId('more-panel')).toHaveCount(0)
  await expect(more).toBeFocused()
})

test('Flip board and the engine strength work from the More panel', async ({
  page,
}) => {
  await openWithGame(page, SIZES.portrait)
  const a1 = page.locator('[data-square="a1"]')
  const before = (await a1.boundingBox())!

  await page.getByTestId('more-button').click()
  await page.getByTestId('flip-board-button').click()
  await expect
    .poll(async () => (await a1.boundingBox())!.x)
    .toBeGreaterThan(before.x + before.width)

  await page.getByTestId('strength-select').selectOption('6')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 6',
  )
  // The panel stays open while its controls are used.
  await expect(page.getByTestId('more-panel')).toBeVisible()
})

test('in landscape the controls sit beside the board, and the board is at least 280px wide', async ({
  page,
}) => {
  await openWithGame(page, SIZES.landscape)
  const board = (await page.getByTestId('board').boundingBox())!
  const resign = (await page.getByTestId('resign-button').boundingBox())!
  const more = (await page.getByTestId('more-button').boundingBox())!

  expect(board.width).toBeGreaterThanOrEqual(280)
  expect(resign.x).toBeGreaterThanOrEqual(board.x + board.width)
  expect(more.x).toBeGreaterThanOrEqual(board.x + board.width)
  // Beside, not below: the controls start within the board's height.
  expect(resign.y).toBeLessThan(board.y + board.height)
  expect((await overflow(page)).y).toBeLessThanOrEqual(0)
})

for (const [size, viewport] of [
  ['phone', SIZES.portrait],
  ['desktop', SIZES.desktop],
] as const) {
  test(`after Copy PGN, Start from position still opens at ${size} (${viewport.width}x${viewport.height})`, async ({
    page,
  }) => {
    await openWithGame(page, viewport)
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: new URL(page.url()).origin,
      })
    await page.getByTestId('more-button').click()
    await page.getByTestId('copy-pgn-button').click()
    await expect(page.getByTestId('pgn-note')).toHaveText(
      'PGN copied to the clipboard.',
    )

    // The note sits over the page but takes no press: the button under
    // it is reachable straight after the copy.
    await page.getByTestId('start-position-button').click()
    await expect(page.getByTestId('position-dialog')).toBeVisible()
    await page.keyboard.press('Escape')

    // The note clears by itself.
    await expect(page.getByTestId('pgn-note')).toHaveCount(0, {
      timeout: 10_000,
    })
  })
}
