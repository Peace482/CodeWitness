import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:8080',
    permissions: ['camera', 'microphone'],
    launchOptions: {
      // Set CHROME_PATH to use an installed Chrome instead of Playwright's browser.
      executablePath: process.env.CHROME_PATH || undefined,
      args: [
        '--use-fake-ui-for-media-stream',     // auto-allow camera and mic
        '--use-fake-device-for-media-stream', // synthetic camera and mic
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
  webServer: {
    command: 'node serve.js',
    url: 'http://localhost:8080',
    reuseExistingServer: !process.env.CI,
  },
});
