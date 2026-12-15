import { devices, expect as baseExpect, test, type Page } from "@playwright/test";
import fixture from "./campus.fixture.json" with { type: "json" };

// Task 30, the phone pass (C6, M7, M8, M9, M12, K6, U1/U9 on a phone). iPhone 13 geometry (390 x 844, touch) in Chromium,
// because only Chromium is installed here. A software-GL page on a busy host needs patience.
test.use({ ...devices["iPhone 13"], defaultBrowserType: "chromium" });
test.setTimeout(240_000);
const expect = baseExpect.configure({ timeout: 45_000 });

const BUILDINGS = ["workshop", "library", "lecture_hall", "station", "trophy_case", "registrar", "bookstore"];
const LABEL: Record<string, string> = { workshop: "Workshop", library: "Library", lecture_hall: "Lecture hall", station: "Radio station", trophy_case: "Trophy case", registrar: "Registrar", bookstore: "Bookstore" };
type Obs = { camera: { fov: number } };
const observe = (page: Page) => page.evaluate(() => (window as unknown as { __game: { observe: () => Obs } }).__game.observe());

async function ready(page: Page, extra?: (p: Page) => Promise<void>) {
  await page.route("**/api/campus*", (r) => r.fulfill({ json: fixture }));
  await extra?.(page);
  await page.goto("/");
  await page.waitForFunction(() => (window as unknown as { __game?: unknown }).__game !== undefined);
  await expect(page.getByRole("list", { name: "Campus stats" })).toBeVisible();
}
const sheetBox = async (page: Page) => (await page.getByRole("dialog").first().boundingBox())!;

test("no horizontal page scroll, and the default view is tight enough to read buildings at 390 px", async ({ page }) => {
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await observe(page)).camera.fov).toBeLessThanOrEqual(65);
});

test("the home sheet lists every building, and each opens; the status strip scrolls sideways inside it", async ({ page }) => {
  await ready(page);
  const list = page.getByRole("navigation", { name: "Pick a building" });
  await expect(list).toBeVisible();
  const strip = page.locator("[data-sheet-home]").getByRole("list", { name: "Campus stats" });
  expect(await strip.evaluate((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).overflowX !== "visible")).toBe(true);
  for (const id of BUILDINGS) {
    await list.getByRole("button", { name: LABEL[id], exact: false }).first().click();
    await expect(page.getByRole("dialog").first(), `opens ${id}`).toBeVisible();
    await page.getByRole("button", { name: "Close panel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("a panel is a bottom sheet with peek, half and full positions; the campus stays tappable above it", async ({ page }) => {
  await ready(page);
  await page.getByRole("navigation", { name: "Pick a building" }).getByRole("button", { name: "Library" }).click();
  const sheet = page.getByRole("dialog").first();
  await expect(sheet).toHaveAttribute("data-snap", "half");
  const half = await sheetBox(page);
  // The top of the screen is not covered: the canvas is what is under a finger there.
  const vh = await page.evaluate(() => window.innerHeight);
  expect(half.y).toBeGreaterThan(vh * 0.35);
  expect(await page.evaluate((y) => document.elementFromPoint(195, y)?.closest("[role=dialog]") != null, Math.round(half.y - 20))).toBe(false);
  const handle = page.locator("[data-sheet-handle]");
  const drag = async (dy: number) => {
    const b = (await handle.boundingBox())!;
    await page.touchscreen.tap(0, 0).catch(() => {});
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + dy, { steps: 6 });
    await page.mouse.up();
  };
  await drag(-300);
  await expect(sheet).toHaveAttribute("data-snap", "full");
  expect((await sheetBox(page)).height).toBeGreaterThan(half.height);
  await drag(500);
  await expect(sheet).toHaveAttribute("data-snap", "peek");
  expect((await sheetBox(page)).height).toBeLessThan(half.height);
  expect(await page.evaluate((y) => document.elementFromPoint(195, y)?.closest("[role=dialog]") != null, Math.round(half.y - 20))).toBe(false);
});

test("every control is at least 44 px, and every text input uses 16 px type", async ({ page }) => {
  await ready(page);
  const small = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button, [role=radio], select, input, textarea, [role=button]")]
        .filter((e) => !e.closest(".sr-only") && e.getClientRects().length > 0)
        .map((e) => ({ e, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 2 && r.height > 2 && (r.height < 43.5 || r.width < 43.5))
        .map(({ e, r }) => `${e.tagName} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`),
    );
  expect(await small()).toEqual([]);
  for (const id of ["workshop", "station", "registrar", "bookstore"]) {
    await page.getByRole("navigation", { name: "Pick a building" }).getByRole("button", { name: LABEL[id] }).first().click();
    await expect(page.getByRole("dialog").first()).toBeVisible();
    expect(await small()).toEqual([]);
    const tiny = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("input, textarea, select")].filter((e) => e.getClientRects().length > 0 && parseFloat(getComputedStyle(e).fontSize) < 16).length);
    expect(tiny).toBe(0);
    await page.getByRole("button", { name: "Close panel" }).click();
  }
});

test("the sheet sits above the home indicator: its bottom padding follows --sab", async ({ page }) => {
  await ready(page);
  await page.addStyleTag({ content: ":root{--sab:34px !important}" });
  const pad = (sel: string) => page.locator(sel).first().evaluate((e) => parseFloat(getComputedStyle(e).paddingBottom));
  expect(await pad("[data-sheet-home]")).toBeGreaterThanOrEqual(34);
  await page.getByRole("navigation", { name: "Pick a building" }).getByRole("button", { name: "Library" }).click();
  expect(await page.getByRole("dialog").first().locator("[data-sheet-body]").evaluate((e) => parseFloat(getComputedStyle(e).paddingBottom))).toBeGreaterThanOrEqual(34);
});

test("Station: Try asking is hidden, and the ON AIR button lives in Studio A, not floating over the sheet", async ({ page }) => {
  await ready(page);
  await page.getByRole("navigation", { name: "Pick a building" }).getByRole("button", { name: "Radio station" }).click();
  const dialog = page.getByRole("dialog").first();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("region", { name: "Try asking" })).toBeHidden();
  await dialog.getByRole("button", { name: /Studio A/ }).click();
  await expect(dialog.getByRole("button", { name: /on air/i })).toBeVisible();
  await expect(page.locator("body > div, #root > div").locator(":scope.fixed").getByRole("button", { name: /on air/i })).toHaveCount(0);
  // Whatever is on screen as a fixed ON AIR control sits inside the dialog.
  expect(await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => /on air/i.test(b.textContent ?? "") && !b.closest("[role=dialog]") && b.getClientRects().length > 0).length)).toBe(0);
});

test("Bookstore: the shelf is one column and Try it on is reachable", async ({ page }) => {
  await ready(page);
  await page.getByRole("navigation", { name: "Pick a building" }).getByRole("button", { name: "Bookstore" }).click();
  const dialog = page.getByRole("dialog").first();
  await expect(dialog).toBeVisible();
  const cards = dialog.locator("[data-merch]");
  await expect(cards.first()).toBeVisible();
  const xs = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().x)));
  expect(new Set(xs).size).toBe(1);
  await expect(dialog.getByRole("button", { name: /try/i }).first()).toBeVisible();
});

const visitorMock = async (page: Page) => {
  await page.route("**/api/enroll", (r) => r.fulfill({ json: { campusId: "v_e2e", status: "enrolling" } }));
  await page.route("**/api/enroll?u=*", (r) => r.fulfill({ json: { status: "ready", step: "done" } }));
};

test("Enroll is a 44 px target clear of About; a visitor card never covers the lens control", async ({ page }) => {
  await ready(page, visitorMock);
  const enroll = page.getByRole("button", { name: "Enroll with your GitHub username" });
  const about = page.getByRole("button", { name: "About" });
  const [e, a] = [(await enroll.boundingBox())!, (await about.boundingBox())!];
  expect(e.height).toBeGreaterThanOrEqual(44);
  const overlap = (p: { x: number; y: number; width: number; height: number }, q: typeof p) => p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
  expect(overlap(e, a)).toBe(false);
  await enroll.click();
  await page.locator("#rhu-enroll-name").fill("ada");
  await page.locator("#rhu-enroll-name").press("Enter");
  // On a phone the visitor card and the lens control are both laid out inside the home sheet, so they stack and cannot overlap.
  const sheet = page.locator("[data-sheet-home]");
  await expect(sheet.getByText("ada campus, Class of 2026")).toBeVisible();
  await expect(sheet.getByRole("group", { name: "Lens" })).toBeVisible();
  const [card, lens] = [(await sheet.getByText("ada campus, Class of 2026").boundingBox())!, (await sheet.getByRole("group", { name: "Lens" }).boundingBox())!];
  expect(overlap(card, lens)).toBe(false);
});
