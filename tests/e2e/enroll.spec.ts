import { expect, test, type Page } from "@playwright/test";

// Software-rendered WebGL makes every frame slow, which slows Playwright's actionability checks too.
test.setTimeout(150_000);
test.use({ actionTimeout: 40_000 });
const slow = { timeout: 40_000 };
const BUILDINGS = ["workshop", "library", "lecture_hall", "station", "trophy_case", "registrar", "bookstore"];
const building = (count: number) => ({ count, latest: null, items: [], firstMonth: count ? 1 : null, byMonth: Array(12).fill(0) });
const payload = (counts: Record<string, number>) => ({
  buildings: Object.fromEntries(BUILDINGS.map((id) => [id, building(counts[id] ?? 0)])),
  courses: [], coursesByBuilding: {}, trails: {}, paLines: [], wrapped: {}, crate: [], pairs: [], countdown: [],
  colophon: { costUsd: 0, providers: 0, calls: 0 }, migrations: { count: 0, list: [] }, committee: [], degree: null,
  requests: { top: [], last5: [] }, status: "ready",
});

/** The function is mocked at the network: /api/enroll and /api/campus are answered here, nothing reaches a server. */
async function mock(page: Page, polls: object[]) {
  let n = 0;
  await page.route("**/api/campus**", (r) => {
    const visitor = new URL(r.request().url()).searchParams.get("id") === "v_e2e";
    return r.fulfill({ json: payload(visitor ? { workshop: 7, library: 31, registrar: 1, station: 1 } : { workshop: 9, library: 9, lecture_hall: 9, station: 1, trophy_case: 4, registrar: 3 }) });
  });
  await page.route("**/api/enroll", (r) => r.fulfill({ json: { campusId: "v_e2e", status: "enrolling" } }));
  await page.route("**/api/enroll?u=*", (r) => r.fulfill({ json: polls[Math.min(n++, polls.length - 1)] }));
}
const enroll = async (page: Page, name: string) => {
  // Keyboard, like the other specs: the WebGL canvas keeps the page too busy for pointer actionability checks.
  await page.getByRole("button", { name: "Enroll with your GitHub username" }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("GitHub username").fill(name);
  await page.keyboard.press("Enter");
};

test("steps appear as they finish, then the campus reloads as the visitor's with dim wings", async ({ page }) => {
  await mock(page, [
    { status: "enrolling", step: "repos" },
    { status: "enrolling", step: "courses" },
    { status: "enrolling", step: "transcript" },
    { status: "ready", step: "done" },
  ]);
  await page.goto("/");
  await enroll(page, "ada");
  const steps = page.getByRole("list", { name: "Enrollment progress" });
  await expect(steps.locator("li[data-state=active]")).toContainText("Workshop stocked", slow);
  await expect(steps.locator("li[data-state=done]")).toContainText(["Workshop stocked", "Library shelved"], slow);
  await expect(page.getByText("ada campus, Class of 2026")).toBeVisible(slow);
  const card = page.getByRole("region", { name: "Your campus" });
  await expect(card).toContainText("Lecture hall", slow);
  await expect(card).toContainText("Off the air", slow);
  // The lecture hall panel says not enrolled rather than showing owner data.
  await page.getByRole("button", { name: "Lecture hall" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Lecture hall" })).toContainText("Not enrolled", slow);
  await page.getByRole("button", { name: "Back to Tarik's campus" }).click();
  await expect(page.getByText("Class of 2026")).toBeHidden(slow);
});

test("queued says when it starts; unknown user and no 2026 activity each have their own message", async ({ page }) => {
  await mock(page, [{ status: "queued", step: "repos", error: "queued", retryInSec: 30 }]);
  await page.goto("/");
  await enroll(page, "ada");
  await expect(page.getByText(/In line, starting in \d+ s/)).toBeVisible(slow);

  await page.unroute("**/api/enroll?u=*");
  await page.route("**/api/enroll?u=*", (r) => r.fulfill({ json: { status: "error", step: "repos", error: "unknown_user" } }));
  await page.reload();
  await enroll(page, "nobody");
  await expect(page.getByRole("alert")).toContainText("couldn't find a GitHub user named nobody", slow);

  await page.unroute("**/api/enroll?u=*");
  await page.route("**/api/enroll?u=*", (r) => r.fulfill({ json: { status: "error", step: "repos", error: "no_2026_activity" } }));
  await page.reload();
  await enroll(page, "quiet");
  await expect(page.getByRole("alert")).toContainText("no public repos or stars from 2026", slow);
});
