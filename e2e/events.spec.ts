import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { enterEvent, makePng, openApp, readZip, xlsxBuffer } from './helpers'
import * as XLSX from 'xlsx'

const face = (r: number, w = 60, h = 80) => makePng(w, h, (x) => [r, 40, 40, x < w / 2 ? 255 : 0])
const pack = (list: string[][], photos: string[] = [], extra: { awards?: Buffer; medals?: string[] } = {}) => ({
  name: 'p.zip', mimeType: 'application/zip',
  buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries({
    'template.json': Buffer.from(JSON.stringify({ format: 'batch-template-package', version: 1, width: 400, height: 600, layers: [{ type: 'photo', name: '人像', x: 0, y: 0, width: 60, height: 80 }, ...(extra.medals ? [{ type: 'medals', name: '獎牌', x: 0, y: 300, width: 400, height: 200 }] : [])] })),
    'list.xlsx': extra.awards ?? xlsxBuffer(list, []),
    ...Object.fromEntries(photos.map((n) => [`photos/${n}`, face(200)])),
    ...Object.fromEntries((extra.medals ?? []).map((n) => [`medals/${n}`, face(10)])),
  }).map(([k, v]) => [k, new Uint8Array(v)])))),
})
const names = (page: Page) => page.evaluate(() => (window as any).__bt.people.value.map((p: any) => p.name))
const put = async (page: Page, list: string[][], photos: string[] = []) => {
  await page.getByTestId('welcome-package-input').setInputFiles(pack(list, photos))
  await expect.poll(() => names(page)).toEqual(list.slice(1).map((r) => r[1]))
}
const create = async (page: Page, name: string, reuse = false) => {
  await page.getByTestId('event-name').fill(name)
  if (reuse) await page.getByTestId('event-reuse').check()
  await page.getByTestId('event-create').click()
}
const loaded = (page: Page) => page.waitForFunction(() => { const s = (window as any).__bt?.state; return !!s?.eventName && !s.busy })
const dbKeys = (page: Page, db: string) => page.evaluate((db) => new Promise<string[]>((res) => {
  const open = indexedDB.open(db)
  open.onsuccess = () => { const r = open.result.transaction('kv').objectStore('kv').getAllKeys(); r.onsuccess = () => { res(r.result.map(String).sort()); open.result.close() } }
}), db)
const OLD_KEYS = ['asset:a_old', 'meta', 'photo:001-舊人.png']
/** 在同一瞬間選好檔案（程式開始處理），再做 after 裡的事：人手快不到這樣，但時間點固定 */
const chooseThen = (page: Page, input: string, files: { name: string; bytes: number[] }[], after: 'switch' | 'sync' | 'nothing') =>
  page.evaluate(({ input, files, after }) => {
    const el = document.querySelector<HTMLInputElement>(`[data-testid="${input}"]`)!
    const dt = new DataTransfer()
    for (const f of files) dt.items.add(new File([new Uint8Array(f.bytes)], f.name, { type: 'image/png' }))
    el.files = dt.files
    el.dispatchEvent(new Event('change', { bubbles: true }))
    const s = (window as any).__bt.state
    if (after === 'switch') document.querySelector<HTMLButtonElement>('[data-testid="event-switch"]')!.click()
    if (after === 'sync') s.template = JSON.parse(JSON.stringify(s.template)) // 別的分頁有變時，版型整個換新
  }, { input, files, after })
const openNamed = async (page: Page, name: string) => {
  await page.getByTestId('event-open').filter({ hasText: name }).click()
  await loaded(page)
}

test('開新活動、切換、重名、沿用版型、刪整場', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('event-create').click()
  await expect(page.getByTestId('event-hint')).toHaveText('請先打活動名稱。')
  await expect(page.getByTestId('event-reuse')).toHaveCount(0)
  await create(page, '甲場')
  await expect(page.getByTestId('event-current')).toHaveText('甲場')
  await put(page, [['編號', '姓名'], ['001', '王甲']], ['001-王甲.png'])

  await page.getByTestId('event-switch').click()
  await create(page, ' 甲場 ')
  await expect(page.getByTestId('event-hint')).toContainText('已經有這一場了')
  await create(page, '乙場', true)
  await loaded(page)
  // 只帶版型：名單和照片是空的
  expect(await page.evaluate(() => { const s = (window as any).__bt.state; return [s.template.layers.length, s.rawRows.length, s.photoFiles.length] })).toEqual([1, 0, 0])

  await page.getByTestId('event-switch').click()
  await openNamed(page, '甲場')
  expect(await names(page)).toEqual(['王甲'])
  expect(await page.evaluate(() => (window as any).__bt.state.photoFiles.length)).toBe(1)

  await page.reload() // 重新打開一定先問是哪一場
  await expect(page.getByTestId('event-home')).toBeVisible()
  const row = page.getByTestId('event-row').filter({ hasText: '甲場' })
  await row.getByTestId('event-delete').click()
  await expect(page.getByText('名單、照片和版型會一起刪掉，救不回來。')).toBeVisible()
  await page.getByRole('button', { name: '先留著' }).click()
  await row.getByTestId('event-delete').click()
  await page.getByTestId('event-delete-confirm').click()
  await expect(page.getByTestId('event-row')).toHaveCount(1)
  const keys = [...await dbKeys(page, 'batch-template'), ...await dbKeys(page, 'batch-template-events')]
  expect(keys.filter((k) => k.startsWith('photo:') || k.includes(':photo:'))).toEqual([])
  expect(keys.filter((k) => k.endsWith('meta'))).toHaveLength(1)
})

/** 照分活動之前的版本存的樣子，直接寫進舊資料庫 */
async function seedOld(page: Page) {
  const photo = [...face(200)], asset = [...face(90, 40, 40)]
  await page.evaluate(async ({ photo, asset }) => {
    const png = (a: number[]) => new Blob([new Uint8Array(a)], { type: 'image/png' })
    const style = { x: 0, y: 0, rotation: 0, visible: true, locked: false }
    // 分活動之前的版本存的樣子
    const meta = {
      v: 1,
      template: { width: 400, height: 600, layers: [{ ...style, id: 'p', type: 'photo', name: '人像', width: 60, height: 80 }, { ...style, id: 'i', type: 'image', name: '底圖', assetId: 'a_old', width: 40, height: 40 }], assets: [{ id: 'a_old', name: '底圖.png', mime: 'image/png' }], fonts: [] },
      headers: ['編號', '姓名'], rawRows: [{ 編號: '001', 姓名: '舊人' }], awardRows: [], idColumn: '編號', nameColumn: '姓名', rosterName: '舊名單.xlsx',
      photoFiles: [{ name: '001-舊人.png', size: 1, width: 60, height: 80, opaque: false }], overrides: { '001': { p: { dx: 5, dy: 0, scale: 1 } } }, currentPersonId: '001',
    }
    await new Promise<void>((res, rej) => {
      const open = indexedDB.open('batch-template')
      open.onupgradeneeded = () => open.result.createObjectStore('kv')
      open.onsuccess = () => {
        const t = open.result.transaction('kv', 'readwrite'), s = t.objectStore('kv')
        s.put(meta, 'meta'); s.put(png(photo), 'photo:001-舊人.png'); s.put(png(asset), 'asset:a_old')
        t.oncomplete = () => { open.result.close(); res() }
        t.onerror = () => rej(t.error)
      }
    })
  }, { photo, asset })
}

test('舊版存著的內容變成第一場，原本的鍵原封不動', async ({ page }) => {
  await page.goto('/favicon.svg') // 同一個網址，但先不讓程式跑起來
  await seedOld(page)
  await page.goto('/')
  await expect(page.getByTestId('event-row')).toHaveCount(1)
  await expect(page.getByTestId('event-row')).toContainText('第一場活動')
  await expect(page.getByTestId('event-row')).toContainText('1 人')
  await openNamed(page, '第一場活動')
  expect(await names(page)).toEqual(['舊人'])
  expect(await page.evaluate(() => { const { state: s, assets, assetInfo } = (window as any).__bt; return [s.photoFiles.length, !!assets.photo('001'), !!assetInfo('a_old'), s.overrides['001'].p.dx, s.template.medals.length] })).toEqual([1, true, true, 5, 0])
  // 另開一場再刪掉第一場，重新打開不會又長回來
  await page.getByTestId('event-switch').click()
  await page.getByTestId('event-delete').click()
  await page.getByTestId('event-delete-confirm').click()
  await expect(page.getByTestId('event-row')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('event-home')).toBeVisible()
  await expect(page.getByTestId('event-row')).toHaveCount(0)
})

test('同一場開兩個分頁：另一頁自己更新，各改各的不互相蓋掉，被刪掉就回選活動', async ({ context, page: a }) => {
  await openApp(a)
  await put(a, [['編號', '姓名'], ['001', '王甲'], ['002', '王乙']])
  const b = await context.newPage()
  await openApp(b)
  const read = (p: Page) => p.evaluate(() => { const s = (window as any).__bt.state; return { x: s.template.layers[0].x, y: s.template.layers[0].y, layers: s.template.layers.length, photos: s.photoFiles.map((f: any) => f.name).sort(), name: s.rawRows[0]['姓名'] } })
  // A 改位置、同一瞬間 B 改另一個值
  await Promise.all([
    a.evaluate(() => { (window as any).__bt.state.template.layers[0].x = 11 }),
    b.evaluate(() => { (window as any).__bt.state.template.layers[0].y = 22 }),
  ])
  for (const p of [a, b]) await expect.poll(() => read(p)).toMatchObject({ x: 11, y: 22 })
  // A 放照片、B 改姓名；B 的畫面也讀得到 A 放的圖
  await a.getByTestId('view-edit').click()
  await a.getByTestId('tab-data').click()
  await a.getByTestId('photo-input').setInputFiles([{ name: '001-王甲.png', mimeType: 'image/png', buffer: face(200) }])
  await b.evaluate(() => { (window as any).__bt.state.rawRows[0]['姓名'] = '王丙' })
  for (const p of [a, b]) await expect.poll(() => read(p)).toMatchObject({ photos: ['001-王甲.png'], name: '王丙' })
  await expect.poll(() => b.evaluate(() => (window as any).__bt.state.photoFiles.length && !!(window as any).__bt.assets.photo('001'))).toBe(true)
  // 移掉的不會被另一頁帶回來
  await a.getByTestId('photos-remove-all').click()
  await b.evaluate(() => { (window as any).__bt.state.template.layers[0].x = 33 })
  for (const p of [a, b]) await expect.poll(() => read(p)).toMatchObject({ photos: [], x: 33 })
  await a.waitForTimeout(1500)
  expect(await read(a)).toEqual(await read(b))

  await a.getByTestId('event-switch').click()
  await a.getByTestId('event-delete').click()
  await a.getByTestId('event-delete-confirm').click()
  await expect(b.getByTestId('event-notice')).toContainText('在另一個分頁刪掉了')
  await b.evaluate(() => { (window as any).__bt.state.template.width = 999 })
  await b.waitForTimeout(1000)
  await a.reload()
  await expect(a.getByTestId('event-home')).toBeVisible()
  await expect(a.getByTestId('event-row')).toHaveCount(0)
})

test('匯出中又放進新的內容：這次匯出的是按下時的那份', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('load-demo').click()
  await expect(page.getByTestId('welcome')).toHaveCount(0, { timeout: 60_000 })
  await page.getByTestId('open-export').click()
  const download = page.waitForEvent('download', { timeout: 120_000 })
  await page.getByTestId('export-start').click()
  await expect(page.getByTestId('export-progress')).toBeVisible()
  await page.evaluate(() => { const s = (window as any).__bt.state; s.rawRows = [...s.rawRows, { ...s.rawRows[0], 編號: '999', 姓名: '後來的人' }]; for (const r of s.rawRows) r['姓名'] += '改' })
  const files = Object.keys(readZip(readFileSync((await (await download).path())!)))
  expect(files).toHaveLength(12)
  expect(files.filter((f) => f.includes('改') || f.includes('999'))).toEqual([])
})

test('照片沒錯：那一張的提醒消失，重開還是消失；換照片檔內容要再確認', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(pack([['編號', '姓名'], ['001', '王乙'], ['002', '王甲']], ['001-王甲.png', '002-王乙.png']))
  await expect(page.getByTestId('card-001')).toContainText('照片可能放錯人')
  await page.getByTestId('photo-ok-001').click()
  await expect(page.getByTestId('card-001')).not.toContainText('照片可能放錯人')
  await expect(page.getByTestId('card-002')).toContainText('照片可能放錯人')
  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-issues').click()
  await page.getByTestId('photo-ok').click()
  await expect(page.getByTestId('issue-wrongName')).toHaveCount(0)
  await page.reload()
  await enterEvent(page)
  await expect(page.getByTestId('issues-btn').or(page.getByTestId('card-001'))).toBeVisible()
  await expect(page.getByText('照片可能放錯人')).toHaveCount(0)
  await page.evaluate(() => { (window as any).__bt.state.view = 'edit' })
  await page.getByTestId('tab-data').click()
  await page.getByTestId('photo-input').setInputFiles([{ name: '001-王甲.png', mimeType: 'image/png', buffer: face(5) }])
  await page.getByTestId('tab-issues').click()
  await expect(page.getByTestId('issue-wrongName')).toHaveCount(1)
})

test('讀不到獎項：當場選工作表和欄位', async ({ page }) => {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['編號', '姓名'], ['001', '甲']]), '名單')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['代號', '得什麼'], ['001', '金獎']]), '表揚')
  const awards = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(pack([], ['001-甲.png'], { awards, medals: ['金獎.png'] }))
  await page.getByTestId('go-award-pick').click()
  const pick = async (id: string, option: string) => {
    await page.getByTestId(id).click()
    await page.locator('.n-base-select-option:visible').filter({ hasText: option }).click()
    await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0) // 等選單收掉再開下一個
  }
  await expect(page.getByTestId('award-pick')).toContainText('沒有讀到獎項')
  await pick('award-id', '代號')
  await pick('award-column', '得什麼')
  await expect(page.getByTestId('roster-summary')).toContainText('獎項 1 筆')
  await expect(page.getByTestId('issues-btn')).toContainText('沒有問題')
  await page.reload()
  await enterEvent(page)
  expect(await page.evaluate(() => (window as any).__bt.people.value[0].awards.map((a: any) => a.name))).toEqual(['金獎'])
})

test('清掉或放照片到一半就換場：做完才離開，不會動到別場', async ({ page }) => {
  await page.goto('/favicon.svg')
  await seedOld(page)
  await page.goto('/')
  await create(page, '乙場')
  await loaded(page)
  await put(page, [['編號', '姓名'], ['001', '舊人']], ['001-舊人.png'])
  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-data').click()
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="photos-remove-all"]')!.click()
    document.querySelector<HTMLButtonElement>('[data-testid="event-switch"]')!.click()
  })
  await expect(page.getByTestId('event-home')).toBeVisible()
  expect(await dbKeys(page, 'batch-template')).toEqual(OLD_KEYS)
  await openNamed(page, '乙場')
  expect(await page.evaluate(() => (window as any).__bt.state.photoFiles.length)).toBe(0)

  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-data').click()
  const many = Array.from({ length: 8 }, (_, i) => ({ name: `新${i}.png`, bytes: [...face(i * 20, 600, 800)] }))
  await chooseThen(page, 'photo-input', many, 'switch')
  await expect(page.getByTestId('event-home')).toBeVisible({ timeout: 30_000 })
  expect(await dbKeys(page, 'batch-template')).toEqual(OLD_KEYS)
  await openNamed(page, '乙場')
  expect(await page.evaluate(() => (window as any).__bt.state.photoFiles.length)).toBe(8)
})

test('放照片到一半，這場在另一個分頁被刪掉：停手，別場不受影響', async ({ context, page: a }) => {
  await a.goto('/favicon.svg')
  await seedOld(a)
  await a.goto('/')
  await create(a, '乙場')
  await loaded(a)
  await put(a, [['編號', '姓名'], ['001', '舊人']])
  const b = await context.newPage()
  await b.goto('/')
  await a.getByTestId('view-edit').click()
  await a.getByTestId('tab-data').click()
  const many = Array.from({ length: 60 }, (_, i) => ({ name: i ? `新${i}.png` : '001-舊人.png', bytes: [...face(i * 4, 900, 1200)] }))
  await chooseThen(a, 'photo-input', many, 'nothing')
  const row = b.getByTestId('event-row').filter({ hasText: '乙場' })
  await row.getByTestId('event-delete').click()
  await b.getByTestId('event-delete-confirm').click()
  await expect(a.getByTestId('event-notice')).toContainText('在另一個分頁刪掉了', { timeout: 60_000 })
  await a.waitForTimeout(3000)
  expect(await dbKeys(a, 'batch-template')).toEqual(OLD_KEYS)
  expect(await dbKeys(a, 'batch-template-events')).toEqual(['events'])
  await openNamed(a, '第一場活動')
  expect(await a.evaluate(() => { const s = (window as any).__bt.state; return [s.photoFiles.length, s.photoFiles[0].width] })).toEqual([1, 60])
})

/** 舊版網頁的「重新開始」「放入整包」：清掉整個舊資料庫，再寫自己的內容 */
const oldVersionWrites = (page: Page, name: string | null) => page.evaluate((name) => new Promise<void>((res) => {
  const open = indexedDB.open('batch-template')
  open.onupgradeneeded = () => open.result.createObjectStore('kv')
  open.onsuccess = () => {
    const t = open.result.transaction('kv', 'readwrite'), s = t.objectStore('kv')
    s.clear()
    if (name) s.put({ v: 1, template: { width: 400, height: 600, layers: [], assets: [], fonts: [] }, headers: ['編號', '姓名'], rawRows: [{ 編號: '001', 姓名: name }], awardRows: [], idColumn: '編號', nameColumn: '姓名', rosterName: 'a.xlsx', photoFiles: [], overrides: {}, currentPersonId: '001' }, 'meta')
    t.oncomplete = () => { open.result.close(); res() }
  }
}), name)

test('舊版網頁清掉整個舊資料庫，其他場還在；舊版後來做的內容也看得到', async ({ page }) => {
  await openApp(page)
  await put(page, [['編號', '姓名'], ['001', '王甲']], ['001-王甲.png'])
  await oldVersionWrites(page, null)
  await page.reload()
  await expect(page.getByTestId('event-row')).toHaveCount(1)
  await openNamed(page, '測試活動')
  expect(await page.evaluate(() => (window as any).__bt.state.photoFiles.length)).toBe(1)
  // 清單已經有了之後，舊版又做了東西
  await oldVersionWrites(page, '舊版人')
  await page.reload()
  await expect(page.getByTestId('event-row')).toHaveCount(2)
  await openNamed(page, '第一場活動')
  expect(await names(page)).toEqual(['舊版人'])
  // 在新版刪掉第一場之後，舊版又做了東西，照樣看得到
  await page.getByTestId('event-switch').click()
  const row = page.getByTestId('event-row').filter({ hasText: '第一場活動' })
  await row.getByTestId('event-delete').click()
  await page.getByTestId('event-delete-confirm').click()
  await expect(page.getByTestId('event-row')).toHaveCount(1)
  await oldVersionWrites(page, '又一個')
  await page.reload()
  await openNamed(page, '第一場活動')
  expect(await names(page)).toEqual(['又一個'])
})

test('存不進去時不會默默離開', async ({ page }) => {
  await openApp(page)
  await put(page, [['編號', '姓名'], ['001', '王甲']])
  await page.evaluate(() => {
    const real = IDBObjectStore.prototype.put
    ;(window as any).__full = true
    IDBObjectStore.prototype.put = function (...args) {
      if ((window as any).__full) throw new DOMException('full', 'QuotaExceededError')
      return real.apply(this, args)
    }
    ;(window as any).__bt.state.rawRows[0]['姓名'] = '改過'
  })
  await expect(page.getByTestId('save-failed')).toBeVisible()
  await page.getByTestId('event-switch').click()
  await expect(page.getByText('剛剛的變動沒有存到').first()).toBeVisible()
  const stay = page.getByRole('button', { name: '留在這一場' })
  await expect(stay).toHaveClass(/n-button--warning-type/)
  await expect(page.getByRole('button', { name: '仍要離開' })).not.toHaveClass(/n-button--warning-type/)
  await stay.click()
  expect(await names(page)).toEqual(['改過'])
  await page.evaluate(() => { (window as any).__full = false })
  await page.getByTestId('event-switch').click()
  await openNamed(page, '測試活動')
  expect(await names(page)).toEqual(['改過'])
  await expect(page.getByTestId('save-failed')).toHaveCount(0)
})

test('加圖片到一半版型整個換新：圖還是放得進那個框', async ({ page }) => {
  await openApp(page)
  await put(page, [['編號', '姓名'], ['001', '王甲']])
  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-layers').click()
  await chooseThen(page, 'image-input', [{ name: '彩帶.png', bytes: [...face(120, 600, 800)] }], 'sync')
  await expect.poll(() => page.evaluate(() => { const l = (window as any).__bt.state.template.layers.at(-1); return [l.name, !!l.assetId] })).toEqual(['彩帶', true])
})

test('沿用版型可以挑哪一場，預設是上一次那場', async ({ page }) => {
  await page.goto('/')
  await create(page, '甲場')
  await loaded(page)
  await page.evaluate(() => { (window as any).__bt.state.template.width = 111 })
  await page.getByTestId('event-switch').click()
  await expect(page.getByTestId('event-reuse-from')).toHaveCount(0) // 只有一場不出現選單
  await create(page, '乙場')
  await loaded(page)
  await page.evaluate(() => { (window as any).__bt.state.template.width = 222 })
  await page.getByTestId('event-switch').click()
  const from = page.getByTestId('event-reuse-from')
  const width = () => page.evaluate(() => (window as any).__bt.state.template.width)
  await expect(from.locator('option:checked')).toHaveText('乙場')
  await create(page, '丙場', true)
  await loaded(page)
  expect(await width()).toBe(222)
  await page.getByTestId('event-switch').click()
  await from.selectOption({ label: '甲場' })
  await expect(page.getByTestId('event-reuse')).toBeChecked()
  await create(page, '丁場')
  await loaded(page)
  expect(await width()).toBe(111)
})
