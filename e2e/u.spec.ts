import { expect, test } from '@playwright/test'
import { loadDemoViaUi } from './helpers'

const bt = (page: import('@playwright/test').Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)

test('U1 數字欄輸入後點別處就生效、停止輸入也生效；U2 顯示不出現長小數', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('layer-Logo').click()
  const x = page.getByTestId('prop-x').locator('input')
  await x.fill('123')
  await page.getByTestId('props-panel').click({ position: { x: 5, y: 600 } }) // 點別處（失焦）
  expect(await bt(page, 's.template.layers.find(l => l.name === "Logo").x')).toBe(123)
  // 只輸入、不失焦、不按 Enter
  const y = page.getByTestId('prop-y').locator('input')
  await y.click()
  await y.fill('77')
  await expect.poll(() => bt(page, 's.template.layers.find(l => l.name === "Logo").y')).toBe(77)
  // 字級也是
  await page.getByTestId('layer-姓名').click()
  const fs = page.getByTestId('font-size').locator('input')
  await fs.fill('120')
  await expect.poll(() => bt(page, 's.template.layers.find(l => l.name === "姓名").style.fontSize')).toBe(120)
  // 長小數
  await page.evaluate(() => { (window as any).__bt.state.template.layers.find((l: any) => l.name === 'Logo').x = 1382.39999999999 })
  await page.getByTestId('layer-Logo').click()
  await expect(page.getByTestId('prop-x').locator('input')).toHaveValue('1382.4')
})

test('U3 對齊畫面：Logo 靠右＋靠上', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('layer-Logo').click()
  await page.getByTestId('align-right').click()
  await page.getByTestId('align-top').click()
  const l = (await bt(page, 's.template.layers.find(l => l.name === "Logo")')) as any
  expect(l.x + l.width).toBe(1440)
  expect(l.y).toBe(0)
  await page.getByTestId('align-hcenter').click()
  await page.getByTestId('align-vcenter').click()
  const m = (await bt(page, 's.template.layers.find(l => l.name === "Logo")')) as any
  expect(m.x).toBeCloseTo((1440 - m.width) / 2, 0)
  expect(m.y).toBeCloseTo((2160 - m.height) / 2, 0)
  await page.getByTestId('align-right').click()
  await page.getByTestId('align-top').click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/screenshots/U3-對齊畫面.png' })
  // 單人模式：照片框的對齊寫入該人覆寫，不改模板
  await page.getByTestId('layer-人像照片').click()
  const before = JSON.stringify(await bt(page, 's.template.layers.find(l => l.type === "photo")'))
  await page.getByTestId('solo-switch').click()
  await page.getByTestId('align-left').click()
  const ov = (await bt(page, 's.overrides["001"].l_photo')) as any
  expect(ov.dx).toBeLessThan(0)
  expect(JSON.stringify(await bt(page, 's.template.layers.find(l => l.type === "photo")'))).toBe(before)
})
