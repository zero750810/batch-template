import { expect, test, type Page } from '@playwright/test'
import * as fs from 'node:fs'
import { loadDemoViaUi, makePng, stageBox, openApp } from './helpers'

const OUT = 'docs/screenshots'
const bt = (page: Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)
const blank = async (page: Page) => {
  await openApp(page)
  await page.getByTestId('start-blank').click()
}

test('R1 單人微調：獎牌組只剩四個角、等比縮放，放手不會跳回', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.evaluate(() => { (window as any).__bt.state.currentPersonId = '002' })
  await page.getByTestId('layer-獎牌組').click()
  await page.getByTestId('solo-switch').click()
  await page.waitForTimeout(500)
  const box = await stageBox(page)
  const k = box.width / 1440
  const x = box.x + 1415 * k, y = box.y + 2142 * k
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 90, y - 40, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => bt(page, 's.overrides["002"]?.l_medal?.scale')).toBeLessThan(1)
  const s1 = await bt(page, 's.overrides["002"].l_medal.scale')
  await page.waitForTimeout(700)
  expect(await bt(page, 's.overrides["002"].l_medal.scale')).toBe(s1)
})

test('R2 編號空白：不撞號，列入「編號空白」異常（CSV）', async ({ page }) => {
  await blank(page)
  await page.getByTestId('tab-data').click()
  await page.getByTestId('roster-input').setInputFiles({ name: '名單.csv', mimeType: 'text/csv', buffer: Buffer.from('編號,姓名\n1,甲\n,乙\n2,丙\n') })
  await expect.poll(() => page.evaluate(() => (window as any).__bt.people.value.map((p: any) => p.id))).toEqual(['1', '第2列', '2'])
  await page.getByTestId('tab-issues').click()
  await expect(page.getByTestId('issue-blankId')).toContainText('第2列')
})

test('R3 壞掉的模板檔載入失敗，舊模板完好', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('template-menu').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('下載模板檔', { exact: true }).click()])
  const json = JSON.parse(fs.readFileSync((await dl.path())!, 'utf8'))
  json.template.assets[1].data = 'data:image/png;base64,AAAA'
  await page.getByTestId('template-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) })
  await expect(page.getByText('原本的模板沒有變')).toBeVisible()
  expect(await bt(page, 's.template.layers.length')).toBe(10)
  expect(await bt(page, 's.template.assets.length')).toBe(14)
  expect(await bt(page, 's.template.medals.length')).toBe(10)
  const ok = await page.evaluate(() => (window as any).__bt.state.template.assets.every((a: any) => !!(window as any).__bt.assetInfo(a.id)))
  expect(ok).toBe(true)
})

test('M2 載入示範有忙碌提示；M3 窄視窗單人橫幅可讀', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('load-demo').click()
  await expect(page.getByTestId('busy')).toContainText('正在準備示範')
  await page.screenshot({ path: `${OUT}/M2-載入中.png` })
  await expect(page.getByTestId('welcome')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.getByTestId('busy')).toHaveCount(0)
  await page.setViewportSize({ width: 1024, height: 720 })
  await page.getByTestId('solo-switch').click()
  const b = page.getByTestId('solo-banner')
  await expect(b).toBeVisible()
  const m = await b.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, h: el.clientHeight, t: el.textContent }))
  expect(m.sw).toBeLessThanOrEqual(m.cw)
  expect(m.h).toBeLessThan(90)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/M3-1024寬單人橫幅.png` })
})

test('T1 沒名單時綁欄位有提示與連結', async ({ page }) => {
  await blank(page)
  await page.getByTestId('add-text').click()
  await page.getByTestId('bind-select').click()
  await expect(page.locator('.n-base-select-option', { hasText: '先到「名單與照片」放名單' })).toBeVisible()
  await page.screenshot({ path: `${OUT}/T1-沒名單提示.png` })
  await page.keyboard.press('Escape')
  await page.getByTestId('goto-data').click()
  await expect(page.getByTestId('roster-input')).toBeAttached()
  expect(await bt(page, 's.tab')).toBe('data')
})

test('T2 新增圖片後屬性面板立即顯示實際值', async ({ page }) => {
  await blank(page)
  await page.getByTestId('image-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: makePng(600, 400, () => [200, 160, 40, 255]) })
  await expect(page.getByTestId('prop-w').locator('input')).toHaveValue('600.0')
  await expect(page.getByTestId('prop-h').locator('input')).toHaveValue('400.0')
  await expect(page.getByTestId('prop-y').locator('input')).toHaveValue('40.0')
  await page.screenshot({ path: `${OUT}/T2-新增圖片面板即時更新.png` })
})

test('T3 綁欄位自動改名、雙擊改名', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('add-text').click()
  await page.getByTestId('bind-select').click()
  await page.locator('.n-base-select-option', { hasText: '名單欄位：地區' }).click()
  expect(await bt(page, 's.template.layers.at(-1).name')).toBe('地區')
  await page.getByTestId('layer-地區').first().getByText('地區').first().dblclick()
  await page.getByTestId('rename-input').fill('左上小字')
  await page.keyboard.press('Enter')
  expect(await bt(page, 's.template.layers.at(-1).name')).toBe('左上小字')
  await page.screenshot({ path: `${OUT}/T3-圖層改名.png` })
})

test('T4 欄位「放到畫面」依序錯開並選取；T5 進階設定預設收合；T6 照片框預設大小', async ({ page }) => {
  await blank(page)
  await page.getByTestId('tab-data').click()
  await page.getByTestId('roster-input').setInputFiles({ name: '名單.csv', mimeType: 'text/csv', buffer: Buffer.from('編號,姓名,地區\n1,王小明,台北\n') })
  await page.getByTestId('place-姓名').click()
  await page.getByTestId('place-地區').click()
  const ls = (await bt(page, 's.template.layers.map(l => ({ n: l.name, y: l.y, b: l.bind, id: l.id }))')) as { n: string; y: number; b: string; id: string }[]
  expect(ls.map((l) => l.b)).toEqual(['姓名', '地區'])
  expect(ls[1].y).toBeGreaterThan(ls[0].y + 50)
  expect(await bt(page, 's.selectedLayerId')).toBe(ls[1].id)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/T4-放到畫面.png` })
  // T5
  expect(await page.getByTestId('text-advanced').evaluate((e) => (e as HTMLDetailsElement).open)).toBe(false)
  await page.screenshot({ path: `${OUT}/T5-進階設定收合.png` })
  await page.getByTestId('tab-layers').click()
  await page.getByTestId('add-medal').click()
  expect(await page.getByTestId('medal-advanced').evaluate((e) => (e as HTMLDetailsElement).open)).toBe(false)
  // T6
  await page.getByTestId('add-photo').click()
  const p = (await bt(page, 's.template.layers.at(-1)')) as { x: number; y: number; width: number; height: number }
  expect(p).toMatchObject({ x: 180, y: 108, width: 1080, height: 1296 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/T6-照片框預設大小.png` })
})

test('ZER-2129「只調這個人」：面板顯示並修改這個人的實際位置，不動共用版型', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('layer-人像照片').click()
  const layer = () => bt(page, 'JSON.stringify(s.template)') as Promise<string>
  const before = await layer()
  await page.getByTestId('solo-switch').click()
  const x = page.getByTestId('prop-x').locator('input')
  const w = page.getByTestId('prop-w').locator('input')
  // 只點進欄位再離開，不算調整過
  await x.click()
  await page.getByTestId('solo-banner').click()
  expect(await bt(page, 'Object.keys(s.overrides)')).toEqual([])
  const x0 = Number(await x.inputValue())
  const w0 = Number(await w.inputValue())
  await x.fill(String(x0 + 50))
  await x.blur()
  await expect.poll(() => bt(page, 's.overrides["001"]?.l_photo?.dx')).toBeCloseTo(50, 0)
  await expect.poll(async () => Number(await x.inputValue())).toBe(x0 + 50)
  await w.fill(String(w0 / 2))
  await w.blur()
  await expect.poll(() => bt(page, 's.overrides["001"].l_photo.scale')).toBeCloseTo(0.5, 2)
  expect(Number(await x.inputValue())).toBe(x0 + 50) // 改寬不移動左上角
  expect(await layer()).toBe(before)
  // 共用版型的設定都不能在這裡改
  await expect(page.getByTestId('layer-name')).toHaveCount(0)
  await page.getByTestId('layer-獎牌組').click()
  await expect(page.getByTestId('medal-per-row')).toHaveCount(0)
  await expect(page.getByTestId('prop-x')).toHaveCount(1)
  await page.getByTestId('layer-Logo').click()
  await expect(page.getByTestId('prop-x')).toHaveCount(0)
  await expect(page.getByTestId('solo-shared-note')).toBeVisible()
  // 結束後回到共用版型
  await page.getByTestId('solo-banner').getByRole('button', { name: '結束' }).click()
  await expect(page.getByTestId('prop-x')).toHaveCount(1)
})

test('ZER-2130 數字欄清空離開不變 0，打到一半不套用低於下限的數', async ({ page }) => {
  await blank(page)
  const w = page.getByTestId('canvas-w').locator('input')
  await w.fill('')
  await w.blur()
  expect(await bt(page, 's.template.width')).toBe(1440)
  await expect(w).toHaveValue('1440')
  await w.fill('5')
  await page.waitForTimeout(600)
  expect(await bt(page, 's.template.width')).toBe(1440)
  await w.blur()
  await expect.poll(() => bt(page, 's.template.width')).toBe(100)
  await page.getByTestId('add-text').click()
  const x = page.getByTestId('prop-x').locator('input')
  const x0 = await bt(page, 's.template.layers[0].x')
  await x.fill('')
  await x.blur()
  expect(await bt(page, 's.template.layers[0].x')).toBe(x0)
  await x.fill('0')
  await x.blur()
  await expect.poll(() => bt(page, 's.template.layers[0].x')).toBe(0)
})
