import { expect as baseExpect, test, type Page } from "@playwright/test";
// A software-GL page on a busy host needs patience; the assertions are still exact.
const expect = baseExpect.configure({ timeout: 45_000 });
import fixture from "./campus.fixture.json" with { type: "json" };

const stop = (n: number, building: string, title: string) => ({ n, itemId: `i${n}`, building, title, date: `2026-0${n}-01` });
const campus = {
  ...fixture,
  trails: {
    proj: [stop(1, "library", "Star A"), stop(2, "lecture_hall", "Video B"), stop(3, "library", "Star C")],
    other: [stop(1, "station", "Episode D"), stop(2, "registrar", "Book E")],
  },
  paLines: [{ building: "library", text: "The Library reports 212 stars." }],
};
type G = { __game: { setState: (s: object) => void; scene: { getObjectByName: (n: string) => { count: number } | undefined } } };

async function ready(page: Page) {
  await page.route("**/api/campus*", (r) => r.fulfill({ json: campus }));
  await page.goto("/");
  await page.waitForFunction(() => (window as unknown as { __game?: unknown }).__game !== undefined);
  await expect(page.getByRole("button", { name: "212 starred" })).toBeVisible(); // the campus has loaded
}

test("a trail draws dotted lines and numbered markers; a lens updates the strip and the line under the title", async ({ page }) => {
  test.setTimeout(240_000);
  await ready(page);
  await page.evaluate(() => (window as unknown as G).__game.setState({ trail: "proj" }));
  await expect(page.locator("[data-trail-marker]")).toHaveCount(3);
  await expect(page.locator("[data-trail-group=library] [data-trail-marker]")).toHaveText(["1", "3"]);
  // Placed and shown, not just in the DOM (the camera is still, so only the projector can have positioned them).
  await expect(page.locator("[data-trail-group=library]")).toBeVisible();
  await expect(page.locator("[data-trail-group=lecture_hall]")).toBeVisible();
  // Hide, show again with the camera still, then switch straight to another project.
  await page.evaluate(() => (window as unknown as G).__game.setState({ trail: null }));
  await expect(page.locator("[data-trail-marker]")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as G).__game.setState({ trail: "proj" }));
  await expect(page.locator("[data-trail-group=library]")).toBeVisible();
  await page.evaluate(() => (window as unknown as G).__game.setState({ trail: "other" }));
  await expect(page.locator("[data-trail-group=station]")).toBeVisible();
  await expect(page.locator("[data-trail-group=registrar]")).toBeVisible();
  await expect(page.locator("[data-trail-group=library]")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as G).__game.setState({ trail: "proj" }));
  expect(await page.evaluate(() => (window as unknown as G).__game.scene.getObjectByName("trail-dots")?.count ?? 0)).toBeGreaterThan(10);

  await page.getByRole("group", { name: "Lens" }).getByRole("button", { name: "Time" }).click();
  await expect(page.getByText("Lens: through January")).toBeVisible();
  // Play the year steps a month every 1.5 s from where it is (January) and stops at December.
  await page.getByRole("button", { name: "Play the year" }).click();
  await expect(page.getByText("Lens: through February")).toBeVisible();
  await expect(page.getByText("Lens: through December")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Play the year" })).toBeVisible(); // back from "Pause": it stopped
  await expect(page.getByRole("list", { name: "Campus stats" }).getByRole("button", { name: /^212 starred/ })).toBeVisible();
});
