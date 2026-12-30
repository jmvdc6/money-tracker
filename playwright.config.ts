import { defineConfig } from '@playwright/test'

const origin = 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  updateSnapshots: 'none',
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: origin,
    locale: 'en-PH',
    timezoneId: 'Asia/Manila',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        ...(process.env.PW_SYSTEM_CHROME === '1' ? { channel: 'chrome' } : {}),
      },
    },
    { name: 'firefox', use: { browserName: 'firefox' }, testIgnore: '**/visual.spec.ts' },
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore: '**/visual.spec.ts' },
  ],
  webServer: {
    command: 'pnpm preview --host 127.0.0.1 --port 4173 --strictPort',
    url: origin,
    reuseExistingServer: false,
  },
})
