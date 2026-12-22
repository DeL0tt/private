import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:4180/'

/** Prüft den gebauten Stand, denn nur dort arbeitet die App offline. */
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  use: { baseURL: url, locale: 'de-DE', trace: 'retain-on-failure' },
  projects: [{ name: 'handy', use: devices['Pixel 7'] }],
  webServer: { command: 'npm run build && npm run preview -- --port 4180 --strictPort', url },
})
