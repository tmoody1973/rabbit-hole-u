import { expect, test, type Page } from "@playwright/test";

interface Seen {
  selected: string | null;
  view: string;
  tabs: { pos: [number, number]; heading: number; moving: boolean; speed: number; clip: string; timeScale: number; stride: number | null; door: string | null };
  studentTimeScale: number;
}
// Walking is real-time: a loaded machine renders few frames a second, so give these tests room.
test.setTimeout(120_000);

type Bridge = { observe: () => Seen; setState: (s: unknown) => void };

const seen = (page: Page) => page.evaluate(() => (window as unknown as { __game: Bridge }).__game.observe());
const put = (page: Page, s: unknown) => page.evaluate((st) => (window as unknown as { __game: Bridge }).__game.setState(st), s);

async function ready(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => {
    const g = (window as unknown as { __game?: { observe: () => { models: Record<string, boolean>; tabs: { stride: number | null } } } }).__game;
    const o = g?.observe();
    return !!o && Object.values(o.models).filter(Boolean).length === 7 && o.tabs.stride !== null;
  });
}

const mode = (page: Page, name: string) => page.getByRole("radio", { name }).click();

test("Walk with Tabs: hold W from the gate to the Library door and the Library opens", async ({ page }) => {
  await ready(page);
  await mode(page, "Walk with Tabs");
  expect((await seen(page)).view).toBe("walk");
  await page.keyboard.down("w");
  await expect.poll(async () => (await seen(page)).selected, { timeout: 100_000 }).toBe("library");
  await page.keyboard.up("w");
  await expect(page.getByRole("button", { name: "Library" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("dialog").first()).toBeVisible(); // a panel really opened, not just the selection
  const s = await seen(page);
  // X3: the walk clip runs at pace over its own stride speed, so the feet do not slide.
  expect(s.tabs.stride).toBeGreaterThan(0);
  expect(s.tabs.timeScale * s.tabs.stride!).toBeCloseTo(s.tabs.speed || 2.4, 1);
  expect(s.studentTimeScale).toBeGreaterThan(1);
});

test("Escape returns to Orbit from both walking views", async ({ page }) => {
  await ready(page);
  for (const name of ["Walk with Tabs", "First person"]) {
    await mode(page, name);
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await seen(page)).view).toBe("orbit");
  }
});

test("walls and the campus edge hold", async ({ page }) => {
  await ready(page);
  await mode(page, "Walk with Tabs");
  // Into the Library's front wall (step 1 front is z = -14.65; Tabs stops a radius short of it).
  await put(page, { tabs: { pos: [-6, -10], heading: Math.PI } });
  await page.keyboard.down("w");
  await page.waitForTimeout(2500);
  const wall = (await seen(page)).tabs.pos;
  expect(wall[1]).toBeGreaterThan(-14.65 + 0.35);
  await page.keyboard.up("w");
  // East along the entry road to the edge.
  await put(page, { tabs: { pos: [30, 4], heading: Math.PI / 2 } });
  await page.keyboard.down("w");
  await page.waitForTimeout(4000);
  const edge = (await seen(page)).tabs.pos;
  expect(edge[0]).toBeLessThanOrEqual(37 + 1e-6);
  await page.keyboard.up("w");
});

for (const view of ["Walk with Tabs", "First person"]) {
  test(`${view}: walking up to the bookstore door opens the bookstore (K1)`, async ({ page }) => {
    await ready(page);
    await mode(page, view);
    await put(page, { tabs: { pos: [15.5, 4.95], heading: Math.PI } });
    await page.keyboard.down("w");
    await expect.poll(async () => (await seen(page)).selected, { timeout: 60_000 }).toBe("bookstore");
    await page.keyboard.up("w");
    await expect(page.getByRole("dialog").first()).toBeVisible();
  });
}

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("the stick walks Tabs and a drag looks around in first person", async ({ page }) => {
    await ready(page);
    await mode(page, "First person");
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const box = (await page.getByTestId("touch-stick").boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const start = (await seen(page)).tabs.pos;
    await touch("touchStart", cx, cy);
    await touch("touchMove", cx, cy - 40);
    await page.waitForTimeout(1500);
    await touch("touchEnd", cx, cy - 40);
    const end = (await seen(page)).tabs.pos;
    expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeGreaterThan(1);

    const h0 = (await seen(page)).tabs.heading;
    await touch("touchStart", 200, 300);
    await touch("touchMove", 260, 300);
    await touch("touchEnd", 260, 300);
    expect(Math.abs((await seen(page)).tabs.heading - h0)).toBeGreaterThan(0.05);
  });
});
