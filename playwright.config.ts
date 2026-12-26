import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

// 雲端容器只有預裝的這個瀏覽器；Mac 上沒有這個路徑，照 Playwright 自己的
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: './e2e',
  timeout: 240_000,
  workers: 1,
  expect: { timeout: 8000 },
  reporter: 'list',
  use: { screenshot: 'only-on-failure', actionTimeout: 10_000, baseURL: 'http://localhost:4173', viewport: { width: 1600, height: 960 }, acceptDownloads: true, launchOptions: existsSync(CLOUD_CHROMIUM) ? { executablePath: CLOUD_CHROMIUM } : {} },
  webServer: { command: 'pnpm build && pnpm preview', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 180_000 },
})
