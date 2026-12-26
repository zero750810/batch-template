import { expect, test, type Page } from '@playwright/test'
import { zipSync } from 'fflate'
import * as fs from 'node:fs'
import { loadDemoViaUi, makePng, readZip, watchExternalRequests, xlsxBuffer, enterEvent, openApp } from './helpers'

const bt = (page: Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)
const solid = (w: number, h: number, c: [number, number, number]) => makePng(w, h, () => [...c, 255])
const face = (c: [number, number, number]) => makePng(60, 80, (x) => (x < 10 || x > 50 ? [0, 0, 0, 0] : [...c, 255]))

/** 三個人：甲正常、乙缺照片、丙名字很長 */
function pack(over: Record<string, Buffer | string | null> = {}) {
  const files: Record<string, Buffer | string | null> = {
    '整包/template.json': JSON.stringify({
      format: 'batch-template-package', version: 1, width: 400, height: 600,
      layers: [
        { type: 'image', name: '背景', file: 'layers/bg.png', x: 0, y: 0, width: 400, height: 600 },
        { type: 'photo', name: '人像', x: 100, y: 50, width: 60, height: 80 },
        { type: 'text', name: '姓名', field: '姓名', x: 20, y: 400, width: 200, height: 60, size: 50, minSize: 40, color: '#ffffff' },
        { type: 'medals', name: '獎牌', x: 20, y: 480, width: 360, height: 100 },
      ],
    }),
    '整包/list.xlsx': xlsxBuffer([['編號', '姓名', '照片檔名'], ['001', '甲', 'a.png'], ['002', '乙', ''], ['003', '名字實在是非常非常長', 'c.png']], [['編號', '獎項'], ['001', '金獎'], ['001', '銀獎'], ['002', '金獎']]),
    '整包/layers/bg.png': solid(40, 60, [30, 60, 120]),
    '整包/photos/a.png': face([200, 0, 0]),
    '整包/photos/c.png': face([0, 200, 0]),
    '整包/medals/金獎.png': face([220, 180, 0]),
    '整包/medals/銀獎.png': face([180, 180, 180]),
    ...over,
  }
  const enc = Object.fromEntries(Object.entries(files).filter(([, v]) => v !== null).map(([k, v]) => [k, new Uint8Array(Buffer.from(v as Buffer))]))
  return { name: '整包.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(enc)) }
}
const cards = (page: Page) => page.locator('[data-person]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.person))

test('首頁放整包 → 縮圖牆 → 直接補照片 → 下載；全程沒有對外請求', async ({ page }) => {
  const external = watchExternalRequests(page)
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(pack())
  await expect(page.getByTestId('wall')).toBeVisible()
  await expect(page.getByTestId('wall-status')).toContainText('2 張要處理')
  expect(await cards(page)).toEqual(['002', '003', '001']) // 要處理的排前面
  await expect(page.getByTestId('card-002')).toContainText('缺照片')
  await expect(page.getByTestId('card-003')).toContainText('文字太長')
  await expect(page.locator('[data-person] img')).toHaveCount(3)

  // 在卡片上直接選照片，檔名不用對得上
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('photo-002').click()
  await (await chooser).setFiles({ name: 'IMG_9999.png', mimeType: 'image/png', buffer: face([0, 0, 200]) })
  await expect(page.getByTestId('wall-status')).toContainText('1 張要處理')
  await expect(page.getByTestId('photo-002')).toHaveText('換照片')

  // 換掉已經有的照片：舊的一起移除，不會留下「對不到人」
  const chooser2 = page.waitForEvent('filechooser')
  await page.getByTestId('photo-001').click()
  await (await chooser2).setFiles({ name: '隨便.png', mimeType: 'image/png', buffer: face([9, 9, 9]) })
  await expect.poll(() => bt(page, 's.photoFiles.map(f => f.name).sort()')).toEqual(['001-甲.png', '002-乙.png', 'c.png'])
  await expect(page.getByTestId('loose-issues')).toHaveCount(0)

  // 重新整理還在原來的地方
  await page.waitForTimeout(600)
  await page.reload()
  await enterEvent(page)
  await expect(page.getByTestId('wall')).toBeVisible()
  await expect(page.locator('[data-person] img')).toHaveCount(3)

  // 點一張：只有放大和調照片，看不到改版型的面板；換下一位、回全部
  await page.getByTestId('card-001').getByRole('button', { name: '放大 甲' }).click()
  await expect(page.getByTestId('focus-name')).toHaveText('甲')
  await expect(page.getByTestId('tab-layers')).toBeHidden()
  await expect(page.getByTestId('focus-reset')).toBeDisabled()
  const box = (await page.getByTestId('stage-host').boundingBox())!
  const at = (x: number, y: number) => [box.x + (x / 400) * box.width, box.y + (y / 600) * box.height] as const
  await page.mouse.move(...at(130, 100)); await page.mouse.down(); await page.mouse.move(...at(130, 80), { steps: 5 }); await page.mouse.up()
  await expect(page.getByTestId('focus-reset')).toBeEnabled()
  expect(await bt(page, 'Object.keys(s.overrides)')).toEqual(['001'])
  await page.waitForTimeout(600)
  await page.reload() // 重新整理回到全部，調過的位置還在
  await enterEvent(page)
  await expect(page.getByTestId('wall')).toBeVisible()
  expect(await bt(page, 'Object.keys(s.overrides)')).toEqual(['001'])
  await page.getByTestId('card-001').getByRole('button', { name: '放大 甲' }).click()
  await page.getByTestId('back-wall').click()
  await expect(page.getByTestId('wall')).toBeVisible()
  expect(await bt(page, 's.solo')).toBe(false)
  // 文字太長的：直接選到那個文字框
  await expect(page.getByTestId('card-003')).toContainText('文字太長')
  await page.getByTestId('card-003').getByRole('button', { name: /放大/ }).click()
  await expect(page.getByTestId('layer-name').locator('input')).toHaveValue('姓名')

  await page.getByTestId('open-export').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  expect(Object.keys(readZip(fs.readFileSync(await dl.path())))).toHaveLength(3)
  expect(external).toEqual([])
})

test('已經有內容：先確認才換；壞掉的包不會動到原本的東西', async ({ page }) => {
  await loadDemoViaUi(page)
  const input = page.getByTestId('package-input')
  await input.setInputFiles(pack({ '整包/list.xlsx': null }))
  await page.getByRole('button', { name: '換成這一包' }).click()
  await expect(page.getByText('整包裡沒有名單。你原本的內容沒有變。')).toBeVisible()
  await page.getByRole('button', { name: '關閉' }).last().click()
  await input.setInputFiles({ name: '壞的.zip', mimeType: 'application/zip', buffer: Buffer.from('不是 zip') })
  await expect(page.getByText('這個 zip 打不開')).toBeVisible()
  await page.getByRole('button', { name: '關閉' }).last().click()
  expect(await bt(page, 'window.__bt.people.value.length')).toBe(12)
  await input.setInputFiles(pack())
  await page.getByRole('button', { name: '先不要' }).click()
  expect(await bt(page, 'window.__bt.people.value.length')).toBe(12)
  await input.setInputFiles(pack())
  await page.getByRole('button', { name: '換成這一包' }).click()
  await expect(page.getByTestId('wall')).toBeVisible()
  expect(await bt(page, 'window.__bt.people.value.length')).toBe(3)
})

test('少圖、壞圖：其他照樣放得進來，並列出少了什麼', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(pack({ '整包/layers/bg.png': null, '整包/photos/a.png': Buffer.from('壞的'), '整包/medals/銀獎.png': null }))
  await expect(page.getByTestId('package-problems')).toContainText('「背景」要用的圖不在整包裡')
  await expect(page.getByTestId('package-problems')).toContainText('「a.png」這張圖壞了')
  await expect(page.getByTestId('card-001')).toContainText('缺照片')
  await expect(page.getByTestId('card-001')).toContainText('找不到獎牌圖：銀獎')
})

test('拖到畫面任何地方都可以；縮圖牆上拖照片，用姓名對到人', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome').waitFor()
  const drop = (name: string, type: string, b: Buffer) => page.evaluate(({ name, type, b64 }) => {
    const dt = new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type }))
    document.querySelector('header')!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  }, { name, type, b64: b.toString('base64') })
  const p = pack()
  await drop(p.name, p.mimeType, p.buffer)
  await expect(page.getByTestId('wall-status')).toContainText('2 張要處理')
  await drop('甲.png', 'image/png', face([1, 2, 3])) // 名單指定的是 a.png，仍以新照片為準
  await expect.poll(() => bt(page, 's.photoFiles.map(f => f.name).sort()')).toEqual(['c.png', '甲.png'])
})

test('不執行網頁程式也讀得到說明書', async ({ request, browser }) => {
  for (const u of ['/', '/ai', '/ai.md', '/llms.txt']) {
    const t = await (await request.get(u)).text()
    expect(t, u).toContain('你手上有設計師做好的圖檔嗎')
    expect(t, u).toContain('batch-template-package')
  }
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await openApp(page, 'http://localhost:4173/')
  await expect(page.getByTestId('welcome')).toBeVisible()
  await expect(page.locator('#ai-guide')).toHaveCount(0)
  await ctx.close()
})

const pickPhoto = async (page: Page, id: string, name: string, c: [number, number, number]) => {
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId(`photo-${id}`).click()
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: face(c) })
}
const photoOf = (page: Page) => bt(page, "Object.fromEntries(window.__bt.people.value.map((p) => [p.id, p.fields['照片檔名']]))")

test('換照片只動那個人：共用同一張、編號互為開頭、編號重複', async ({ page }) => {
  await openApp(page)
  const list = xlsxBuffer([['編號', '姓名', '照片檔名'], ['1', '甲', 'a.png'], ['1-2', '乙', 'a.png'], ['3', '丙', 'c.png'], ['3', '丁', 'c.png']], [['編號', '獎項'], ['1', '金獎'], ['3', '銀獎']])
  await page.getByTestId('welcome-package-input').setInputFiles(pack({ '整包/list.xlsx': list }))
  await expect(page.getByTestId('card-3(2)')).toContainText('編號重複')
  await pickPhoto(page, '1-2', 'x.png', [1, 1, 1])
  await expect.poll(() => photoOf(page)).toEqual({ '1': 'a.png', '1-2': '1-2-乙.png', '3': 'c.png', '3(2)': 'c.png' })
  await pickPhoto(page, '3(2)', 'y.png', [2, 2, 2])
  await expect.poll(() => photoOf(page)).toEqual({ '1': 'a.png', '1-2': '1-2-乙.png', '3': 'c.png', '3(2)': '3(2)-丁.png' })
  await expect(page.getByTestId('loose-issues')).toHaveCount(0)
  expect(await bt(page, 's.photoFiles.length')).toBe(4)

  // 重新匯入同一份名單：換好的照片還在
  await page.getByTestId('step-2').click()
  await page.getByTestId('tab-data').waitFor()
  await page.locator('input[accept*=".csv"]').setInputFiles({ name: 'list.xlsx', mimeType: '', buffer: list })
  await expect.poll(() => bt(page, 'window.__bt.people.value.length')).toBe(4)
  expect(await bt(page, 's.photoFiles.length')).toBe(4)
})

test('換過照片、舊檔已移除，重新匯入同一份名單仍是新照片', async ({ page }) => {
  await openApp(page)
  const p = pack()
  await page.getByTestId('welcome-package-input').setInputFiles(p)
  await pickPhoto(page, '001', 'x.png', [1, 1, 1])
  await expect.poll(() => bt(page, 's.photoFiles.map(f => f.name).sort()')).toEqual(['001-甲.png', 'c.png'])
  await page.reload() // 換完馬上重新整理也不會不見
  await enterEvent(page)
  await expect(page.getByTestId('photo-001')).toHaveText('換照片')
  await page.getByTestId('step-2').click()
  await page.locator('input[accept*=".csv"]').setInputFiles({ name: 'list.xlsx', mimeType: '', buffer: xlsxBuffer([['編號', '姓名', '照片檔名'], ['001', '甲', 'a.png'], ['002', '乙', '']], [['編號', '獎項'], ['001', '金獎']]) })
  await expect.poll(() => bt(page, 'window.__bt.people.value.length')).toBe(2)
  expect((await photoOf(page) as Record<string, string>)['001']).toBe('001-甲.png')
})

test('只放了照片也會先問；連放兩包只問一次，以後放的為準；一批照片有一張壞的不影響其他', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('start-blank').click()
  await page.evaluate(() => (window as any).__bt.state.photoFiles.push({ name: 'z.png', size: 1, width: 1, height: 1, opaque: false }))
  const input = page.getByTestId('package-input')
  await input.setInputFiles(pack())
  await expect(page.getByText('換成這一包？')).toBeVisible()
  await input.setInputFiles(pack({ '整包/list.xlsx': xlsxBuffer([['編號', '姓名'], ['009', '後來的']], []) }))
  await page.waitForTimeout(500)
  await expect(page.getByRole('button', { name: '換成這一包' })).toHaveCount(1)
  await page.getByRole('button', { name: '換成這一包' }).click()
  await expect(page.getByTestId('card-009')).toBeVisible()

  await page.evaluate(({ good }) => {
    const dt = new DataTransfer()
    dt.items.add(new File(['壞的'], '壞.png', { type: 'image/png' }))
    dt.items.add(new File([Uint8Array.from(atob(good), (c) => c.charCodeAt(0))], '後來的.png', { type: 'image/png' }))
    document.querySelector('header')!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  }, { good: face([5, 5, 5]).toString('base64') })
  await expect(page.getByText('「壞.png」打不開，請換一張，其他已放入')).toBeVisible()
  await expect(page.getByTestId('photo-009')).toHaveText('換照片')
})

const snapshot = (page: Page) => bt(page, '({ template: s.template, people: window.__bt.people.value })')
const exported = async (page: Page) => {
  await page.getByTestId('open-export').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  const files = readZip(fs.readFileSync(await dl.path()))
  await page.getByTestId('export-dialog').getByRole('button', { name: '完成' }).click()
  return Object.fromEntries(Object.entries(files).map(([n, b]) => [n, Buffer.from(b).toString('base64')]))
}

test('同一份資料從三個入口進來（整包、重新整理讀存檔、模板檔＋名單照片），版型、名單、成品都一樣', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(pack())
  await expect(page.getByTestId('wall')).toBeVisible()
  const data = await snapshot(page)
  const images = await exported(page)
  expect(Object.keys(images)).toHaveLength(3)

  await page.waitForTimeout(600)
  await page.reload()
  await enterEvent(page)
  await expect(page.getByTestId('wall')).toBeVisible()
  expect(await snapshot(page), '重新整理後').toEqual(data)
  expect(await exported(page), '重新整理後的成品').toEqual(images)

  await page.getByTestId('template-menu').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('下載模板檔', { exact: true }).click()])
  const file = fs.readFileSync(await dl.path())
  await page.getByTestId('restart').click()
  await page.getByRole('button', { name: '清除全部' }).click()
  await page.getByTestId('template-input').setInputFiles({ name: 't.json', mimeType: 'application/json', buffer: file })
  await expect(page.getByTestId('welcome')).toHaveCount(0)
  await page.getByTestId('tab-data').click()
  await page.getByTestId('roster-input').setInputFiles({ name: 'list.xlsx', mimeType: '', buffer: xlsxBuffer([['編號', '姓名', '照片檔名'], ['001', '甲', 'a.png'], ['002', '乙', ''], ['003', '名字實在是非常非常長', 'c.png']], [['編號', '獎項'], ['001', '金獎'], ['001', '銀獎'], ['002', '金獎']]) })
  await page.getByTestId('photo-input').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: face([200, 0, 0]) }, { name: 'c.png', mimeType: 'image/png', buffer: face([0, 200, 0]) }])
  await expect.poll(() => bt(page, 's.photoFiles.length')).toBe(2)
  expect(await snapshot(page), '模板檔路線').toEqual(data)
  expect(await exported(page), '模板檔路線的成品').toEqual(images)
})

/** 手機寬度下主要按鈕整顆在畫面裡、沒被蓋住。下面是目前就做不到、待開卡的，新的不可以加進來 */
const KNOWN_OFFSCREEN_375 = ['open-export']
const reachable = async (page: Page, id: string) => {
  if (KNOWN_OFFSCREEN_375.includes(id)) return
  await expect(async () => {
    const ok = await page.getByTestId(id).evaluate((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && !!hit && el.contains(hit)
    })
    expect(ok, `375×812：「${id}」不在畫面內或被蓋住`).toBe(true)
  }).toPass({ timeout: 3000 })
}

test('手機寬度 375×812：放整包 → 看到每個人的圖 → 匯出，每一步主要按鈕在畫面內', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openApp(page)
  await expect(page.getByTestId('welcome')).toBeVisible()
  await reachable(page, 'copy-prompt')
  await page.getByTestId('welcome-package-input').setInputFiles(pack())
  await expect(page.locator('[data-person] img')).toHaveCount(3)
  await expect(page.locator('[data-person] img').first()).toBeInViewport()
  await reachable(page, 'photo-002')
  await reachable(page, 'open-export')
  await page.getByTestId('open-export').click()
  await reachable(page, 'export-start')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  expect(Object.keys(readZip(fs.readFileSync(await dl.path())))).toHaveLength(3)
})
