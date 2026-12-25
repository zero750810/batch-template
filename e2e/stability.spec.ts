import { expect, test, type Page } from '@playwright/test'
import { loadDemoViaUi, makePng } from './helpers'

const bt = (page: Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)

test('清空版面寬度、放壞的模板檔、拖錯名單：原本的內容都還在', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await loadDemoViaUi(page)

  const width = page.getByTestId('canvas-w').locator('input')
  await width.click(); await width.press('Control+a'); await width.press('Backspace')
  await page.getByTestId('tab-data').click()
  await page.waitForTimeout(800)
  expect(await bt(page, 's.template.width')).toBe(1440)

  const tpl = (template: object) => ({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'batch-template', version: 1, template })) })
  const layers = await bt(page, 's.template.layers.length')
  for (const bad of [{ width: 800, height: 800, layers: [null] }, { layers: [] }, { width: 800, height: 800, layers: [], assets: [{ id: 'z', data: 'data:image/svg+xml;base64,PHN2Zy8+' }] }]) {
    await page.getByTestId('template-input').setInputFiles(tpl(bad))
    await expect(page.getByText('模板檔的內容壞了').first()).toBeVisible()
    expect(await bt(page, 's.template.layers.length')).toBe(layers)
  }

  for (const f of [{ name: '照片.png', buffer: makePng(4, 4, () => [0, 0, 0, 255]) }, { name: '說明.pdf', buffer: Buffer.from('%PDF-1.4\n') }, { name: '只有表頭.csv', buffer: Buffer.from('編號,姓名\n') }]) {
    await page.getByTestId('roster-input').setInputFiles({ ...f, mimeType: 'application/octet-stream' })
    await page.waitForTimeout(500)
    expect(await bt(page, 's.rawRows.length'), f.name).toBe(12)
  }
  expect(errors).toEqual([])
})
