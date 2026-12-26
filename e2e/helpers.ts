import { expect, type Page } from '@playwright/test'
import { crc32 } from 'node:zlib'
import { unzipSync, zlibSync } from 'fflate'
import * as XLSX from 'xlsx'

/** 簡單的 PNG 產生器（RGBA），用來造測試照片 */
export function makePng(w: number, h: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = pixel(x, y)
      raw.set([r, g, b, a], y * (w * 4 + 1) + 1 + x * 4)
    }
  }
  const chunk = (type: string, data: Uint8Array) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), Buffer.from(data)])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(td) >>> 0)
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw)), chunk('IEND', new Uint8Array())])
}

/** 讀 WebP 檔頭取得尺寸（支援 VP8 / VP8L / VP8X） */
export function webpSize(b: Uint8Array): { w: number; h: number } | null {
  const s = (o: number, n: number) => String.fromCharCode(...b.slice(o, o + n))
  if (s(0, 4) !== 'RIFF' || s(8, 4) !== 'WEBP') return null
  const kind = s(12, 4)
  if (kind === 'VP8 ') return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff }
  if (kind === 'VP8L') {
    const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)
    return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }
  }
  if (kind === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) }
  return null
}

export function readZip(buf: Buffer) {
  return unzipSync(new Uint8Array(buf))
}

export function xlsxBuffer(people: string[][], awards: string[][]): Buffer {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(people), '名單')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(awards), '獎項')
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}

/** 監聽所有請求，回傳不是本機（也不是 data:/blob:）的網址清單 */
export function watchExternalRequests(page: Page): string[] {
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return
    external.push(r.url())
  })
  return external
}

/** 打開網頁後先過「這次是哪一場活動」：有舊的就接著做第一場，沒有就開一場 */
export async function enterEvent(page: Page, name = '測試活動') {
  const home = page.getByTestId('event-home')
  await expect(home.or(page.getByTestId('event-current'))).toBeVisible()
  if (await home.count()) {
    if (await page.getByTestId('event-open').count()) await page.getByTestId('event-open').first().click()
    else {
      await page.getByTestId('event-name').fill(name)
      await page.getByTestId('event-create').click()
    }
  }
  await page.waitForFunction(() => { const s = (window as any).__bt?.state; return !!s?.eventName && !s.busy })
}

export async function openApp(page: Page, url = '/') {
  await page.goto(url)
  await enterEvent(page)
}

export async function loadDemoViaUi(page: Page) {
  await openApp(page)
  await page.getByTestId('load-demo').click()
  await expect(page.getByTestId('welcome')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.getByTestId('issues-btn')).toContainText(/沒有問題|個問題/, { timeout: 30_000 })
}

export const stageBox = async (page: Page) => (await page.getByTestId('stage-host').boundingBox())!
