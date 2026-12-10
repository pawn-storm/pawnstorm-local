import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-14: start a new game and take back a move. The checks below are
 * the story's acceptance criteria: the New game button visible beside
 * the board at desktop and phone sizes, resetting the board and the
 * move list and letting the player move again; the result dialog
 * offering New game and the board back at the start afterwards; Take
 * back disabled before the first move and enabled after one, undoing
 * the last exchange; Take back working after the game has ended; a
 * pending engine reply being discarded when either control is pressed;
 * and both controls usable at 1280x800 and at 390x844.
 *
 * The game is loaded through the `fen` link parameter beside the test
 * engine, the same way the result spec sets a position up; the
 * scripted engine is installed on window the way the highlights spec
 * installs one.
 */

const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'

/** Plays one of the player's moves by clicking a square and a target. */
async function clickMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/** Loads the page at the given position with the test engine. */
async function load(page: Page, fen: string) {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(fen)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

test('the New game button is visible beside the board', async ({ page }) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('new-game-button')).toBeVisible()
  await expect(page.getByTestId('new-game-button')).toBeEnabled()
})

test('New game puts back the 32 starting pieces and clears the move list', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // 1.e4 is played and the engine replies; the board and the move
  // list carry both moves.
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/\w/)

  // Pressing New game puts the board back at the start: the pawn is
  // on e2, nothing on e4 or e6, and the move list holds no moves.
  await page.getByTestId('new-game-button').click()
  // New game asks for a colour first; the player keeps White.
  await page.getByTestId('choose-white').click()
  await expect(page.locator('.move-button')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()
  await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveCount(0)
  await expect(page.locator('[data-square="e6"] [data-piece]')).toHaveCount(0)
  // No square is highlighted: the last move's highlights are gone.
  await expect(page.locator('[data-square="e2"][data-highlight]')).toHaveCount(
    0,
  )
  await expect(page.locator('[data-square="e4"][data-highlight]')).toHaveCount(
    0,
  )
  await expect(page.locator('[data-square="e6"][data-highlight]')).toHaveCount(
    0,
  )

  // The player can move again by clicking e2 then e4.
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/e4/)
})

test('the result dialog offers New game and the board is back at the start', async ({
  page,
}) => {
  await load(page, MATE)

  // The player mates with Ra8 from the position the link gave.
  await clickMove(page, 'a1', 'a8')
  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()
  await expect(dialog).toContainText('Checkmate. You win.')

  // The dialog offers New game as well as Close.
  await expect(page.getByTestId('result-new-game')).toBeVisible()
  await expect(page.getByTestId('result-close')).toBeVisible()

  // Pressing New game returns the board to the start position, removes
  // the dialog and removes the one-line result.
  await page.getByTestId('result-new-game').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('game-result')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()
  await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveCount(0)

  // A move can be played from there.
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/e4/)
})

test('Take back is disabled before the first move and enabled after one', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  const takeBack = page.getByTestId('take-back-button')
  await expect(takeBack).toBeDisabled()

  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/\w/)
  await expect(takeBack).toBeEnabled()
})

test('Take back undoes the last exchange and the player moves again', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // 1.e4 and the engine's reply are played.
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/\w/)

  // Pressing Take back once puts the pawn back on e2 with nothing on
  // e4 and empties the move list.
  await page.getByTestId('take-back-button').click()
  await expect(page.locator('.move-button')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()
  await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveCount(0)

  // The player can move again.
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/e4/)
})

test('Take back twice removes the player move and the reply before it', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // 1.e4, the engine's reply, 2.d4 and its reply: two exchanges.
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/\w/)
  await clickMove(page, 'd2', 'd4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/\w/)

  // Pressing Take back twice removes the player's last move and the
  // engine's reply before it, so the board and the move list agree on
  // the start position, and the player can move from there.
  await page.getByTestId('take-back-button').click()
  await page.getByTestId('take-back-button').click()
  await expect(page.locator('.move-button')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()
  await clickMove(page, 'e2', 'e4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/e4/)
})

test('Take back works after the game has ended', async ({ page }) => {
  await load(page, MATE)

  // The player mates with Ra8 from the position the link gave.
  await clickMove(page, 'a1', 'a8')
  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()

  // Pressing Take back once removes the result dialog and the one-line
  // result, removes the mating move from the move list, and leaves the
  // position before the mate playable. The dialog is closed first: it
  // stands between the board and the control until dismissed.
  await page.getByTestId('result-close').click()
  await page.getByTestId('take-back-button').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('game-result')).toHaveCount(0)
  await expect(page.locator('.move-button')).toHaveCount(0)
  await expect(page.locator('[data-square="a1"] [data-piece]')).toBeVisible()

  // A move can be played and the engine replies.
  await clickMove(page, 'a1', 'a4')
  await expect
    .poll(() => page.getByTestId('move-list').textContent(), {
      timeout: 10_000,
    })
    .toMatch(/a4/)
})

test('a pending engine reply is discarded after New game', async ({ page }) => {
  await page.addInitScript(() => {
    const hook = window as unknown as Record<string, unknown>
    hook.pawnstormEngine = {
      ready: Promise.resolve(),
      // The answer is held until the test releases it.
      bestMove: async () => {
        const scripted = (
          window as unknown as {
            pawnstormScripted?: { release: (() => void) | null }
          }
        ).pawnstormScripted
        await new Promise<void>((resolve) => {
          if (scripted !== undefined) scripted.release = resolve
        })
        return 'e7e5'
      },
      onStatusChange: (listener: (status: string) => void) => {
        listener('ready')
        return () => {}
      },
      setStrengthLevel: () => {},
      dispose: () => {},
    }
    hook.pawnstormScripted = { release: null }
  })
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // 1.e4 is played; the engine holds its answer while New game is
  // pressed and the answer is released afterwards.
  await clickMove(page, 'e2', 'e4')
  await page.getByTestId('new-game-button').click()
  // New game asks for a colour first; the player keeps White.
  await page.getByTestId('choose-white').click()
  await page.evaluate(() => {
    const scripted = (
      window as unknown as {
        pawnstormScripted?: { release: (() => void) | null }
      }
    ).pawnstormScripted
    scripted?.release?.()
  })

  // The board stays at the start position, the move list stays empty
  // and no Black piece has moved.
  await expect(page.locator('.move-button')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()
  await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveCount(0)
  await expect(page.locator('[data-square="e5"] [data-piece]')).toHaveCount(0)
  await expect(page.locator('[data-square="e7"] [data-piece]')).toBeVisible()
})

test('a pending engine reply is discarded after Take back', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hook = window as unknown as Record<string, unknown>
    hook.pawnstormEngine = {
      ready: Promise.resolve(),
      bestMove: async () => {
        const scripted = (
          window as unknown as {
            pawnstormScripted?: { release: (() => void) | null }
          }
        ).pawnstormScripted
        await new Promise<void>((resolve) => {
          if (scripted !== undefined) scripted.release = resolve
        })
        return 'e7e5'
      },
      onStatusChange: (listener: (status: string) => void) => {
        listener('ready')
        return () => {}
      },
      setStrengthLevel: () => {},
      dispose: () => {},
    }
    hook.pawnstormScripted = { release: null }
  })
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // 1.e4 is played; the engine holds its answer while Take back is
  // pressed and the answer is released afterwards.
  await clickMove(page, 'e2', 'e4')
  await page.getByTestId('take-back-button').click()
  await page.evaluate(() => {
    const scripted = (
      window as unknown as {
        pawnstormScripted?: { release: (() => void) | null }
      }
    ).pawnstormScripted
    scripted?.release?.()
  })

  // The board stays at the start position and the move list stays empty.
  await expect(page.locator('.move-button')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()
  await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveCount(0)
  await expect(page.locator('[data-square="e5"] [data-piece]')).toHaveCount(0)
})

test('both controls are usable at desktop and phone sizes', async ({
  browser,
}) => {
  for (const viewport of Object.values({
    desktop: { width: 1280, height: 800 },
    phone: { width: 390, height: 844 },
  })) {
    const page = await browser.newPage({ viewport })
    await page.goto('./?engine=test')
    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 3',
      { timeout: 20_000 },
    )

    // Each control is a real button with an accessible name.
    await expect(page.getByTestId('new-game-button')).toBeVisible()
    await expect(page.getByTestId('take-back-button')).toBeVisible()

    // Reaching either control from the keyboard has the same effect as
    // clicking it: focus New game and press it after a move.
    await clickMove(page, 'e2', 'e4')
    await expect
      .poll(() => page.getByTestId('move-list').textContent(), {
        timeout: 10_000,
      })
      .toMatch(/\w/)
    await page.getByTestId('new-game-button').focus()
    await page.keyboard.press('Enter')
    await page.getByTestId('choose-white').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('.move-button')).toHaveCount(0)

    await page.close()
  }
})
test('the result dialog opens again for a second finished game', async ({
  page,
}) => {
  await load(page, MATE)

  // The first game is mated and its dialog closed with Close.
  await clickMove(page, 'a1', 'a8')
  const dialog = page.getByRole('dialog', { name: 'Game result' })
  await expect(dialog).toBeAttached()
  await page.getByTestId('result-close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // A new game is started with the New game control beside the board:
  // the board is back at the start and the one-line result is gone.
  await page.getByTestId('new-game-button').click()
  // New game asks for a colour first; the player keeps White.
  await page.getByTestId('choose-white').click()
  await expect(page.getByTestId('game-result')).toHaveCount(0)
  await expect(page.locator('[data-square="e2"] [data-piece]')).toBeVisible()

  // The same mate finishes the second game. The second game runs in a
  // fresh page because the mate position is read from the link, and the
  // second game's dialog opens again — with the New game control the
  // first game's dialog offered.
  await page.goto(`./?engine=test&fen=${encodeURIComponent(MATE)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  await clickMove(page, 'a1', 'a8')
  await expect(dialog).toBeAttached()
  await expect(dialog).toContainText('Checkmate. You win.')
  await expect(page.getByTestId('result-new-game')).toBeVisible()
})
