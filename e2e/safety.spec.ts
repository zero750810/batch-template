import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { makePng, openApp } from './helpers'

const png = makePng(40, 40, () => [200, 40, 40, 255])
const dataUrl = (b: Buffer, mime = 'image/png') => `data:${mime};base64,${b.toString('base64')}`
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40"/></svg>')
const style = { rotation: 0, visible: true, locked: false }
const image = (id: string, assetId: string) => ({ ...style, id, type: 'image', name: id, assetId, x: 0, y: 0, width: 40, height: 40 })
const file = (layers: unknown[], assets: unknown[], width = 400) => ({
  name: 't.json', mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({ app: 'batch-template', version: 1, template: { width, height: 600, layers, assets, fonts: [], medals: [] } })),
})
const asset = (id: string, data = dataUrl(png)) => ({ id, name: `${id}.png`, mime: 'image/png', data })
const template = (page: Page) => page.evaluate(() => { const t = (window as any).__bt.state.template; return [t.width, t.layers.length] })
const load = (page: Page, f: ReturnType<typeof file>) => page.getByTestId('template-input').setInputFiles(f)

test('模板檔：壞的不收、原本的不動；好的換之前先問', async ({ page }) => {
  await openApp(page)
  await load(page, file([image('甲', 'a')], [asset('a')])) // 本來是空的，不用問
  await expect.poll(() => template(page)).toEqual([400, 1])
  await load(page, file([null], []))
  await expect(page.getByText('內容不完整或壞了')).toBeVisible()
  await load(page, file([image('乙', 'a')], [asset('a', dataUrl(svg, 'image/svg+xml'))], 500))
  await expect(page.getByText('「a.png」沒有收')).toBeVisible()
  expect(await template(page)).toEqual([400, 1])
  await load(page, file([], [], 500))
  await page.getByRole('button', { name: '先不要' }).click()
  expect(await template(page)).toEqual([400, 1])
  await load(page, file([], [], 500))
  await page.getByRole('button', { name: '換掉' }).click()
  await expect.poll(() => template(page)).toEqual([500, 0])
})

test('下載模板檔只帶正在用的圖', async ({ page }) => {
  await openApp(page)
  await load(page, file([image('甲', 'used')], [asset('used'), asset('old')]))
  await expect.poll(() => template(page)).toEqual([400, 1])
  await page.getByTestId('template-menu').click()
  const download = page.waitForEvent('download')
  await page.getByText('下載模板檔', { exact: true }).click()
  const out = JSON.parse(readFileSync((await (await download).path())!, 'utf8'))
  expect(out.template.assets.map((a: { id: string }) => a.id)).toEqual(['used'])
})

test('不是 PNG、JPG、WebP 的圖不收，並講是哪一張', async ({ page }) => {
  await openApp(page)
  await load(page, file([image('甲', 'a')], [asset('a')]))
  await expect.poll(() => template(page)).toEqual([400, 1])
  await page.getByTestId('tab-data').click()
  await page.getByTestId('photo-input').setInputFiles([{ name: '王甲.svg', mimeType: 'image/svg+xml', buffer: svg }, { name: '假的.png', mimeType: 'image/png', buffer: svg }, { name: '王乙.png', mimeType: 'image/png', buffer: png }])
  await expect(page.getByText(/「王甲\.svg」「假的\.png」打不開.*只收 PNG、JPG、WebP/)).toBeVisible()
  expect(await page.evaluate(() => (window as any).__bt.state.photoFiles.map((f: { name: string }) => f.name))).toEqual(['王乙.png'])
  await page.getByTestId('medal-input').setInputFiles([{ name: '金獎.svg', mimeType: 'image/svg+xml', buffer: svg }])
  await expect(page.getByText('「金獎.svg」沒有收')).toBeVisible()
  expect(await page.evaluate(() => (window as any).__bt.state.template.medals.length)).toBe(0)
  await page.getByTestId('tab-layers').click()
  await page.getByTestId('image-input').setInputFiles([{ name: '底.png', mimeType: 'image/png', buffer: svg }])
  await expect(page.getByText('「底.png」讀不進來')).toBeVisible()
  expect(await template(page)).toEqual([400, 1]) // 不留空框
})
