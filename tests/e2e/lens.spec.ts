import { expect, test, type Page } from "@playwright/test";
import fixture from "./campus.fixture.json" with { type: "json" };

const stop = (n: number, building: string, title: string) => ({ n, itemId: `i${n}`, building, title, date: `2026-0${n}-01` });
const campus = {
  ...fixture,
  trails: { proj: [stop(1, "library", "Star A"), stop(2, "lecture_hall", "Video B"), stop(3, "library", "Star C")] },
  paLines: [{ building: "library", text: "The Library reports 212 stars." }],
};
type G = { __game: { setState: (s: object) => void; scene: { getObjectByName: (n: string) => { count: number } | undefined } } };

async function ready(page: Page) {
  await page.route("**/api/campus*", (r) => r.fulfill({ json: campus }));
  await page.goto("/");
  await page.waitForFunction(() => (window as unknown as { __game?: unknown }).__game !== undefined);
}

test("a trail draws dotted lines and numbered markers; a lens updates the strip and the line under the title", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => (window as unknown as G).__game.setState({ trail: "proj" }));
  await expect(page.locator("[data-trail-marker]")).toHaveCount(3);
  await expect(page.locator("[data-trail-group=library] [data-trail-marker]")).toHaveText(["1", "3"]);
  expect(await page.evaluate(() => (window as unknown as G).__game.scene.getObjectByName("trail-dots")?.count ?? 0)).toBeGreaterThan(10);

  await page.getByRole("group", { name: "Lens" }).getByRole("button", { name: "Time" }).click();
  await expect(page.getByText("Lens: through January")).toBeVisible();
  await page.getByRole("button", { name: "Play the year" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "December" }).click();
  await expect(page.getByRole("list", { name: "Campus stats" }).getByRole("button", { name: /^212 starred/ })).toBeVisible();
});
