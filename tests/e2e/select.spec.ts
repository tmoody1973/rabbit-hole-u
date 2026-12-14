import { expect, test, type Page } from "@playwright/test";

interface Game {
  observe: () => {
    selected: string | null;
    models: Record<string, boolean>;
    camera: { flying: boolean; target: number[]; offsetPx: number[]; fov: number; homes: number };
  };
  setState: (s: { flyTo?: string; selected?: string | null }) => void;
  screenBox: (id: string) => { left: number; top: number; right: number; bottom: number } | null;
}
declare global { interface Window { __game: Game } }

async function ready(page: Page) {
  await page.goto("/");
  // The loaded model, not the stand-in box (which has a screen box too), so geometry checks never race the swap.
  await page.waitForFunction(() => window.__game?.observe().models.library === true && window.__game.screenBox("library") != null);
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
  // U3: the card is gone once a panel is open.
  await expect(card).toBeHidden();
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
  // Panel footprint: min(544, 1280 - 24) + 12 = 556 px, so the picture slides half of it left.
  expect(cam.offsetPx[0]).toBeCloseTo(-(544 + 12) / 2, 0);
  expect(cam.offsetPx[1]).toBe(0);
});

const settle = (page: Page) => page.waitForFunction(() => !window.__game.observe().camera.flying);

test("a stale FlyTo is not replayed: selecting and closing another building returns to the default view", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ready(page);
  const home = (await page.evaluate(() => window.__game.observe())).camera.target;
  await page.evaluate(() => window.__game.setState({ flyTo: "library" }));
  await settle(page);
  expect((await page.evaluate(() => window.__game.observe())).camera.target[2]).toBeCloseTo(-19, 1);
  await page.evaluate(() => window.__game.setState({ selected: "workshop" }));
  await settle(page);
  expect((await page.evaluate(() => window.__game.observe())).camera.target[0]).toBeCloseTo(26, 1);
  await page.evaluate(() => window.__game.setState({ selected: null }));
  await settle(page);
  const cam = (await page.evaluate(() => window.__game.observe())).camera;
  expect(cam.homes).toBe(1);
  expect(cam.target[0]).toBeCloseTo(home[0], 1);
  expect(cam.target[2]).toBeCloseTo(home[2], 1); // not the library's -19
  expect(cam.offsetPx).toEqual([0, 0]);
});

test("a missing building model leaves the shell and the scene up (stand-in box)", async ({ page }) => {
  await page.route("**/models/library.glb", (r) => r.abort());
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Rabbit Hole U" })).toBeVisible();
  await page.waitForFunction(() => window.__game?.observe().models.workshop === true);
  expect((await page.evaluate(() => window.__game.observe())).models.library).toBeFalsy();
  await expect(page.getByRole("button", { name: "About" })).toBeVisible();
  await expect(page.getByText(/Campus view unavailable/)).toHaveCount(0);
});

test("without WebGL the shell shows 'Campus view unavailable' and About still opens", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...a: unknown[]) {
      return /webgl/.test(type) ? null : (get as (...x: unknown[]) => unknown).call(this, type, ...a);
    } as typeof get;
  });
  await page.goto("/");
  await expect(page.getByText(/Campus view unavailable/)).toBeVisible();
  await page.getByRole("button", { name: "About" }).click();
  await expect(page.getByRole("dialog", { name: /about/i })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("default framing: the whole campus is in view on desktop; on a phone the six buildings and the gate are", async ({ page }) => {
  await ready(page);
  const fits = (r: { left: number; top: number; right: number; bottom: number }, w: number, h: number) =>
    r.left >= 0 && r.top >= 0 && r.right <= w && r.bottom <= h;
  const ids = ["library", "station", "workshop", "registrar", "lecture_hall", "trophy_case"];
  for (const id of ids) {
    const r = await page.evaluate((i) => window.__game.screenBox(i)!, id);
    expect(fits(r, 1280, 720), id).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  for (const id of ids) {
    const r = await page.evaluate((i) => window.__game.screenBox(i)!, id);
    expect(fits(r, 390, 844), `phone ${id}`).toBe(true);
  }
});
