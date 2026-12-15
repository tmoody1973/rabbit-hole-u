import { expect, test, type Page } from "@playwright/test";
import campus from "./campus.fixture.json" with { type: "json" };

type Observed = { selected: string | null; models: Record<string, boolean> };
const observe = (page: Page) => page.evaluate(() => (window as unknown as { __game: { observe: () => Observed } }).__game.observe());

async function ready(page: Page) {
  await page.route("**/api/campus*", (r) => r.fulfill({ json: campus }));
  await page.goto("/");
  await page.waitForFunction(() => (window as unknown as { __game?: { observe: () => Observed } }).__game?.observe().models.library === true);
}
const card = (page: Page) => page.locator("[data-tour-card]:visible");

test("status strip shows the six counts, and a stat opens its building", async ({ page }) => {
  await ready(page);
  const strip = page.getByRole("list", { name: "Campus stats" });
  for (const [n, noun] of [["14", "shipped"], ["212", "starred"], ["38", "lectures"], ["57", "episodes"], ["6", "wins"], ["9", "courses"]])
    await expect(strip.getByRole("button", { name: new RegExp(`^${n} ${noun}`) })).toBeVisible();
  await strip.getByRole("button", { name: /starred/ }).click();
  expect((await observe(page)).selected).toBe("library");
  // the visited check is on the label right after
  await expect(page.locator("[data-badge=library] [data-visited]")).toBeVisible();
  await expect(page.locator("[data-wins]")).toHaveText("6 wins");
});

test("a fresh visitor finishes the tour using only the card", async ({ page }) => {
  test.setTimeout(240_000);
  await ready(page);
  for (let i = 1; i <= 6; i++) {
    await expect(card(page)).toContainText(`${i - 1} of 6 buildings visited`);
    await card(page).getByRole("button", { name: "Walk there with Tabs" }).click();
    await expect(card(page)).toContainText(i === 6 ? "Tour complete" : `${i} of 6 buildings visited`, { timeout: 60_000 });
  }
  await expect(card(page).getByRole("button", { name: "Get your transcript" })).toBeVisible();
});

test("the guided tour runs by itself in about 90 seconds and Stop ends it", async ({ page }) => {
  test.setTimeout(150_000);
  await ready(page);
  const toggle = card(page).locator("[data-tour-toggle]");
  const t0 = Date.now();
  await toggle.click();
  await expect(toggle).toHaveText("Stop the tour");
  await expect(card(page)).toContainText("Touring the campus");
  // The tour must show something: each stop opens its panel (select() alone would also mark it visited).
  await expect(page.getByRole("dialog").first()).toBeVisible({ timeout: 10_000 });
  await expect(toggle).toHaveText("Play the 90-second tour", { timeout: 110_000 });
  const secs = (Date.now() - t0) / 1000;
  expect(secs).toBeGreaterThanOrEqual(80);
  expect(secs).toBeLessThanOrEqual(100);
  await expect(card(page)).toContainText("Tour complete");

  await toggle.click();
  await expect(toggle).toHaveText("Stop the tour");
  await toggle.click();
  await expect(toggle).toHaveText("Play the 90-second tour");
});
