import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config.ts'

// Linux WebKit can take over 7s to draw the first canvas on a hosted runner.
// The same test then renders several full-size posters. Keep the pixel threshold.
export default defineConfig({
  ...base,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  testMatch: '**/*.webkit.ts',
  use: { baseURL: base.use?.baseURL, ...devices['iPhone 13'], browserName: 'webkit' },
  projects: [{ name: 'mobile-webkit' }],
})
