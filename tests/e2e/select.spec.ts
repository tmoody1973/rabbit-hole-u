import { expect, test, type Page } from "@playwright/test";

interface Game {
  observe: () => { selected: string | null; camera: { flying: boolean; target: number[]; offsetPx: number[] } };
  screenBox: (id: string) => { left: number; top: number; right: number; bottom: number } | null;
}
declare global { interface Window { __game: Game } }

async function ready(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => window.__game?.screenBox("library") != null);
}

async function tabToLibrary(page: Page) {
  const lib = page.getByRole("button", { name: "Library" });
  for (let i = 0; i < 10 && !(await lib.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(lib).toBeFocused();
}

test("Tab to the Library, Enter opens it; the card is quick and never covers the building", async ({ page }) => {
  await ready(page);
  await tabToLibrary(page);
  const card = page.locator("[data-hover-card=library]");
  await expect(card).toBeVisible({ timeout: 150 });
  const box = (await card.boundingBox())!;
  const b = await page.evaluate(() => window.__game.screenBox("library")!);
  const overlap = box.x < b.right && box.x + box.width > b.left && box.y < b.bottom && box.y + box.height > b.top;
  expect(overlap).toBe(false);

  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Library" })).toHaveAttribute("aria-expanded", "true");
  expect((await page.evaluate(() => window.__game.observe())).selected).toBe("library");
});

test("reduced motion: the camera cuts to the building in one frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ready(page);
  await tabToLibrary(page);
  await page.keyboard.press("Enter");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  const cam = (await page.evaluate(() => window.__game.observe())).camera;
  expect(cam.flying).toBe(false);
  expect(cam.target[0]).toBeCloseTo(0, 1);
  expect(cam.target[2]).toBeCloseTo(-19, 1);
  expect(cam.offsetPx[0]).toBeLessThan(0);
});
