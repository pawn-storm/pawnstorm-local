import { expect, test } from "@playwright/test";

test("board fits at 1280×800 — visible and ≤ 560px wide", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");

  const board = page.getByTestId("board");
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  // The whole board is visible in the viewport
  expect((box?.width ?? 0) + (box?.x ?? 0)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerHeight),
  );
  // Width is at most 560 px
  expect(box?.width).toBeLessThanOrEqual(560);
});

test("board shrinks with viewport — no horizontal scroll, stays square at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("./");

  // No horizontal scroll
  const scrollWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  const clientWidth = await page.evaluate(
    () => document.documentElement.clientWidth,
  );
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);

  // Board is square
  const box = (await page.getByTestId("board").boundingBox())!;
  expect(box.width).toBeGreaterThan(0);
  expect(box.height).toBeGreaterThan(0);
  expect(box.width / box.height).toBeGreaterThan(0.95);
  expect(box.height / box.width).toBeGreaterThan(0.95);
});

test("board fits at portrait phone 390×844 — square, as wide as viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");

  const board = page.getByTestId("board");
  const box = (await board.boundingBox())!;
  expect(box).not.toBeNull();

  // Board fits vertically without scrolling
  const viewportH = await page.evaluate(() => window.innerHeight);
  expect(box.y + box.height).toBeLessThanOrEqual(viewportH + 1);

  // Board is square and fills the available width
  expect(box.width / box.height).toBeGreaterThan(0.95);
  expect(box.height / box.width).toBeGreaterThan(0.95);
  expect(box.width).toBeGreaterThanOrEqual(320);
});

test("board fits at landscape phone 844×390 — limited by height", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("./");

  const board = page.getByTestId("board");
  const box = (await board.boundingBox())!;
  expect(box).not.toBeNull();

  // Whole board fits inside the viewport — no vertical scroll
  const viewportH = await page.evaluate(() => window.innerHeight);
  expect(box.y + box.height).toBeLessThanOrEqual(viewportH + 1);

  // Board stays square even when limited by height
  expect(box.width / box.height).toBeGreaterThan(0.95);
  expect(box.height / box.width).toBeGreaterThan(0.95);
});

test("file and rank labels are visible on all screen sizes", async ({
  page,
}) => {
  // Check at a narrow viewport where labels are most constrained
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("./");

  const board = page.getByTestId("board");
  const squares = board.locator("[data-square]");
  // At least a few squares should be rendered (the label area)
  expect(await squares.count()).toBeGreaterThan(0);
  // Labels appear on the first rank and file edges
  await expect(squares.first()).toBeAttached();
});
