import { test } from '@playwright/test'
import * as fs from 'node:fs'
import { loadDemoViaUi, readZip, stageBox, openApp } from './helpers'

const OUT = 'docs/screenshots'
const shot = (page: import('@playwright/test').Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` })
const go = (page: import('@playwright/test').Page, id: string) => page.evaluate((i) => { (window as any).__bt.state.currentPersonId = i }, id)

/** 產生 docs/screenshots：首頁、編輯器（9 顆與 1 顆獎牌）、單人微調、問題清單、匯出，以及實際匯出的成品圖 */
test('產生截圖', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  await openApp(page)
  await page.getByTestId('welcome').waitFor()
  await shot(page, '01-首頁')
  await page.getByTestId('load-demo').click()
  await page.getByTestId('welcome').waitFor({ state: 'detached', timeout: 60_000 })
  await page.getByTestId('issues-btn').filter({ hasText: '沒有問題' }).waitFor({ timeout: 30_000 })

  await go(page, '002')
  await page.waitForTimeout(800)
  await shot(page, '02-編輯器-9顆獎牌')
  await go(page, '001')
  await page.waitForTimeout(800)
  await shot(page, '03-編輯器-1顆獎牌')

  await go(page, '002')
  await page.getByTestId('layer-獎牌組').click()
  await page.getByTestId('solo-switch').click()
  const box = await stageBox(page)
  const k = box.width / 1440
  await page.mouse.move(box.x + 700 * k, box.y + 1900 * k)
  await page.mouse.down()
  await page.mouse.move(box.x + 700 * k, box.y + 1850 * k, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(600)
  await shot(page, '04-只調這個人')
  await page.getByTestId('solo-reset').click()
  await page.getByTestId('solo-switch').click()

  await page.getByTestId('tab-data').click()
  await page.waitForTimeout(300)
  await shot(page, '05-名單與照片')

  // 製造幾個問題給問題清單截圖
  await page.getByTitle('移除這張').nth(2).click()
  await page.evaluate(() => { (window as any).__bt.state.rawRows[3]['姓名'] = '一二三四五六七八九十一二三四五六七八九十一二三四' })
  await page.getByTestId('tab-issues').click()
  await page.getByTestId('issue-missingPhoto').first().waitFor({ timeout: 30_000 })
  await page.waitForTimeout(800)
  await shot(page, '06-問題清單')

  // 還原後匯出，存成品
  await page.evaluate(() => { (window as any).__bt.state.rawRows[3]['姓名'] = '黃雅婷' })
  await page.getByTestId('open-export').click()
  await page.waitForTimeout(400)
  await shot(page, '07-匯出')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  const files = readZip(fs.readFileSync((await download.path())!))
  fs.writeFileSync(`${OUT}/成品-9顆獎牌-002-陳美麗.webp`, files['002-陳美麗.webp'])
  fs.writeFileSync(`${OUT}/成品-1顆獎牌-001-王小明.webp`, files['001-王小明.webp'])
  fs.writeFileSync(`${OUT}/成品-4字長名-005-歐陽文彥.webp`, files['005-歐陽文彥.webp'])
})
