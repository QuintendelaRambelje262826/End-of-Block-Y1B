import { expect, test } from "@playwright/test";

/**
 * The hackathon only allows AI for code, and HTML, CSS and JavaScript count as code (design/who-made-what.md). So the
 * site has no pictures of its own: only Valve's hero portraits and rank badges, from the Deadlock API.
 */
const PAGES = ["/", "/teams", "/teams/brass-lanterns", "/heroes", "/matches", "/matches/sample-shift-63", "/track-record", "/about", "/no-such-page"];
const VALVES = /^\/_next\/image\?url=https%3A%2F%2Fassets-bucket\.deadlock-api\.com%2Fassets-api-res%2Fimages%2F(heroes|ranks)%2F/;

for (const path of PAGES) {
  test(`${path} is made of HTML, CSS and JavaScript, with only Valve's pictures`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await expect(
      page.locator("svg, canvas, video, picture, object, embed, iframe, link[rel*='icon'], meta[property='og:image']"),
    ).toHaveCount(0);

    const pictures = await page.locator("img").evaluateAll((images) =>
      images.flatMap((image) => {
        const candidates = (image.getAttribute("srcset") ?? "").split(", ").map((candidate) => candidate.trim().split(" ")[0]);
        return [image.getAttribute("src") ?? "", ...candidates.filter(Boolean)];
      }),
    );
    expect(pictures.filter((src) => !VALVES.test(src))).toEqual([]);

    const fromCss = await page.locator("*").evaluateAll((elements) =>
      elements.flatMap((element) =>
        [undefined, "::before", "::after"].map((part) => {
          const style = getComputedStyle(element, part);
          return [style.backgroundImage, style.maskImage, style.borderImageSource, style.listStyleImage, style.content].join(" ");
        }),
      ),
    );
    expect(fromCss.filter((images) => images.includes("url("))).toEqual([]);
  });
}
