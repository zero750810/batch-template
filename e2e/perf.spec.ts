import { expect, test } from '@playwright/test'
import * as fs from 'node:fs'
import { readZip, watchExternalRequests, webpSize, openApp } from './helpers'

/** 效能：200 人 × 1440×2160 的 WebP 匯出（目標：一般筆電 3 分鐘內）。結果印在終端機。 */
test('效能：200 張 1440×2160 匯出秒數', async ({ page }) => {
  test.setTimeout(600_000)
  const external = watchExternalRequests(page)
  await openApp(page)
  await page.getByTestId('start-blank').waitFor()
  await page.evaluate(() => (window as any).__bt.loadDemo({ count: 200 }))
  await expect(page.getByTestId('welcome')).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).__bt.people.value.length)).toBe(200)
  await page.getByTestId('open-export').click()
  const t0 = Date.now()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 590_000 }),
    page.getByTestId('export-start').click(),
  ])
  const seconds = (Date.now() - t0) / 1000
  const path = (await download.path())!
  const files = readZip(fs.readFileSync(path))
  const names = Object.keys(files)
  expect(names).toHaveLength(200)
  expect(webpSize(files[names[0]])).toEqual({ w: 1440, h: 2160 })
  const mb = fs.statSync(path).size / 1048576
  console.log(`PERF 200 張 1440x2160 WebP(0.9)：${seconds.toFixed(1)} 秒，zip ${mb.toFixed(1)} MB，平均每張 ${(seconds / 200).toFixed(2)} 秒`)
  expect(seconds).toBeLessThan(180)
  expect(external).toEqual([])
})
