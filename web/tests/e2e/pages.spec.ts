import { expect, test } from "@playwright/test";

/** The team, match and hero pages with the sample season. */

test("the Teams list groups teams by division and opens a team page", async ({ page }) => {
  await page.goto("/teams");
  await expect(page.getByRole("heading", { level: 2, name: "EU division" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "NA division" })).toBeVisible();
  await page.getByRole("link", { name: "Brass Lanterns" }).click();
  await expect(page).toHaveURL(/\/teams\/brass-lanterns$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Brass Lanterns");
});

test("a team page shows how the team drafts, its season and its next match", async ({ page }) => {
  await page.goto("/teams/brass-lanterns");
  await expect(page.getByText("1st of 8 in EU")).toBeVisible();
  await expect(page.getByRole("list", { name: "Most picked heroes" }).getByRole("listitem")).toHaveCount(6);
  await expect(page.getByRole("list", { name: "Banned against them" }).getByRole("listitem")).toHaveCount(5);
  // Every rate carries its sample size.
  await expect(page.getByRole("list", { name: "Bans most" })).toContainText(/banned in \d+ of 48 maps/);
  const season = page.getByRole("list", { name: "Matches this season, oldest first" }).getByRole("link");
  await expect(season).toHaveCount(19);
  await expect(season.first()).toHaveAccessibleName("Shift #48, group stage: won 2-0 against Velvet Syndicate");
  await expect(page.getByText("Brass Lanterns have a slight edge: they win this series about 2 times in 3.")).toBeVisible();
  await page.getByRole("link", { name: "Open the draft and the full prediction on the Predict page" }).click();
  await expect(page).toHaveURL(/\/predict\/sample-shift-67-semifinal$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Brass Lanterns vs Velvet Syndicate");
  await expect(page.getByRole("link", { name: "Predict", exact: true })).toHaveAttribute("aria-current", "page");
});

test("a team without an upcoming match has no next match section", async ({ page }) => {
  await page.goto("/teams/coastline-radio");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coastline Radio");
  await expect(page.getByRole("heading", { name: "Next match" })).toHaveCount(0);
});

test("a finished match shows every map's draft, the winner and the model's test-set chance", async ({ page }) => {
  await page.goto("/matches/sample-shift-63");
  await expect(page.getByText("Brass Lanterns won 2-1.")).toBeVisible();
  for (const n of [1, 2, 3]) await expect(page.getByRole("heading", { level: 2, name: `Map ${n}` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The model's chance" })).toHaveCount(3);
  await expect(page.getByRole("list", { name: "Brass Lanterns picks" })).toHaveCount(3);
  // The head to head counts only earlier meetings, and the stats say they are today's.
  await expect(page.getByRole("heading", { name: "Head to head before this match" })).toBeVisible();
  await expect(page.getByText("Brass Lanterns led 2-1 in matches, 5-3 in maps.")).toBeVisible();
  await expect(page.getByText("Both teams as they are now, not at the time of this match.")).toBeVisible();
  await expect(page.getByText("but not which team began", { exact: false })).toBeVisible();
});

test("a match outside the test set shows no model chance, and says why", async ({ page }) => {
  await page.goto("/matches/sample-shift-48");
  await expect(page.getByRole("heading", { name: "The model's chance" })).toHaveCount(0);
  await expect(page.getByText("because this match is not in the model's test", { exact: false })).toBeVisible();
});

test("the upcoming match page gives the win chance and links to the Predict page", async ({ page }) => {
  await page.goto("/matches/sample-shift-67-semifinal");
  await expect(page.getByText("Series 0 to 0, map 1 of 3, draft in progress.")).toBeVisible();
  await expect(page.getByRole("img", { name: /^Series win chance: Brass Lanterns 64 percent/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the draft and the full prediction on the Predict page" })).toHaveAttribute(
    "href",
    "/predict/sample-shift-67-semifinal",
  );
});

test("the Predict page of a finished match leads to its match page", async ({ page }) => {
  await page.goto("/predict/sample-shift-63");
  await expect(page).toHaveURL(/\/matches\/sample-shift-63$/);
});

test("the Matches list opens a match page", async ({ page }) => {
  await page.goto("/matches");
  await expect(page.getByRole("heading", { level: 3, name: /Shift #66/ })).toBeVisible();
  // Shift #63: Brass Lanterns beat Velvet Syndicate 2-1.
  await page.getByRole("link", { name: /^Brass Lanterns 2-1 Velvet Syndicate Brass Lanterns won\./ }).click();
  await expect(page).toHaveURL(/\/matches\/sample-shift-63$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Brass Lanterns vs Velvet Syndicate");
});

test.describe("for a viewer in New Zealand", () => {
  test.use({ timezoneId: "Pacific/Auckland" });

  test("the Matches list and the match page give the same day", async ({ page }) => {
    // Shift #63 started in the evening in Europe, which is the next morning in New Zealand.
    await page.goto("/matches/sample-shift-63");
    const day = page.locator("main time").first();
    await expect(day).toContainText(/ NZDT$|GMT\+13$/);
    const [date] = (await day.innerText()).replace(/^\w+ /, "").split(",");
    await page.goto("/matches");
    await expect(page.locator('a[href="/matches/sample-shift-63"] time')).toHaveText(date);
  });
});

test("the hero table sorts, searches and filters", async ({ page }) => {
  await page.goto("/heroes");
  const table = page.getByRole("table");
  const picked = table.getByRole("columnheader", { name: "DLNS picked" });
  await expect(picked).toHaveAttribute("aria-sort", "descending");
  const banned = table.getByRole("columnheader", { name: "DLNS banned" });
  await banned.getByRole("button").click();
  await expect(banned).toHaveAttribute("aria-sort", "descending");
  await expect(picked).not.toHaveAttribute("aria-sort", /.+/);
  await banned.getByRole("button").click();
  await expect(banned).toHaveAttribute("aria-sort", "ascending");

  await page.getByRole("group", { name: "Filter by role" }).getByRole("button", { name: "Healer" }).click();
  const roles = await table.locator("tbody tr td:first-of-type").allTextContents();
  expect(roles.length).toBeGreaterThan(0);
  expect(new Set(roles)).toEqual(new Set(["Healer"]));

  await page.getByLabel("Search heroes").fill("zzz");
  await expect(page.getByText('No healers match "zzz".')).toBeVisible();
  // Haze is an assassin: with Healer chosen the message names the role, not just the search.
  await page.getByLabel("Search heroes").fill("haze");
  await expect(page.getByText('No healers match "haze".')).toBeVisible();
  await page.getByRole("group", { name: "Filter by role" }).getByRole("button", { name: "All" }).click();
  await expect(table.getByRole("rowheader", { name: "Haze" })).toBeVisible();
});
