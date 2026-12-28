import { defineConfig } from "@playwright/test";

const port = 3100;

/**
 * Runs against the production build with the sample data (run `pnpm build` with DATASET=sample and without MODEL_URL
 * first). By default it uses the installed Chrome, as in JIJ Werkplezier, so no separate browser download is needed.
 * Set PLAYWRIGHT_CHROMIUM_PATH to use another Chromium build instead (for example in a cloud container).
 */
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    ...(chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : { channel: "chrome" }),
    locale: "en-GB",
    // Match times are shown in the viewer's time zone; the tests pin it so the text is predictable.
    timezoneId: "Europe/Amsterdam",
    trace: "off",
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next start --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
    // No model service in tests: the site uses the JSON fallback (sample data).
    env: { MODEL_URL: "", DATASET: "sample" },
  },
});
