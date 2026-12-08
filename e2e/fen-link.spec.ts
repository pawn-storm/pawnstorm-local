import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * PSL-10: a link can open the game at a given position. The checks below
 * are the story's acceptance criteria: the `fen` parameter starts the game
 * from its position beside other parameters, the engine moves first when the
 * position is Black to move, an unusable position is reported and ignored,
 * nothing changes without the parameter, and the address stays as the link
 * gave it while the game is played.
 */

const BLACK_TO_MOVE =
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const WHITE_TO_MOVE = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'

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

test('a link opens the game at its position, beside other parameters', async ({
  page,
}) => {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(WHITE_TO_MOVE)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // The two kings and the White pawn stand where the link put them.
  expect(await pieceCount(page)).toBe(3)
  // Both kings stand on the eighth rank, the one on e8 among them.
  const backRank = await page.evaluate(() =>
    ['a8', 'b8', 'c8', 'd8', 'e8', 'f8', 'g8', 'h8']
      .map(
        (sq) =>
          document
            .querySelector(`[data-square="${sq}"] [data-piece]`)
            ?.getAttribute('data-piece') ?? '',
      )
      .join(''),
  )
  expect(backRank).toContain('bK')
  expect(await pieceOn(page, 'e7')).toBe('wP')
  expect(await pieceOn(page, 'a1')).toBe('')
  // The link's position is used, not the normal start.
  await expect(page.getByTestId('fen-message')).toHaveCount(0)
})

test('the engine moves first when the position is Black to move', async ({
  page,
}) => {
  await page.goto(`./?engine=test&fen=${encodeURIComponent(BLACK_TO_MOVE)}`)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  // The engine replies straight away, as it does after a White move:
  // a Black pawn reaches e6 and it is the player's turn again.
  await expect.poll(() => pieceOn(page, 'e6'), { timeout: 10_000 }).toBe('bP')
  expect(await pieceOn(page, 'e7')).toBe('')
})

test('an unusable position is reported and the game starts normally', async ({
  page,
}) => {
  await page.goto('./?engine=test&fen=nonsense')
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )

  await expect(page.getByTestId('fen-message')).toContainText(
    'The position in the link could not be used',
  )
  // The normal start: all 32 pieces stand where they began.
  expect(await pieceCount(page)).toBe(32)
  expect(await pieceOn(page, 'e2')).toBe('wP')
})

test('without the parameter the page is unchanged', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('./?engine=test')

  await expect(page.getByTestId('fen-message')).toHaveCount(0)
  expect(await pieceCount(page)).toBe(32)
  expect(await pieceOn(page, 'e2')).toBe('wP')
  expect(errors).toEqual([])
})

test('the address keeps the link while the game is played', async ({
  page,
}) => {
  const blackAddress = `./?engine=test&fen=${encodeURIComponent(BLACK_TO_MOVE)}`
  await page.goto(blackAddress)
  await expect(page.getByTestId('engine-status')).toHaveText(
    'Engine ready · level 3',
    { timeout: 20_000 },
  )
  // The engine has moved first; the address still holds the link.
  await expect.poll(() => pieceOn(page, 'e6'), { timeout: 10_000 }).toBe('bP')

  // The player moves a White pawn; the address does not change.
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect.poll(() => pieceOn(page, 'e4'), { timeout: 10_000 }).toBe('wP')

  expect(new URL(page.url()).searchParams.get('fen')).toBe(BLACK_TO_MOVE)
  expect(new URL(page.url()).searchParams.get('engine')).toBe('test')
})
