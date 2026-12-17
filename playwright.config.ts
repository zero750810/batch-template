import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 240_000,
  workers: 1,
  expect: { timeout: 8000 },
  reporter: 'list',
  use: { screenshot: 'only-on-failure', actionTimeout: 10_000, baseURL: 'http://localhost:4173', viewport: { width: 1600, height: 960 }, acceptDownloads: true },
  webServer: { command: 'pnpm build && pnpm preview', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 180_000 },
})
