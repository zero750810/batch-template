import { expect, test, type Page } from '@playwright/test'
import * as fs from 'node:fs'
import { loadDemoViaUi, makePng, readZip, xlsxBuffer } from './helpers'

const bt = (page: Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)
const OUT = 'docs/screenshots'
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const green = (w: number, h: number) => makePng(w, h, () => [0, 255, 0, 255])
const photo = makePng(900, 1100, (x, y) => (x > 100 && x < 800 && y > 100 ? [50, 90, 200, 255] : [0, 0, 0, 0]))

/** 數一張匯出圖裡「很綠」的像素（獎牌圖用純綠，背景與字都不會是這個顏色） */
async function greenPixels(page: Page, bytes: Uint8Array): Promise<number> {
  return page.evaluate(async (b64) => {
    const bin = atob(b64)
    const arr = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    const bmp = await createImageBitmap(new Blob([arr]))
    const c = document.createElement('canvas')
    c.width = bmp.width; c.height = bmp.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(bmp, 0, 0)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] > 200 && d[i + 2] < 60) n++
    return n
  }, Buffer.from(bytes).toString('base64'))
}

test('獎牌圖庫：放圖 → 依名稱對應 → 缺圖有問題與備用文字 → 重新整理不丟 → 模板檔帶著走 → 匯出正確', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('tab-data').click()
  await page.getByTestId('photos-remove-all').click()
  await page.getByTestId('medals-remove-all').click()
  expect(await bt(page, 's.template.medals.length')).toBe(0)

  const people = [['編號', '姓名', '地區', '事業部', '職稱'], ['A1', '甲', '北', '一部', '經理'], ['A2', '乙', '北', '一部', '經理']]
  const awards = [['編號', '獎項'], ['A1', '甲獎'], ['A1', '乙 獎'], ['A1', '丙獎'], ['A2', '丙獎']]
  await page.getByTestId('roster-input').setInputFiles({ name: '名單.xlsx', mimeType: XLSX_MIME, buffer: xlsxBuffer(people, awards) })
  await page.getByTestId('photo-input').setInputFiles([
    { name: 'A1-甲.png', mimeType: 'image/png', buffer: photo },
    { name: 'A2-乙.png', mimeType: 'image/png', buffer: photo },
  ])
  // 圖庫：三張。「甲獎」名稱完全相同、「乙　獎」是全形空白、「沒人用.png」沒有人拿
  await page.getByTestId('medal-input').setInputFiles([
    { name: '甲獎.png', mimeType: 'image/png', buffer: green(400, 200) },
    { name: '乙　獎.png', mimeType: 'image/png', buffer: green(150, 200) },
    { name: '沒人用.png', mimeType: 'image/png', buffer: green(100, 100) },
  ])
  await expect(page.getByTestId('medal-summary')).toContainText('已放入 3 張')
  expect(await bt(page, 'window.__bt.assets.medal("甲獎") != null')).toBe(true)
  expect(await bt(page, 'window.__bt.assets.medal("乙 獎") != null')).toBe(true) // 全形／半形空白視為相同
  expect(await bt(page, 'window.__bt.assets.medal("丙獎") != null')).toBe(false)

  // 問題清單：缺圖是問題、沒人用的圖是提醒（分開顯示）
  await page.getByTestId('tab-issues').click()
  const panel = page.getByTestId('issues-panel')
  await expect(page.getByTestId('issue-missingMedal')).toContainText('找不到獎牌圖：丙獎', { timeout: 30_000 })
  await expect(page.getByTestId('issue-unusedMedal')).toContainText('圖庫裡有圖但沒有人用到：沒人用.png')
  await expect(page.getByTestId('notice-head')).toBeVisible()
  expect(await panel.locator('[data-testid="issue-missingMedal"]').count()).toBe(1) // 兩個人用到，只報一筆
  await page.getByTestId('issue-missingMedal').click()
  expect(await bt(page, 's.currentPersonId')).toBe('A1')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/G4-獎牌問題清單.png` })

  // 重新整理：圖庫還在
  await page.waitForTimeout(1200)
  await page.reload()
  await page.waitForFunction(() => (window as any).__bt?.state.ready)
  await expect.poll(() => bt(page, 's.template.medals.length')).toBe(3)
  expect(await bt(page, 'window.__bt.assets.medal("甲獎") != null')).toBe(true)

  // 模板檔含圖庫：下載 → 清除 → 載入
  await page.getByTestId('template-menu').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('下載模板檔', { exact: true }).click()])
  const text = fs.readFileSync((await dl.path())!, 'utf8')
  expect(JSON.parse(text).template.medals.map((m: { file: string }) => m.file).sort()).toEqual(['乙　獎.png', '沒人用.png', '甲獎.png'].sort())
  await page.getByTestId('restart').click()
  await page.getByRole('button', { name: '清除全部' }).click()
  await page.getByTestId('template-input').setInputFiles({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await expect(page.getByTestId('welcome')).toHaveCount(0)
  expect(await bt(page, 's.template.medals.length')).toBe(3)
  expect(await bt(page, 'window.__bt.assets.medal("乙 獎") != null')).toBe(true)

  // 載入模板檔不含名單與照片；重新放入後匯出
  await page.getByTestId('tab-data').click()
  await page.getByTestId('roster-input').setInputFiles({ name: '名單.xlsx', mimeType: XLSX_MIME, buffer: xlsxBuffer(people, awards) })
  await page.getByTestId('photo-input').setInputFiles([
    { name: 'A1-甲.png', mimeType: 'image/png', buffer: photo },
    { name: 'A2-乙.png', mimeType: 'image/png', buffer: photo },
  ])
  await page.getByTestId('open-export').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  const files = readZip(fs.readFileSync((await download.path())!))
  expect(Object.keys(files).sort()).toEqual(['A1-甲.webp', 'A2-乙.webp'])
  // A1 有兩顆綠色獎牌圖；A2 只有「丙獎」，找不到圖，畫的是備用文字獎牌，不會有綠色
  expect(await greenPixels(page, files['A1-甲.webp'])).toBeGreaterThan(5000)
  expect(await greenPixels(page, files['A2-乙.webp'])).toBeLessThan(50)
})

test('示範資料走獎牌圖庫：每種獎項都有圖、沒有缺圖問題；「達成 8 次」印在圖上', async ({ page }) => {
  await loadDemoViaUi(page)
  expect(await bt(page, 's.template.medals.length')).toBe(10)
  expect(await bt(page, 's.template.medals.map(m => m.file).includes("年度之星達成8次.png")')).toBe(true)
  await page.getByTestId('tab-issues').click()
  await expect(page.getByTestId('issues-panel')).toContainText('沒有發現問題')
  await expect(page.getByTestId('issue-missingMedal')).toHaveCount(0)
  await expect(page.getByTestId('issue-unusedMedal')).toHaveCount(0)
})

test('下載示範獎牌圖：zip 裡的檔名就是獎項名稱', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('start-blank').click()
  await page.getByTestId('tab-data').click()
  await page.getByText('獎牌圖檔名怎麼取才對得上？').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('demo-medals').click()])
  const names = Object.keys(readZip(fs.readFileSync((await dl.path())!)))
  expect(names).toHaveLength(10)
  expect(names).toContain('年度之星達成8次.png')
})

test('獎牌組面板：顯示圖庫狀態，按「管理獎牌圖」跳到圖庫', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.evaluate(() => { (window as any).__bt.state.selectedLayerId = 'l_medal' })
  const box = page.getByTestId('medal-library-status')
  await expect(box).toContainText('已放入 10 張')
  await expect(box).toContainText('全部對得上')
  await page.screenshot({ path: `${OUT}/G7-獎牌組面板捷徑.png` })
  await page.getByTestId('goto-medal-library').click()
  expect(await bt(page, 's.tab')).toBe('data')
  await expect(page.locator('#medal-library')).toBeInViewport()

  await page.getByTestId('medals-remove-all').click()
  await expect(box).toContainText('還沒放獎牌圖')
  await expect(page.getByTestId('goto-medal-library')).toHaveText(/放獎牌圖/)
})
