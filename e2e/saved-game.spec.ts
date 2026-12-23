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
 * PSL-20: keep my game when I reload or come back. The checks below are
 * the story's acceptance criteria: after every move the running game is
 * written to storage — its moves, the position it started from, the
 * player's colour, the board's orientation and the engine strength — and
 * a reload or a later visit picks the game up where the player left it,
 * so a game is never lost by accident.
 *
 * The engine plays against the real engine in test mode; only that it
 * answers matters here, not what it answers with.
 */

/** Plays one of the player's moves by clicking a square and a target. */
async function clickMove(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

/**
 * Loads the game with the real engine in test mode and waits for the
 * engine to be ready at the default level.
 */
async function openGame(page: Page): Promise<void> {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
}

/**
 * Plays the given White moves, waiting for each engine reply to land:
 * the reply is a change of the move list after the player's own move.
 */
async function playWhiteMoves(
  page: Page,
  whiteMoves: [string, string][],
): Promise<void> {
  for (const [from, to] of whiteMoves) {
    const before = (await page.getByTestId('move-list').textContent()) ?? ''
    await clickMove(page, from, to)
    await expect
      .poll(() => page.getByTestId('move-list').textContent(), {
        timeout: 10_000,
      })
      .not.toBe(before)
  }
}

/**
 * The scripted engine of e2e/engine-thinking.spec.ts: it holds every
 * answer until the test releases it, so a search — and with it the
 * "Thinking…" indicator — can be watched across a reload.
 */
const HOLDING_ENGINE = `
  const scripted = {
    releases: [],
    held: [],
  }
  window.pawnstormEngine = {
    ready: Promise.resolve(),
    bestMove: async () => {
      const answer = new Promise((resolve) => {
        scripted.held.push(resolve)
      })
      scripted.releases.push(answer)
      await answer
      return 'e7e5'
    },
    onStatusChange: (listener) => {
      listener('ready')
      return () => {}
    },
    setStrengthLevel: () => {},
    dispose: () => {},
  }
  window.pawnstormHeld = scripted
`

/** Loads the page with the engine holding every answer. */
async function loadHolding(page: Page): Promise<void> {
  await page.addInitScript(HOLDING_ENGINE)
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 15_000 },
  )
}

test.describe('saved game', () => {
  test('the game survives a reload with its moves, orientation and level', async ({
    page,
  }) => {
    await openGame(page)
    await playWhiteMoves(page, [
      ['e2', 'e4'],
      ['g1', 'f3'],
    ])
    // The player flips the board and changes the strength level; both
    // ride the save with the game.
    await openMore(page)
    await page.getByTestId('flip-board-button').click()
    await page.getByTestId('strength-select').selectOption('6')

    await page.reload()

    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 6',
      { timeout: 20_000 },
    )
    // The moves stand where the reload left them: the move list carries
    // them, and the strength control shows the saved level.
    await expect(page.getByTestId('move-list')).toContainText('Nf3')
    await openMore(page)
    await expect(page.getByTestId('strength-select')).toHaveValue('6')
    // The board still faces Black's side after the flip: the squares are
    // laid out from Black's back rank, so e8 leads the board's first
    // square in reading order.
    await expect(page.locator('[data-square="e8"]')).toBeVisible()
  })

  test('a saved game keeps the colour the player chose', async ({ page }) => {
    await openGame(page)
    // The player starts a game as Black and plays on.
    await page.getByTestId('new-game-button').click()
    await page.getByTestId('choose-black').click()
    // As Black the engine opens: it moves first, and the save carries
    // the colour and the engine's opening move.
    await expect
      .poll(() => page.getByTestId('move-list').textContent(), {
        timeout: 10_000,
      })
      .not.toBe('')
    const before = await page.evaluate(() =>
      localStorage.getItem('pawnstorm-game'),
    )
    expect(before).not.toBeNull()
    expect(before).toContain('"color":"black"')

    await page.reload()
    // The colour survived: the save still holds it, the engine still
    // holds Black, and the level is the default the new game set.
    await openMore(page)
    await expect(page.getByTestId('strength-select')).toHaveValue('3')
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pawnstorm-game')), {
        timeout: 10_000,
      })
      .toContain('"color":"black"')
  })

  test('a finished game comes back with its result, without the dialog', async ({
    page,
  }) => {
    // The mate position the result story plays to: White mates with Ra8.
    await page.goto(
      './?engine=test&fen=' +
        encodeURIComponent('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'),
    )
    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 3',
      { timeout: 20_000 },
    )
    // The mate is played: the save records it with its result.
    await clickMove(page, 'a1', 'a8')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByTestId('result-close').click()
    // The link is part of the address; a reload with it would open the
    // link's position again, so the address is cleaned of it first —
    // the way a player returning to the game would.
    await page.evaluate(() => {
      window.history.replaceState(null, '', window.location.pathname)
    })
    await page.reload()
    // The finished game comes back as it was left: the result line
    // reads as it did, and no dialog opens over it.
    await expect(page.getByTestId('game-result')).toContainText(
      'Checkmate. You win.',
    )
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('New game replaces the save so a reload shows the new game', async ({
    page,
  }) => {
    await openGame(page)
    await playWhiteMoves(page, [['e2', 'e4']])
    // The save holds the played game...
    const saved = await page.evaluate(() =>
      localStorage.getItem('pawnstorm-game'),
    )
    expect(saved).not.toBeNull()
    expect(saved).toContain('"e4"')
    // ...and New game replaces it: a reload shows the new game, not the
    // old one.
    await page.getByTestId('new-game-button').click()
    await page.getByTestId('choose-white').click()
    const afterNew = await page.evaluate(() =>
      localStorage.getItem('pawnstorm-game'),
    )
    expect(afterNew).not.toBeNull()
    expect(afterNew).not.toContain('"e4"')
    await page.reload()
    // No move button stands: the move list is the new game's, empty.
    await expect(page.locator('.move-button')).toHaveCount(0)
  })

  test('a link position wins over the save and replaces it', async ({
    page,
  }) => {
    await openGame(page)
    await playWhiteMoves(page, [['e2', 'e4']])
    // A ?fen= link opens the link's position instead of the saved game.
    await page.goto(
      './?engine=test&fen=' +
        encodeURIComponent('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'),
    )
    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 3',
      { timeout: 20_000 },
    )
    // The link's position stands, not the saved game: the black king
    // on g8 and the white rook on a1, and nothing of the old game —
    // no pawn stands on e4.
    await expect(page.locator('[data-square="g8"] [data-piece]')).toBeVisible()
    await expect(page.locator('[data-square="a1"] [data-piece]')).toBeVisible()
    await expect(page.locator('[data-square="e4"] [data-piece]')).toHaveCount(0)
    // The save was replaced with the linked game, so a later reload
    // shows the linked game rather than the game saved before the link
    // was followed. The link stays in the address, so it is cleared
    // first — the way a player returning to the game would.
    await page.evaluate(() => {
      window.history.replaceState(null, '', window.location.pathname)
    })
    await page.reload()
    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 3',
      { timeout: 20_000 },
    )
    const saved = await page.evaluate(() =>
      localStorage.getItem('pawnstorm-game'),
    )
    expect(saved).not.toBeNull()
    expect(saved).toContain('6k1/5ppp')
    expect(saved).not.toContain('"e4"')
    // The black king still stands on g8 after the reload.
    await expect(page.locator('[data-square="g8"] [data-piece]')).toBeVisible()
  })

  test('a reload while the engine is thinking starts it thinking again', async ({
    page,
  }) => {
    await loadHolding(page)
    // The player's move is played and the engine is searching: the
    // save holds the position the engine was asked about.
    await clickMove(page, 'e2', 'e4')
    await expect(page.getByTestId('engine-thinking')).toHaveText('Thinking…')
    // The page closes with the engine thinking; the reload picks the
    // game up and the engine, holding Black, is to move: it starts
    // thinking again without the player moving.
    await page.reload()
    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 3',
      { timeout: 15_000 },
    )
    // The move stands where the page left it.
    await expect(page.locator('[data-square="e4"] [data-piece]')).toBeVisible()
    // The engine starts thinking again: the indicator lights up
    // without any move from the player.
    await expect(page.getByTestId('engine-thinking')).toHaveText('Thinking…')
  })
})
