import { expect, test, type Page } from "@playwright/test";

/**
 * End-to-end checks of the Predict page with the sample data (build brief, section 14). The expected numbers
 * come from data/sample: map 1 at 61.1% for Brass Lanterns after 12 steps, 58.1% before the draft.
 */

const seriesBar = (page: Page) => page.getByRole("img", { name: /^Series win chance/ });
const pool = (page: Page) => page.locator("#hero-pool");
const heroTiles = (page: Page) => pool(page).locator("button[aria-pressed]").filter({ has: page.locator("img") });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("shows the prediction for the upcoming match", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Brass Lanterns vs Velvet Syndicate");
  await expect(seriesBar(page)).toHaveAccessibleName("Series win chance: Brass Lanterns 64 percent, Velvet Syndicate 36 percent");
  await expect(page.getByText("Brass Lanterns have a slight edge: they win this series about 2 times in 3.")).toBeVisible();
  await expect(page.getByText("Velvet Syndicate still win about 1 series in 3.", { exact: false })).toBeVisible();
  await expect(page.getByText("Slight edge for Brass Lanterns. Likely range 54% to 68%.")).toBeVisible();
  await expect(page.getByText("Fri 18 Dec 2026, 21:00 CET")).toBeVisible();
});

test("changing the format recalculates the series chance at once", async ({ page }) => {
  await page.getByRole("button", { name: "Bo1" }).click();
  await expect(page.getByRole("button", { name: "Bo1" })).toHaveAttribute("aria-pressed", "true");
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 61 percent/);
  await page.getByRole("button", { name: "Bo5" }).click();
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 66 percent/);
  await expect(page.getByText("chance to win the series, best of 5").filter({ visible: true })).toBeVisible();
});

test("swapping the teams mirrors every number", async ({ page }) => {
  await page.getByRole("button", { name: "Swap teams" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Velvet Syndicate vs Brass Lanterns");
  await expect(seriesBar(page)).toHaveAccessibleName("Series win chance: Velvet Syndicate 36 percent, Brass Lanterns 64 percent");
  await expect(page.getByRole("combobox", { name: "Team 1" })).toHaveValue("velvet-syndicate");
});

test("the draft simulator fills steps, and undo and reset walk back", async ({ page }) => {
  const board = page.getByRole("region", { name: "Draft swing chart" });
  await expect(board).toBeVisible();

  // Undo step 12: the chance walks back along the recorded curve (60.0% after step 11).
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 63 percent/);
  await expect(page.getByText("Steps 1 to 11 are done.")).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 64 percent/);

  // Pick Yamato at step 13. The sample has no win chance for a new draft, so the card says so.
  await page.getByRole("button", { name: "Pick Yamato for Velvet Syndicate, step 13" }).click();
  await expect(page.getByRole("list", { name: "Velvet Syndicate picks" })).toContainText("Yamato");
  await expect(page.getByText("Brass Lanterns pick", { exact: true })).toBeVisible();
  await expect(page.getByText("No win chance for this draft", { exact: true })).toBeVisible();
  await expect(heroTiles(page).filter({ hasText: "Yamato" })).toHaveAccessibleName("Yamato, VLV, assassin, picked by Velvet Syndicate");

  await page.getByRole("button", { name: "Undo last step" }).click();
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 64 percent/);
});

test("hero search and role filter", async ({ page }) => {
  await page.getByLabel("Search heroes").fill("yam");
  await expect(heroTiles(page)).toHaveCount(1);
  await expect(heroTiles(page).first()).toHaveAccessibleName(/^Yamato, assassin/);

  await page.getByLabel("Search heroes").fill("");
  await page.getByRole("button", { name: "Healer", exact: true }).click();
  const names = await heroTiles(page).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""));
  expect(names.length).toBeGreaterThan(0);
  for (const name of names) expect(name).toContain(", healer, ");

  await page.getByLabel("Search heroes").fill("zzz");
  await expect(pool(page).getByText('No healers match "zzz".')).toBeVisible();
});

test("model offline: the card explains and the stats stay", async ({ page }) => {
  await page.route("**/api/predict", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "model_unavailable", detail: "unavailable" }) }),
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("The model is not answering", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Team comparison" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rosters" })).toBeVisible();

  await page.unroute("**/api/predict");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 63 percent/);
});

test.describe("on a 390px phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the page does not scroll sideways and every section is reachable", async ({ page }) => {
    const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.client);
    for (const name of ["Who wins the series", "Map 1 draft", "Hero pool", "How sure is the model?", "Team comparison", "Comfort heroes", "Rosters"]) {
      const heading = page.getByRole("heading", { name, level: 2 });
      await heading.scrollIntoViewIfNeeded();
      await expect(heading).toBeInViewport();
    }
    await expect(page.getByText("Swipe sideways to see all 18 steps.")).toBeVisible();
  });
});
