import { expect, test, type Page } from "@playwright/test";

/** The Predict page with the sample data: the semifinal of Brass Lanterns against Velvet Syndicate, 12 of 18 steps drafted. */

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
  await expect(page.getByText(/^Slight edge for Brass Lanterns\. Likely range for Brass Lanterns: \d+% to \d+%\.$/)).toBeVisible();
  await expect(page.getByText("Fri 18 Dec 2026, 21:00 CET")).toBeVisible();
});

test("changing the format recalculates the series chance at once", async ({ page }) => {
  await page.getByRole("button", { name: "Bo1" }).click();
  await expect(page.getByRole("button", { name: "Bo1" })).toHaveAttribute("aria-pressed", "true");
  await expect(seriesBar(page)).toHaveAccessibleName(/Brass Lanterns 62 percent/);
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

test("every pick changes the win chance, and undo and reset walk back", async ({ page }) => {
  const mapChance = page.getByRole("heading", { name: "Map 1 win chance" }).locator("..");
  await expect(mapChance).toContainText("Brass Lanterns 62%");

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Steps 1 to 11 are done.")).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByText("Steps 1 to 12 are done.")).toBeVisible();

  // Velvet Syndicate take the strongest hero that is left, so their chance goes up. The hero pool opens on that hero.
  const best = page.getByRole("heading", { name: "Suggested picks for Velvet Syndicate now" }).locator("..").getByRole("listitem").first();
  const hero = (await best.locator("span.font-semibold").first().textContent())!;
  const chance = (await best.getByText(/^\d+%$/).textContent())!;
  await page.getByRole("button", { name: `Pick ${hero} for Velvet Syndicate, step 13` }).click();
  await expect(page.getByRole("list", { name: "Velvet Syndicate picks" })).toContainText(hero);
  await expect(page.getByText("Brass Lanterns pick", { exact: true })).toBeVisible();
  await expect(mapChance).toContainText(`Velvet Syndicate ${chance}`);
  await expect(heroTiles(page).filter({ hasText: hero })).toHaveAccessibleName(new RegExp(`^${hero}, VLV, .+, picked by Velvet Syndicate$`));

  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(mapChance).toContainText("Brass Lanterns 62%");
});

test("two other teams start a what-if from an empty draft", async ({ page }) => {
  await page.getByRole("combobox", { name: "Team 1" }).selectOption("copper-moths");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Copper Moths vs Velvet Syndicate");
  await expect(page.getByText("Not a scheduled DLNS match", { exact: false })).toBeVisible();
  await expect(page.getByText("No steps done yet.", { exact: false })).toBeVisible();
  await expect(seriesBar(page)).toHaveAccessibleName(/^Series win chance: Copper Moths \d+ percent, Velvet Syndicate \d+ percent$/);
});

test("a slow answer never shows the chance of the teams chosen before", async ({ page }) => {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/predict", async (route) => {
    await asked;
    await route.continue();
  });
  await page.getByRole("combobox", { name: "Team 1" }).selectOption("copper-moths");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Copper Moths vs Velvet Syndicate");
  await expect(page.getByText("Calculating the win chance for these two teams.")).toBeVisible();
  await expect(seriesBar(page)).toHaveCount(0);
  answer();
  await expect(seriesBar(page)).toHaveAccessibleName(/^Series win chance: Copper Moths \d+ percent/);
});

test("undo and reset keep the keyboard focus when they turn themselves off", async ({ page }) => {
  await page.getByRole("combobox", { name: "Team 1" }).selectOption("copper-moths");
  const clock = page.getByRole("heading", { name: "On the clock" });
  await heroTiles(page).first().click();
  for (const button of ["Undo", "Reset"]) {
    await page.getByRole("button", { name: /^Ban .+ for Copper Moths, step 1$/ }).click();
    await page.getByRole("button", { name: button, exact: true }).press("Enter");
    await expect(clock).toBeFocused();
    await expect(page.getByRole("button", { name: button, exact: true })).toBeDisabled();
  }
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

test("without a connection the card says so, and the rest of the page stays", async ({ page }) => {
  await page.route("**/api/predict", (route) => route.abort());
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("The win chance could not be loaded", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Team comparison" })).toBeVisible();

  await page.unroute("**/api/predict");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(seriesBar(page)).toHaveAccessibleName(/^Series win chance: Brass Lanterns/);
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
