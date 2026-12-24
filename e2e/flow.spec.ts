import { expect, test } from '@playwright/test'
import { loadDemoViaUi, makePng, readZip, stageBox, watchExternalRequests, webpSize, xlsxBuffer } from './helpers'
import * as fs from 'node:fs'

const bt = (page: import('@playwright/test').Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)

test('主流程：載入示範 → 換人 → 單人微調 → 匯出 zip；全程沒有對外請求', async ({ page }) => {
  const external = watchExternalRequests(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  // 首頁：請 AI 準備 → 把整包放進來
  await page.goto('/')
  await expect(page.getByTestId('ai-prompt')).toContainText('/ai')
  await expect(page.getByTestId('welcome')).toContainText('把整包放進來')
  await page.getByTestId('load-demo').click()
  await expect(page.getByTestId('welcome')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.getByTestId('issues-btn')).toContainText('沒有問題', { timeout: 30_000 })
  expect(await bt(page, 's.template.layers.length')).toBe(10)
  expect(await bt(page, 'window.__bt.people.value.length')).toBe(12)

  // 換人：下拉選單
  await page.getByTestId('person-select').click()
  await page.getByText('004　黃雅婷').click()
  expect(await bt(page, 's.currentPersonId')).toBe('004')
  // 快捷鈕
  await page.getByTestId('q-medals').click()
  expect(await bt(page, 's.currentPersonId')).toBe('002') // 9 顆
  await page.getByTestId('q-name').click()
  expect(await bt(page, 's.currentPersonId')).toBe('005') // 第一個 4 字名
  await page.getByTestId('q-nophoto').click() // 沒人缺照片，維持原人
  expect(await bt(page, 's.currentPersonId')).toBe('005')

  // 單人微調：照片拖動只存成這個人的覆寫
  await page.getByTestId('q-medals').click()
  const before = JSON.stringify(await bt(page, 's.template.layers.find(l => l.type === "photo")'))
  await page.getByTestId('solo-switch').click()
  await expect(page.getByTestId('solo-banner')).toContainText('正在單獨調整：陳美麗')
  const box = await stageBox(page)
  const k = box.width / 1440
  const sx = box.x + 700 * k, sy = box.y + 500 * k
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  await page.mouse.move(sx + 60, sy + 40, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => bt(page, 'Object.keys(s.overrides)')).toEqual(['002'])
  const ov = (await bt(page, 's.overrides["002"].l_photo')) as { dx: number; dy: number; scale: number }
  expect(ov.dx).toBeGreaterThan(100) // 60 螢幕像素 ÷ 縮放比例
  expect(ov.dy).toBeGreaterThan(60)
  expect(JSON.stringify(await bt(page, 's.template.layers.find(l => l.type === "photo")'))).toBe(before) // 模板沒變
  await page.screenshot({ path: 'test-results/solo.png' })
  // 還原
  await page.getByTestId('solo-reset').click()
  expect(await bt(page, 'Object.keys(s.overrides)')).toEqual([])
  await page.waitForTimeout(500) // 等畫面重畫完
  // 再微調一次，讓匯出帶有覆寫
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  await page.mouse.move(sx + 30, sy, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => bt(page, 'Object.keys(s.overrides)')).toEqual(['002'])
  await page.getByTestId('solo-switch').click()
  await expect(page.getByTestId('solo-banner')).toHaveCount(0)

  // 匯出 zip
  await page.getByTestId('open-export').click()
  await expect(page.getByTestId('export-dialog')).toContainText('共 12 張')
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120_000 }),
    page.getByTestId('export-start').click(),
  ])
  const path = await download.path()
  const files = readZip(fs.readFileSync(path!))
  const names = Object.keys(files).sort()
  expect(names).toHaveLength(12)
  expect(names[0]).toBe('001-王小明.webp')
  expect(names).toContain('002-陳美麗.webp')
  for (const n of names) {
    const sz = webpSize(files[n])
    expect(sz, n).toEqual({ w: 1440, h: 2160 })
  }
  await expect(page.getByTestId('export-done')).toBeVisible()

  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('圖層：新增、隱藏、鎖定、排序、刪除；文字樣式', async ({ page }) => {
  await loadDemoViaUi(page)
  const names = () => bt(page, 's.template.layers.map(l => l.name)') as Promise<string[]>
  await page.getByTestId('add-text').click()
  expect((await names()).at(-1)).toBe('文字 5')
  await expect(page.getByTestId('props-panel')).toContainText('文字樣式')
  // 上下排序
  await page.getByTestId('layer-down').click()
  expect((await names()).at(-2)).toBe('文字 5')
  await page.getByTestId('layer-up').click()
  expect((await names()).at(-1)).toBe('文字 5')
  // 隱藏與鎖定
  await page.getByTestId('vis-文字 5').click()
  expect(await bt(page, 's.template.layers.at(-1).visible')).toBe(false)
  await page.getByTestId('lock-文字 5').click()
  expect(await bt(page, 's.template.layers.at(-1).locked')).toBe(true)
  // 漸層、直排
  await page.getByTestId('paint-gradient').click()
  expect(await bt(page, 's.template.layers.at(-1).style.fill.kind')).toBe('gradient')
  await page.getByTestId('text-advanced').locator('summary').click()
  await page.getByTestId('vertical-switch').click()
  expect(await bt(page, 's.template.layers.at(-1).style.vertical')).toBe(true)
  // 綁欄位：下拉列出所有欄名
  await page.getByTestId('bind-select').click()
  for (const h of ['編號', '姓名', '地區', '事業部', '職稱']) await expect(page.locator('.n-base-select-option', { hasText: `名單欄位：${h}` })).toBeVisible()
  await page.locator('.n-base-select-option', { hasText: '名單欄位：地區' }).click()
  expect(await bt(page, 's.template.layers.at(-1).bind')).toBe('地區')
  // 上傳字型（woff2）
  const font = 'node_modules/@fontsource/noto-sans-tc/files/noto-sans-tc-119-400-normal.woff2'
  await page.getByTestId('font-input').setInputFiles(font)
  await expect.poll(() => bt(page, 's.template.fonts.length')).toBe(1)
  expect(await bt(page, 's.template.layers.at(-1).style.fontFamily')).toContain('上傳字型')
  // 刪除（有確認）
  await page.getByTestId('layer-delete').click()
  await page.getByRole('dialog').getByRole('button', { name: '刪除' }).click()
  expect((await names()).includes('文字 5')).toBe(false)
})

test('異常清單：缺照片、沒去背、解析度不足、文字太長、獎項對不到人、照片對到多人', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('tab-data').click()
  // 移除示範照片，改放自己造的
  await page.getByTestId('photos-remove-all').click()
  const opaque = makePng(64, 64, () => [200, 100, 50, 255])
  const small = makePng(64, 64, (x, y) => (x > 8 && x < 56 && y > 8 ? [50, 90, 200, 255] : [0, 0, 0, 0]))
  const good = makePng(900, 1100, (x, y) => (x > 100 && x < 800 && y > 100 ? [50, 90, 200, 255] : [0, 0, 0, 0]))
  const people = [
    ['編號', '姓名', '地區', '事業部', '職稱', '照片檔名'],
    ['A1', '甲', '北', '一部', '經理', ''],
    ['A2', '乙', '北', '一部', '經理', ''],
    ['A3', '丙', '北', '一部', '經理', ''],
    ['A4', '丁', '北', '一部', '經理', ''],
    ['A5', '一二三四五六七八九十一二三四五六七八九十一二三四', '北', '一部', '經理', 'good.png'],
    ['A6', '共用', '北', '一部', '經理', 'good.png'],
  ]
  await page.getByTestId('roster-input').setInputFiles({ name: '名單.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsxBuffer(people, [['編號', '獎項'], ['A1', '榮譽'], ['ZZ', '無主']]) })
  await page.getByTestId('photo-input').setInputFiles([
    { name: 'A1-甲.png', mimeType: 'image/png', buffer: opaque },
    { name: 'A2_乙.png', mimeType: 'image/png', buffer: small },
    { name: 'good.png', mimeType: 'image/png', buffer: good },
    { name: '路人.png', mimeType: 'image/png', buffer: good },
  ])
  await page.getByTestId('tab-issues').click()
  const panel = page.getByTestId('issues-panel')
  await expect(panel).toContainText('缺照片', { timeout: 30_000 })
  for (const t of ['缺照片', '沒去背', '照片太小', '文字太長', '獎項對不到人', '照片對到多人', '照片對不到人', '找不到獎牌圖：榮譽', '獎牌圖沒有人用到']) await expect(panel).toContainText(t)
  // 點一項跳到那個人
  await page.getByTestId('issue-missingPhoto').first().click()
  expect(['A3', 'A4']).toContain(await bt(page, 's.currentPersonId'))
  await page.getByTestId('issue-opaquePhoto').click()
  expect(await bt(page, 's.currentPersonId')).toBe('A1')
  await page.getByTestId('issue-textOverflow').first().click()
  expect(await bt(page, 's.currentPersonId')).toBe('A5')
  await page.screenshot({ path: 'test-results/issues.png' })
})

test('自動存檔：重新整理不遺失；模板檔下載與載入；清除全部要確認', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.evaluate(() => { const s = (window as any).__bt.state; s.currentPersonId = '003'; s.overrides['003'] = { l_photo: { dx: 10, dy: 20, scale: 1.1 } } })
  await page.waitForTimeout(1200) // 等自動存檔
  await page.reload()
  await page.waitForFunction(() => (window as any).__bt?.state.ready)
  await expect(page.getByTestId('issues-btn')).toContainText(/沒有問題|個問題/, { timeout: 30_000 })
  await expect(page.getByTestId('welcome')).toHaveCount(0)
  expect(await bt(page, 's.currentPersonId')).toBe('003')
  expect(await bt(page, 's.overrides["003"].l_photo.scale')).toBe(1.1)
  expect(await bt(page, 's.photoFiles.length')).toBe(12)

  // 下載模板檔
  await page.getByTestId('template-menu').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('下載模板檔', { exact: true }).click()])
  const text = fs.readFileSync((await dl.path())!, 'utf8')
  const json = JSON.parse(text)
  expect(json.template.layers).toHaveLength(10)
  expect(json.template.assets).toHaveLength(14) // 4 張素材＋10 張獎牌圖
  expect(json.template.medals).toHaveLength(10) // 獎牌圖庫跟著模板檔走
  expect(json.template.assets[0].data.startsWith('data:image/')).toBe(true)

  // 清除（要確認）
  await page.getByTestId('restart').click()
  await page.getByRole('button', { name: '先不要' }).click()
  expect(await bt(page, 's.template.layers.length')).toBe(10)
  await page.getByTestId('restart').click()
  await page.getByRole('button', { name: '清除全部' }).click()
  await expect(page.getByTestId('welcome')).toBeVisible()
  await page.reload()
  await page.waitForFunction(() => (window as any).__bt?.state.ready)
  await expect(page.getByTestId('welcome')).toBeVisible() // 清掉後重新整理不會復活

  // 載入模板檔
  await page.getByTestId('template-input').setInputFiles({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await expect(page.getByTestId('welcome')).toHaveCount(0)
  expect(await bt(page, 's.template.layers.length')).toBe(10)
  expect(await bt(page, 's.template.assets.length')).toBe(14)
  expect(await bt(page, 's.template.medals.length')).toBe(10)
  expect(await bt(page, 'window.__bt.assets.medal("卓越金獎") != null')).toBe(true)
})

test('瀏覽器不支援 WebP 時提示並改用 JPG，匯出的檔案是 JPG', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL = function (type?: string, q?: number) {
      return type === 'image/webp' ? 'data:image/png;base64,AAAA' : orig.call(this, type, q)
    }
  })
  await loadDemoViaUi(page)
  await page.getByTestId('open-export').click()
  await expect(page.getByTestId('export-dialog')).toContainText('這個瀏覽器不支援輸出 WebP')
  await expect(page.getByTestId('fmt-webp')).toBeDisabled()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  const files = readZip(fs.readFileSync((await download.path())!))
  const names = Object.keys(files)
  expect(names).toHaveLength(12)
  expect(names.every((n) => n.endsWith('.jpg'))).toBe(true)
  expect([...files[names[0]].slice(0, 3)]).toEqual([0xff, 0xd8, 0xff])
})

test('匯出可以取消', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('start-blank').waitFor()
  await page.evaluate(() => (window as any).__bt.loadDemo({ count: 60 }))
  await page.getByTestId('open-export').click()
  await page.getByTestId('export-start').click()
  await page.getByTestId('export-cancel').click()
  await expect(page.getByTestId('export-dialog')).toContainText('已取消')
})

/** 匯出圖裡接近某個顏色的像素數 */
const colorPixels = (page: import('@playwright/test').Page, bytes: Uint8Array, rgb: number[]) =>
  page.evaluate(async ({ b64, rgb }) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]))
    const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!
    ctx.drawImage(bmp, 0, 0)
    const d = ctx.getImageData(0, 0, bmp.width, bmp.height).data
    let n = 0
    for (let i = 0; i < d.length; i += 4) if (rgb.every((v, k) => Math.abs(d[i + k] - v) < 30)) n++
    return n
  }, { b64: Buffer.from(bytes).toString('base64'), rgb })

test('外行路線：不載入示範，從空白用自己的圖和名單做到匯出，成品裡看得到每一樣素材', async ({ page }) => {
  const png = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer })
  const solid = (w: number, h: number, c: number[]) => makePng(w, h, () => [c[0], c[1], c[2], 255])
  const person = (c: number[]) => makePng(450, 600, (x) => (x < 75 || x > 375 ? [0, 0, 0, 0] : [c[0], c[1], c[2], 255]))
  const BG = [20, 40, 90], RED = [210, 30, 30], PINK = [220, 40, 200], GREEN = [20, 220, 40], WHITE = [255, 255, 255]

  await page.goto('/')
  await page.getByTestId('start-blank').click()
  // 版面改成自己要的大小
  for (const [id, v] of [['canvas-w', '600'], ['canvas-h', '900']]) {
    const input = page.getByTestId(id).locator('input')
    await input.fill(v)
    await input.blur()
  }
  await page.getByTestId('image-input').setInputFiles(png('背景.png', solid(600, 900, BG)))
  await page.getByTestId('add-photo').click()
  await page.getByTestId('add-medal').click()
  await page.getByTestId('tab-data').click()
  await page.getByTestId('roster-input').setInputFiles({ name: '名單.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsxBuffer([['編號', '姓名'], ['1', '甲甲甲'], ['2', '乙乙乙']], [['編號', '獎項'], ['1', '金獎'], ['2', '金獎']]) })
  await page.getByTestId('place-姓名').click()
  await page.getByTestId('photo-input').setInputFiles([png('1-甲甲甲.png', person(RED)), png('2-乙乙乙.png', person(PINK))])
  await page.getByTestId('medal-input').setInputFiles([png('金獎.png', solid(200, 120, GREEN))])
  await expect(page.getByTestId('issues-btn')).toContainText('沒有問題', { timeout: 30_000 })

  await page.getByTestId('open-export').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-start').click()])
  const files = readZip(fs.readFileSync((await download.path())!))
  expect(Object.keys(files).sort()).toEqual(['1-甲甲甲.webp', '2-乙乙乙.webp'])
  for (const [name, own, other] of [['1-甲甲甲.webp', RED, PINK], ['2-乙乙乙.webp', PINK, RED]] as const) {
    expect(webpSize(files[name]), name).toEqual({ w: 600, h: 900 })
    expect(await colorPixels(page, files[name], BG), `${name} 背景`).toBeGreaterThan(100_000)
    expect(await colorPixels(page, files[name], own), `${name} 自己的照片`).toBeGreaterThan(50_000)
    expect(await colorPixels(page, files[name], other), `${name} 不該有別人的照片`).toBeLessThan(100)
    expect(await colorPixels(page, files[name], GREEN), `${name} 獎牌圖`).toBeGreaterThan(3000)
    expect(await colorPixels(page, files[name], WHITE), `${name} 姓名文字`).toBeGreaterThan(200)
  }
})

test('沒有東西可存時不攔著人離開：剛開、剛開始沒改、改過（已自動存檔）都能直接關，再開還在', async ({ context }) => {
  const dialogs: string[] = []
  const open = async () => {
    const page = await context.newPage()
    page.on('dialog', (d) => { dialogs.push(d.type()); void d.accept() })
    await page.goto('/')
    await page.waitForFunction(() => (window as any).__bt?.state.ready)
    return page
  }
  const close = async (page: import('@playwright/test').Page) => {
    await page.locator('header').click({ position: { x: 3, y: 3 } }) // 瀏覽器要使用者點過才會跳離開提醒
    await Promise.all([page.waitForEvent('close'), page.close({ runBeforeUnload: true })])
  }
  await close(await open()) // 首頁，什麼都還沒有
  let page = await open()
  await page.getByTestId('start-blank').click() // 剛開始、還沒改
  await close(page)
  page = await open()
  await page.getByTestId('start-blank').click()
  await page.getByTestId('add-text').click()
  await page.waitForTimeout(1200) // 等自動存檔
  await close(page)
  page = await open()
  expect(await page.evaluate(() => (window as any).__bt.state.template.layers.length)).toBe(1)
  expect(dialogs).toEqual([])
})
