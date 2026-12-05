import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const { version } = JSON.parse(readFileSync("package.json", "utf-8")) as {
  version: string;
};

test(
  "home page shows the board in the starting position",
  { tag: "@smoke" },
  async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("./");

    await expect(
      page.getByRole("heading", { name: "Pawnstorm" }),
    ).toBeVisible();
    const board = page.getByTestId("board");
    await expect(board.locator("[data-square]")).toHaveCount(64);
    await expect(board.locator("[data-piece]")).toHaveCount(32);
    await expect(page.getByTestId("app-version")).toHaveText(`v${version}`);
    expect(errors).toEqual([]);

    // PSL-1: board fits at 1280×800 — visible and ≤ 560px wide
    const box = await board.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(560);
    expect(box!.height).toBeLessThanOrEqual(box!.width + 1); // square-ish
    // Fully visible in viewport
    expect(box!.x + box!.width).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    );
    expect(box!.y + box!.height).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerHeight),
    );
  },
);
