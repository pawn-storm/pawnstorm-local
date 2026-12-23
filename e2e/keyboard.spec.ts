import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Opens the More panel (PSL-28) unless it is already open: the Flip
 * board, engine strength, PGN and Start from position controls live in it.
 */
async function openMore(page: Page): Promise<void> {
  if ((await page.getByTestId('more-panel').count()) === 0) {
    await page.getByTestId('more-button').click()
  }
}

/**
 * PSL-22: playing with the keyboard and a screen reader. The checks below
 * are the story's acceptance criteria: every control is a Tab stop in a
 * sensible order with a visible focus outline in both themes; the arrow
 * keys walk a visible cursor across the 64 squares, always up the screen
 * whichever way the board is flipped and whichever colour the player
 * holds; Enter and Space pick a piece up and put it down on a legal
 * destination, Escape drops it; the promotion picker is operable from the
 * keyboard; every square is named with its coordinate and piece and every
 * move is announced through a polite live region; and an axe scan finds
 * no serious or critical problems at game start, with the promotion
 * picker open and with the result dialog open — at desktop and phone
 * sizes, in both themes, with the board flipped.
 *
 * The tests use the scripted engine published on window.pawnstormEngine
 * before the app starts (the same pattern as e2e/sound.spec.ts), so the
 * reply move is known and the announcements can be checked word for word.
 */

/** The position a promotion is offered from: White pawn e7 promotes on e8. */
const PROMOTION_FEN = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
/** The position Ra8# mates in one: the rook slides down the open file. */
const MATE_FEN = '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1'

/**
 * Loads the page with a scripted engine that answers bestMove with the
 * given UCI moves in order, repeating the last one for extra queries.
 * The scripted engine is published on window before the app starts, so
 * the hook adopts it instead of starting a real worker.
 */
async function loadWithScriptedEngine(
  page: Page,
  replies: string[],
  search = '',
  hold = false,
) {
  await page.addInitScript(
    ([script, hold]: [string[], boolean]) => {
      const hook = window as unknown as Record<string, unknown>
      const scripted = {
        replies: [...script],
        queries: 0,
        lastMove: null as string | null,
        // When the page is loaded with hold set, the first answer waits
        // until the test releases it, so the position after the player's
        // move stands still while the test reads the player's
        // announcement (the pattern in e2e/highlights.spec.ts).
        hold,
        release: null as null | (() => void),
      }
      hook.pawnstormEngine = {
        ready: Promise.resolve(),
        bestMove: async () => {
          if (scripted.hold) {
            await new Promise<void>((resolve) => {
              scripted.release = resolve
            })
            scripted.hold = false
          } else {
            // A short pause before answering so the engine's move lands a
            // beat after the player's, like a real engine.
            await new Promise((resolve) => setTimeout(resolve, 50))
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
        setStrengthLevel: () => {},
        dispose: () => {},
      }
      hook.pawnstormScripted = scripted
    },
    [replies, hold],
  )
  await page.goto(`./${search}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )
}

/** Loads the page in the given theme, remembered before the app starts. */
async function loadInTheme(page: Page, theme: 'light' | 'dark', search = '') {
  await page.addInitScript((saved: string) => {
    localStorage.setItem('pawnstorm-theme', saved)
  }, theme)
  await loadWithScriptedEngine(page, ['e7e5'], search)
}

/** The piece on a square as the library draws it, or '' when empty. */
function pieceOn(page: Page, square: string) {
  return page.evaluate(
    (sq) =>
      document
        .querySelector(`[data-square="${sq}"] [data-piece]`)
        ?.getAttribute('data-piece') ?? '',
    square,
  )
}

/** The square the keyboard cursor names, e.g. "e2, white pawn". */
function cursorLabel(page: Page) {
  return page.getByTestId('cursor-square').getAttribute('aria-label')
}

/** The line the polite live region last announced. */
function announcement(page: Page) {
  return page.getByTestId('move-announcement').textContent()
}

/** Releases the scripted engine's held answer so it can land. */
async function releaseEngine(page: Page) {
  await page.evaluate(() => {
    const scripted = (
      window as unknown as {
        pawnstormScripted?: { release: (() => void) | null }
      }
    ).pawnstormScripted
    scripted?.release?.()
    if (scripted !== undefined) scripted.release = null
  })
}

/**
 * Presses Tab `count` times and collects the focus stops passed, each
 * with the focus outline the browser computes for it: the stop's name,
 * the outline's style and width.
 */
async function tabThrough(page: Page, count: number) {
  const stops: { stop: string; style: string; width: string }[] = []
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab')
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement
        if (el === null || el === document.body) {
          return { stop: '(none)', style: 'none', width: '0px' }
        }
        const computed = getComputedStyle(el)
        return {
          stop:
            el.getAttribute('data-testid') ??
            el.getAttribute('aria-label') ??
            el.textContent?.trim() ??
            el.tagName,
          style: computed.outlineStyle,
          width: computed.outlineWidth,
        }
      }),
    )
  }
  return stops
}

/**
 * The axe violations of serious or critical impact on the page — the
 * problems the story's scan must not report.
 */
async function seriousAxeProblems(page: Page) {
  const results = await new AxeBuilder({ page }).analyze()
  return results.violations
    .filter(
      (violation) =>
        violation.impact === 'serious' || violation.impact === 'critical',
    )
    .map((violation) => `${violation.id}: ${violation.help}`)
}

test('every control is a Tab stop in a sensible order with a visible outline', async ({
  page,
}) => {
  await loadWithScriptedEngine(page, ['e7e5'])
  // A move is played and answered so the move list carries its buttons
  // and Take back is on: the walk covers every control the story lists.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect(page.getByTestId('move-announcement')).toHaveText(
    'Engine played pawn to e5',
  )

  // The clicks above leave the browser's focus position inside the
  // board, and a blur does not move it back: the walk has to start from
  // the top of the document so every control the story lists is covered
  // from the first one. A reload does — the save carries the played
  // move across it, so the move list is still there for the walk.
  await page.reload()
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )

  // The More button stands where the panel's controls used to: the
  // panel is closed, so its controls are not in the tab order.
  const stops = await tabThrough(page, 15)
  expect(stops.map((stop) => stop.stop)).toEqual([
    'mute-toggle',
    'theme-toggle',
    'cursor-square',
    'move-1',
    'move-2',
    'first-move',
    'previous-move',
    'next-move',
    'latest-move',
    'resign-button',
    'new-game-button',
    'take-back-button',
    'hint-button',
    'more-button',
    'Source on GitHub',
  ])
  // Every stop shows a visible focus outline: the ring is drawn in the
  // theme's own ink, solid and two pixels wide.
  for (const stop of stops) {
    expect(stop.style, `${stop.stop} has no focus outline`).not.toBe('none')
    expect(parseFloat(stop.width)).toBeGreaterThan(0)
  }
})

test('the focus outline shows in the dark theme too', async ({ page }) => {
  await loadInTheme(page, 'dark')
  expect(
    await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'),
    ),
  ).toBe('dark')

  const stops = await tabThrough(page, 3)
  expect(stops.map((stop) => stop.stop)).toEqual([
    'mute-toggle',
    'theme-toggle',
    'cursor-square',
  ])
  for (const stop of stops) {
    expect(stop.style, `${stop.stop} has no focus outline`).not.toBe('none')
    expect(parseFloat(stop.width)).toBeGreaterThan(0)
  }
})

test('the arrow keys walk the cursor and stop at the edges', async ({
  page,
}) => {
  await loadWithScriptedEngine(page, ['e7e5'])

  // Three Tabs reach the board's single stop: the cursor, on the
  // screen's bottom-left square.
  await tabThrough(page, 3)
  expect(await cursorLabel(page)).toBe('a1, white rook')

  // Up walks the cursor up the screen, from a1 to the pawn on a2, and
  // the focus walks with it.
  await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('a2, white pawn')
  expect(
    await page.evaluate(() =>
      document.activeElement?.getAttribute('data-testid'),
    ),
  ).toBe('cursor-square')
  // Left from the left edge stays put.
  await page.keyboard.press('ArrowLeft')
  expect(await cursorLabel(page)).toBe('a2, white pawn')
  // Six Ups reach a8 and a seventh stays there.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('a8, black rook')
  await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('a8, black rook')
  // Rights walk the top rank across to h8.
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight')
  expect(await cursorLabel(page)).toBe('h8, black rook')
})

test('Up always moves the cursor up the screen, flipped or not', async ({
  page,
}) => {
  await loadWithScriptedEngine(page, ['e7e5'])
  await tabThrough(page, 3)

  // Walk the cursor to e5: up four screen rows, right four columns.
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  expect(await cursorLabel(page)).toBe('e5')

  // Flipping the board leaves the cursor where it is on the screen;
  // only the square under it changes — e5 becomes d4.
  await openMore(page)
  await page.getByTestId('flip-board-button').click()
  await page.getByTestId('cursor-square').focus()
  expect(await cursorLabel(page)).toBe('d4')
  // Up still moves the cursor up the screen: d4 to d3, and back down.
  await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('d3')
  await page.keyboard.press('ArrowDown')
  expect(await cursorLabel(page)).toBe('d4')
})

test('the cursor walks the same whichever colour the player holds', async ({
  page,
}) => {
  // The player holds Black: the engine opens the game as White, and the
  // board is drawn from Black's side, so the screen's bottom-left is h8.
  await loadWithScriptedEngine(page, ['e2e4'], '?color=black')
  await expect(page.getByTestId('move-announcement')).toHaveText(
    'Engine played pawn to e4',
  )

  await tabThrough(page, 3)
  expect(await cursorLabel(page)).toBe('h8, black rook')
  // Up moves the cursor up the screen — h7 — whichever colour the
  // player holds. The pawn on h7 is named with it.
  await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('h7, black pawn')
})

test('Enter picks a piece up and plays it from a legal square', async ({
  page,
}) => {
  // The engine holds its answer until the test reads the player's
  // announcement, so the check is not raced by the engine's reply
  // landing first.
  await loadWithScriptedEngine(page, ['e7e5'], '', true)
  await tabThrough(page, 3)

  // Walk the cursor from a1 to e2: up one screen row, right four.
  await page.keyboard.press('ArrowUp')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  expect(await cursorLabel(page)).toBe('e2, white pawn')
  // Enter picks the pawn up: its legal destinations are marked.
  await page.keyboard.press('Enter')
  await expect(
    page.locator('[data-square="e3"] [data-highlight="highlight-legal-move"]'),
  ).toBeAttached()
  await expect(
    page.locator('[data-square="e4"] [data-highlight="highlight-legal-move"]'),
  ).toBeAttached()
  // Up twice walks the cursor to e4; Enter puts the pawn down and
  // plays the move, announced in the player's words.
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('e4')
  await page.keyboard.press('Enter')
  expect(await pieceOn(page, 'e4')).toBe('wP')
  expect(await pieceOn(page, 'e2')).toBe('')
  expect(await announcement(page)).toBe('You played pawn to e4')
  // The engine's reply is announced in the engine's words.
  await releaseEngine(page)
  await expect(page.getByTestId('move-announcement')).toHaveText(
    'Engine played pawn to e5',
  )
})

test('Space picks a piece up and Escape drops it without playing', async ({
  page,
}) => {
  await loadWithScriptedEngine(page, ['e7e5'])
  await tabThrough(page, 3)

  // Walk the cursor from a1 to g1: right six columns.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  expect(await cursorLabel(page)).toBe('g1, white knight')
  // Space picks the knight up: its legal destinations are marked.
  await page.keyboard.press(' ')
  await expect(
    page.locator('[data-square="f3"] [data-highlight="highlight-legal-move"]'),
  ).toBeAttached()
  // Escape drops the knight without playing anything.
  await page.keyboard.press('Escape')
  await expect(
    page.locator('[data-square="f3"] [data-highlight="highlight-legal-move"]'),
  ).toHaveCount(0)
  // Walking to f3 and pressing Enter plays nothing: the drop left no
  // selection behind.
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowLeft')
  expect(await cursorLabel(page)).toBe('f3')
  await page.keyboard.press('Enter')
  expect(await pieceOn(page, 'g1')).toBe('wN')
  await expect(page.getByTestId('move-1')).toHaveCount(0)
  expect(await announcement(page)).toBe('')
})

test('the promotion picker is opened, chosen and cancelled from the keyboard', async ({
  page,
}) => {
  await loadWithScriptedEngine(
    page,
    [],
    `?fen=${encodeURIComponent(PROMOTION_FEN)}`,
  )
  await tabThrough(page, 3)

  // Walk the cursor from a1 to e7, the pawn: up six rows, right four.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  expect(await cursorLabel(page)).toBe('e7, white pawn')
  // Enter picks the pawn up, Up walks the cursor to e8, and Enter
  // offers the move to the picker instead of playing it.
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  expect(await cursorLabel(page)).toBe('e8')
  await page.keyboard.press('Enter')
  // The picker is up and the queen — the first choice — holds the
  // focus; Tab reaches the next piece.
  const dialog = page.getByRole('dialog', { name: 'Choose a piece' })
  await expect(dialog).toBeAttached()
  await expect(
    page.getByRole('button', { name: 'Promote to queen' }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: 'Promote to rook' }),
  ).toBeFocused()
  // Back to the queen and Enter chooses it: the promotion is played,
  // announced in the player's words, and the focus returns to the
  // cursor on the promotion square.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  expect(await pieceOn(page, 'e8')).toBe('wQ')
  expect(await pieceOn(page, 'e7')).toBe('')
  expect(await announcement(page)).toBe('You promoted to a queen on e8')
  await expect(page.getByTestId('cursor-square')).toBeFocused()
  expect(await cursorLabel(page)).toBe('e8, white queen')
})

test('Escape cancels a keyboard promotion and hands the focus back', async ({
  page,
}) => {
  await loadWithScriptedEngine(
    page,
    [],
    `?fen=${encodeURIComponent(PROMOTION_FEN)}`,
  )
  await tabThrough(page, 3)

  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('dialog', { name: 'Choose a piece' }),
  ).toBeAttached()

  // Escape cancels: nothing is played and the pawn stays put; the focus
  // returns to the cursor square.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await pieceOn(page, 'e7')).toBe('wP')
  expect(await pieceOn(page, 'e8')).toBe('')
  await expect(page.getByTestId('cursor-square')).toBeFocused()
})

test('an axe scan finds no serious or critical problems in three states', async ({
  page,
}) => {
  // At the start of a game, in the light theme.
  await loadInTheme(page, 'light')
  expect(await seriousAxeProblems(page), 'game start').toEqual([])
  // In the dark theme too.
  await loadInTheme(page, 'dark')
  expect(await seriousAxeProblems(page), 'game start, dark').toEqual([])

  // Mid-game with the promotion picker open: the pawn is offered to
  // the picker with the mouse, the same picker the keyboard opens.
  await loadInTheme(page, 'light', `?fen=${encodeURIComponent(PROMOTION_FEN)}`)
  await page.locator('[data-square="e7"]').click()
  await page.locator('[data-square="e8"]').click()
  await expect(
    page.getByRole('dialog', { name: 'Choose a piece' }),
  ).toBeAttached()
  expect(await seriousAxeProblems(page), 'promotion picker').toEqual([])

  // With the result dialog open: Ra8# ends the game and the dialog
  // names the win.
  await loadInTheme(page, 'light', `?fen=${encodeURIComponent(MATE_FEN)}`)
  await page.locator('[data-square="a1"]').click()
  await page.locator('[data-square="a8"]').click()
  await expect(page.getByRole('dialog', { name: 'Game result' })).toBeAttached()
  expect(await seriousAxeProblems(page), 'result dialog').toEqual([])
})

test('the axe scan is clean at the story sizes, desktop and phone', async ({
  page,
}) => {
  // The story's own sizes: desktop 1280×800 and the phone 390×844,
  // whose width is below the 400px breakpoint that hides the strength
  // control's visible label. The scans run at exactly those viewport
  // sizes rather than through a device preset — the mobile project's
  // Pixel 7 emulates 412×839, above the breakpoint, so it would never
  // see the hidden-label state — and cover the three states the
  // criterion names, so a select that loses its accessible name when
  // the label hides fails here.
  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size)

    // At the start of a game.
    await loadWithScriptedEngine(page, ['e7e5'])
    expect(await seriousAxeProblems(page), `game start ${size.width}`).toEqual(
      [],
    )

    // Mid-game with the promotion picker open.
    await loadWithScriptedEngine(
      page,
      [],
      `?fen=${encodeURIComponent(PROMOTION_FEN)}`,
    )
    await page.locator('[data-square="e7"]').click()
    await page.locator('[data-square="e8"]').click()
    await expect(
      page.getByRole('dialog', { name: 'Choose a piece' }),
    ).toBeAttached()
    expect(
      await seriousAxeProblems(page),
      `promotion picker ${size.width}`,
    ).toEqual([])

    // With the result dialog open.
    await loadWithScriptedEngine(
      page,
      [],
      `?fen=${encodeURIComponent(MATE_FEN)}`,
    )
    await page.locator('[data-square="a1"]').click()
    await page.locator('[data-square="a8"]').click()
    await expect(
      page.getByRole('dialog', { name: 'Game result' }),
    ).toBeAttached()
    expect(
      await seriousAxeProblems(page),
      `result dialog ${size.width}`,
    ).toEqual([])
  }
})

test('the cursor walks at the story sizes, desktop and phone', async ({
  page,
}) => {
  // The story's desktop and phone sizes, each with the board flipped:
  // the cursor starts on the screen's bottom-left — a1 facing White,
  // h8 facing Black — and Up walks it up the screen.
  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size)
    await loadWithScriptedEngine(page, ['e7e5'])
    await tabThrough(page, 3)
    expect(await cursorLabel(page)).toBe('a1, white rook')
    await openMore(page)
    await page.getByTestId('flip-board-button').click()
    await page.getByTestId('cursor-square').focus()
    expect(await cursorLabel(page)).toBe('h8, black rook')
    await page.keyboard.press('ArrowUp')
    expect(await cursorLabel(page)).toBe('h7, black pawn')
    // Leave no save behind: the flip above is saved, and the next
    // iteration would otherwise restore it and open the board already
    // flipped. Each iteration opens a fresh game of its own.
    await page.evaluate(() => localStorage.clear())
  }
})
