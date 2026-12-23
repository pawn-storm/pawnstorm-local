import { readFile } from 'node:fs/promises'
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
 * PSL-21: the game downloads as PGN, copies to the clipboard, and a new
 * game starts from a pasted position. The checks below are the story's
 * acceptance criteria: the Download and Copy buttons export the same PGN
 * with the seven standard tags and `*` while the game goes on, a game
 * opened from a position carries the SetUp and FEN tags with the
 * engine's opening included, the dialog starts a game from a valid FEN
 * — the engine moving first when it is Black to move — and an invalid
 * one shows an error beside the field and changes nothing, and the
 * controls work at the desktop and phone sizes the story names.
 */

const BLACK_TO_MOVE =
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

/** The tags every export carries, the Date tag checked as a pattern. */
const TAGS = [
  '[Event "Pawnstorm game"]',
  '[Site "https://pawn-storm.github.io/pawnstorm-local/"]',
  '[Round "?"]',
  '[White "?"]',
  '[Black "?"]',
]

function pieceOn(page: Page, square: string) {
  return page.evaluate(
    (sq) =>
      document
        .querySelector(`[data-square="${sq}"] [data-piece]`)
        ?.getAttribute('data-piece') ?? '',
    square,
  )
}

function pieceCount(page: Page) {
  return page.locator('[data-square] [data-piece]').count()
}

/**
 * Presses Download PGN and returns the text the saved file holds,
 * checking the file it suggests along the way.
 */
async function downloadedPgn(page: Page): Promise<string> {
  await openMore(page)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download-pgn-button').click(),
  ])
  expect(download.suggestedFilename()).toBe('pawnstorm.pgn')
  const file = await download.path()
  expect(file).not.toBeNull()
  return readFile(file!, 'utf8')
}

test('the Download button saves the game so far with the seven standard tags', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  const pgn = await downloadedPgn(page)
  for (const tag of TAGS) expect(pgn).toContain(tag)
  // The Date tag is the local date, padded: YYYY.MM.DD.
  expect(pgn).toMatch(/\[Date "\d{4}\.\d{2}\.\d{2}"\]/)
  // The game goes on: the result is the star, over no moves yet.
  expect(pgn).toContain('[Result "*"]')
  expect(pgn.trimEnd().endsWith(' *')).toBe(true)
})

test('the Copy button copies the same text the Download saves, and says so', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(page.url()).origin,
  })

  const saved = await downloadedPgn(page)
  await page.getByTestId('copy-pgn-button').click()

  // The page says the copy happened.
  await expect(page.getByTestId('pgn-note')).toHaveText(
    'PGN copied to the clipboard.',
  )
  // And the clipboard holds the very text the file holds.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(saved)
})

test('a game opened from a position is exported with the SetUp and FEN tags, the engine opening included', async ({
  page,
}) => {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(BLACK_TO_MOVE)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  // The engine has opened the game as Black: a pawn reaches e6.
  await expect.poll(() => pieceOn(page, 'e6'), { timeout: 10_000 }).toBe('bP')

  const pgn = await downloadedPgn(page)
  expect(pgn).toContain('[SetUp "1"]')
  expect(pgn).toContain(`[FEN "${BLACK_TO_MOVE}"]`)
  // The engine's first move counts in the export, on the dashed half-move.
  expect(pgn).toContain('1. ... e6')
  // The game goes on.
  expect(pgn).toContain('[Result "*"]')
})

test('the dialog starts a game from a valid FEN, the engine moving first when it is Black to move', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  await openMore(page)
  await page.getByTestId('start-position-button').click()
  await expect(page.getByTestId('position-dialog')).toBeVisible()

  await page.getByTestId('position-input').fill(BLACK_TO_MOVE)
  await page.getByTestId('position-start').click()

  // The dialog is gone and the game sits on the pasted position.
  await expect(page.getByTestId('position-dialog')).toHaveCount(0)
  // It is Black to move, so the engine moves first: a pawn reaches e6
  // and the e2 and e7 pawns stand where they did not.
  await expect.poll(() => pieceOn(page, 'e6'), { timeout: 10_000 }).toBe('bP')
  expect(await pieceOn(page, 'e2')).toBe('')
  expect(await pieceOn(page, 'e4')).toBe('wP')
  expect(await pieceOn(page, 'e7')).toBe('')
})

test('an invalid FEN shows an error beside the field and changes nothing', async ({
  page,
}) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  await openMore(page)
  await page.getByTestId('start-position-button').click()
  await page.getByTestId('position-input').fill('not a fen')
  await page.getByTestId('position-start').click()

  // The error stands beside the field and the dialog stays open.
  await expect(page.getByTestId('position-error')).toHaveText(
    'That is not a FEN the game can start from.',
  )
  await expect(page.getByTestId('position-dialog')).toBeVisible()
  // The game below is untouched: the normal start still stands.
  expect(await pieceCount(page)).toBe(32)
  expect(await pieceOn(page, 'e2')).toBe('wP')

  // An empty field is refused the same way, with its own words.
  await page.getByTestId('position-input').fill('')
  await page.getByTestId('position-start').click()
  await expect(page.getByTestId('position-error')).toHaveText(
    'Paste a FEN to start from.',
  )
  expect(await pieceCount(page)).toBe(32)
})

test('cancelling the dialog changes nothing', async ({ page }) => {
  await page.goto('./?engine=test')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  await openMore(page)
  await page.getByTestId('start-position-button').click()
  await expect(page.getByTestId('position-dialog')).toBeVisible()
  await page.getByTestId('position-cancel').click()

  await expect(page.getByTestId('position-dialog')).toHaveCount(0)
  expect(await pieceCount(page)).toBe(32)
  expect(await pieceOn(page, 'e2')).toBe('wP')
})

test('the controls work at 1280x800 and 390x844', async ({ browser }) => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport })
    await page.goto('./?engine=test')
    await expect(page.getByTestId('engine-status')).toHaveText(
      'Engine ready · level 3',
      { timeout: 20_000 },
    )
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: new URL(page.url()).origin,
      })

    // Every control is on screen and the page does not scroll.
    await openMore(page)
    for (const testid of [
      'resign-button',
      'new-game-button',
      'take-back-button',
      'hint-button',
      'download-pgn-button',
      'copy-pgn-button',
      'start-position-button',
    ]) {
      await expect(page.getByTestId(testid)).toBeVisible()
    }
    const overflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - window.innerWidth,
      y: document.documentElement.scrollHeight - window.innerHeight,
    }))
    expect(overflow.x).toBeLessThanOrEqual(0)
    expect(overflow.y).toBeLessThanOrEqual(0)

    // The two PGN buttons work at this size: the file downloads and the
    // copy lands on the clipboard with its note.
    const saved = await downloadedPgn(page)
    await openMore(page)
    await page.getByTestId('copy-pgn-button').click()
    await expect(page.getByTestId('pgn-note')).toHaveText(
      'PGN copied to the clipboard.',
    )
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      saved,
    )

    await page.close()
  }
})
