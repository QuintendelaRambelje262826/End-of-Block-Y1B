import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** axe on every page: zero WCAG 2.2 A and AA violations is part of done (build brief, section 11). */
const PAGES = [
  "/",
  "/track-record",
  "/about",
  "/teams",
  "/heroes",
  "/matches",
  "/teams/brass-lanterns",
  "/teams/coastline-radio",
  "/matches/sample-shift-67-semifinal",
  "/matches/sample-shift-63",
  "/predict/sample-shift-67-semifinal",
];

for (const path of PAGES) {
  test(`no axe violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")})`);
    expect(summary).toEqual([]);
  });
}

test("no axe violations with the draft table open and a draft step undone", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Show the draft as a table").click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Steps 1 to 11 are done.")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test.describe("at 390px, where tables and the chart scroll sideways", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const path of PAGES) {
    test(`no axe violations on ${path} at 390px`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }
});

test.describe("at 320px, the WCAG reflow width", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const path of PAGES) {
    test(`no axe violations on ${path} at 320px`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")})`)).toEqual([]);
    });
  }
});
