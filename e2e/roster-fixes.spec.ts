import { expect, test, type Page } from '@playwright/test'
import { zipSync } from 'fflate'
import { makePng, xlsxBuffer, openApp } from './helpers'

const face = (rgb: [number, number, number]) => makePng(60, 80, (x) => [...rgb, x < 30 ? 255 : 0])

/** 自訂名單、獎項與照片檔名的整包 */
const custom = (list: string[][], photos: string[], awards: string[][] = [], medals: string[] = []) => ({
  name: 'custom.zip', mimeType: 'application/zip',
  buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries({
    'template.json': Buffer.from(JSON.stringify({ format: 'batch-template-package', version: 1, width: 400, height: 600, layers: [{ type: 'photo', name: '人像', x: 0, y: 0, width: 60, height: 80 }, ...(medals.length ? [{ type: 'medals', name: '獎牌', x: 0, y: 300, width: 400, height: 200 }] : [])] })),
    'list.xlsx': xlsxBuffer(list, awards),
    ...Object.fromEntries(photos.map((n) => [`photos/${n}`, face([200, 0, 0])])),
    ...Object.fromEntries(medals.map((n) => [`medals/${n}`, face([0, 0, 200])])),
  }).map(([k, v]) => [k, new Uint8Array(v)])))),
})
const openIssues = async (page: Page) => {
  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-issues').click()
}

test('照片檔名寫的是別人的姓名：列為問題', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(custom([['編號', '姓名'], ['001', '王乙'], ['002', '王甲']], ['001-王甲.png', '002-正面.png']))
  await expect(page.getByTestId('card-001')).toContainText('照片可能放錯人')
  await openIssues(page)
  await expect(page.getByTestId('issue-wrongName')).toHaveCount(1)
  await expect(page.getByTestId('issue-wrongName')).toContainText('照片檔名寫的是「王甲」，請確認是不是這個人的照片')
  await expect(page.getByTestId('issues-btn')).toContainText('1 個問題')
})

test('有獎項資料卻一個都沒讀到、或有獎牌區卻全體沒獎：算一個問題', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(custom([['編號', '姓名'], ['001', '甲']], ['001-甲.png'], [['編號', '得什麼'], ['001', '金獎']], ['金獎.png']))
  await openIssues(page)
  await expect(page.getByTestId('issue-noAwards')).toContainText('工作表「獎項」')
  await expect(page.getByTestId('issues-btn')).toContainText('1 個問題')

  await page.getByTestId('package-input').setInputFiles(custom([['編號', '姓名'], ['001', '甲']], ['001-甲.png'], [], ['金獎.png']))
  await page.getByRole('button', { name: '換成這一包' }).click()
  await openIssues(page)
  await expect(page.getByTestId('issue-noAwards')).toContainText('全部的人都沒有獎')
  await expect(page.getByTestId('issues-btn')).toContainText('1 個問題')
  await expect(page.getByTestId('issue-unusedMedal')).toHaveCount(1)
})

test('同一批放進同名照片：提示只用最後一張，張數不重複算；分次放不警告', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(custom([['編號', '姓名'], ['001', '甲']], []))
  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-data').click()
  const file = (name: string) => ({ name, mimeType: 'image/png', buffer: face([0, 200, 0]) })
  const warning = page.getByText('張照片同名')
  await page.getByTestId('photo-input').setInputFiles([file('001-甲.png'), file('001-甲.png'), file('路人.png')])
  await expect(page.getByText('已放入 2 張照片')).toBeVisible()
  await expect(warning).toHaveText('2 張照片同名（001-甲.png），只用最後一張')
  await expect(warning).toHaveCount(0, { timeout: 15_000 })
  await page.getByTestId('photo-input').setInputFiles([file('001-甲.png')])
  await expect(page.getByText('已放入 1 張照片')).toBeVisible()
  await expect(warning).toHaveCount(0)
})

test('改編號欄：單人微調和目前選的人跟著同一列，不會跑到別人身上', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('welcome-package-input').setInputFiles(custom([['編號', '姓名', '代碼'], ['001', '甲', 'B2'], ['002', '乙', '001']], []))
  await page.getByTestId('view-edit').click()
  await page.getByTestId('tab-data').click()
  await page.evaluate(() => {
    const s = (window as any).__bt.state
    s.overrides = { '001': { p1: { dx: 5, dy: 0, scale: 1 } } }
    s.currentPersonId = '001'
  })
  await page.getByTestId('roster-summary').locator('.n-base-selection').first().click()
  await page.locator('.n-base-select-option').filter({ hasText: '代碼' }).click()
  const read = () => page.evaluate(() => {
    const { state: s, people } = (window as any).__bt
    const name = (id: string) => people.value.find((p: any) => p.id === id)?.name
    return { adjusted: Object.keys(s.overrides).map(name), current: name(s.currentPersonId), ids: people.value.map((p: any) => p.id) }
  })
  await expect.poll(read).toEqual({ adjusted: ['甲'], current: '甲', ids: ['B2', '001'] })
})
