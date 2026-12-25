import {defineConfig, devices} from '@playwright/test';

// Each test title ends in the features it covers, "[wire-loose]"; see
// features.json. PORT lets several runs share one checkout. With BUILD, the
// built site is tested instead of the dev server: minifying can break things.
const port = Number(process.env.PORT || 8011);
const serve = `--port ${port} --strictPort --bypass-lock`;

export default defineConfig({
  testDir: 'tests',
  outputDir: `test-results/${port}`,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${port}/`,
    viewport: {width: 1440, height: 900},
    screenshot: 'only-on-failure',
    permissions: ['camera', 'microphone'],
    launchOptions: {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
  webServer: {
    command: process.env.BUILD ? `npx vite build && npx vite preview ${serve}` : `npx vite ${serve}`,
    port,
    reuseExistingServer: true,
  },
});
