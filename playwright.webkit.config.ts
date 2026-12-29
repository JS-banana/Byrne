import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config.ts'

// Optional smoke test for mobile WebKit. Keep the main Chromium suite usable
// on machines that have only installed the project's primary browser.
export default defineConfig({
  ...base,
  testMatch: '**/*.webkit.ts',
  use: { baseURL: base.use?.baseURL, ...devices['iPhone 13'], browserName: 'webkit' },
  projects: [{ name: 'mobile-webkit' }],
})
