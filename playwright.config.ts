import {defineConfig, devices} from '@playwright/test';

// Each test title ends in the features it covers, "[wire-loose]"; see
// features.json. PORT lets several runs share one checkout. With BUILD, the
// built site is tested instead of the dev server: minifying can break things.
const port = Number(process.env.PORT || 8011);
const viewport = {width: 1440, height: 900};
const serve = `--port ${port} --strictPort --bypass-lock`;

export default defineConfig({
  testDir: 'tests',
  outputDir: `test-results/${port}`,
  fullyParallel: true,
  // A runner of GitHub has 4 cores, and draws 3D with them too
  workers: process.env.GITHUB_ACTIONS ? 2 : 4,
  // On GitHub, what fails is also said on the page of the run
  reporter: process.env.GITHUB_ACTIONS ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: `http://localhost:${port}/`,
    viewport,
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport,
        permissions: ['camera', 'microphone'],
        launchOptions: {
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--autoplay-policy=no-user-gesture-required',
          ],
        },
      },
    },
    // Only where browsers are known to differ: moving what runs, frames that meet, and pages for everyone
    {
      name: 'firefox',
      testMatch: /(editor\/(lid|kinds|media)|pages\/pages)\.spec\.ts/,
      use: {...devices['Desktop Firefox'], viewport},
    },
    {
      name: 'webkit',
      testMatch: /(editor\/(lid|kinds|media)|pages\/pages)\.spec\.ts/,
      use: {...devices['Desktop Safari'], viewport},
    },
  ],
  webServer: {
    command: process.env.BUILD
      ? `npx vite build --base / && npx vite preview --base / ${serve}`
      : `npx vite ${serve}`,
    port,
    reuseExistingServer: true,
  },
});
