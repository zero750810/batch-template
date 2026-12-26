import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { imageType } from './images'
import { readRosterFile } from './roster'

/** 做一個 Excel，需要的話把工作表「宣告」的範圍改掉（直接改檔案內容） */
function xlsx(rows: (string | undefined)[][], declared?: string) {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '名單')
  let buf: Uint8Array = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))
  if (declared) {
    const u = unzipSync(buf)
    const xml = strFromU8(u['xl/worksheets/sheet1.xml']).replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="${declared}"/>`)
    buf = zipSync({ ...u, 'xl/worksheets/sheet1.xml': strToU8(xml) })
  }
  return new File([buf as BlobPart], '名單.xlsx')
}
const people = (n: number) => [['編號', '姓名'], ...Array.from({ length: n }, (_, i) => [String(i + 1), `人${i}`])]

describe('名單檔的範圍', () => {
  it('宣告超大範圍、實際只有兩人：只讀有字的部分', async () => {
    const r = await readRosterFile(xlsx(people(2), 'A1:XFD1048576'))
    expect(r.headers).toEqual(['編號', '姓名'])
    expect(r.rows).toHaveLength(2)
  })
  it('很遠的地方有一格字，也不會跑整片', async () => {
    const rows = people(1)
    rows[90_000] = ['9', '最後']
    expect((await readRosterFile(xlsx(rows))).rows.map((r) => r['姓名'])).toEqual(['人0', '最後'])
  })
  it('5000 人可以，5001 人講原因不收', async () => {
    expect((await readRosterFile(xlsx(people(5000)))).rows).toHaveLength(5000)
    await expect(readRosterFile(xlsx(people(5001)))).rejects.toThrow('超過 5000 人')
    const csv = people(5001).map((r) => r.join(',')).join('\n')
    await expect(readRosterFile(new File([csv], '名單.csv'))).rejects.toThrow('超過 5000 人')
  })
})

describe('imageType', () => {
  const blob = (s: string, type: string) => new Blob([Uint8Array.from(s, (c) => c.charCodeAt(0))], { type })
  it('看內容不看宣告', async () => {
    expect(await imageType(blob('\x89PNG\r\n\x1a\n', 'image/svg+xml'))).toBe('image/png')
    expect(await imageType(blob('\xff\xd8\xff\xe0', ''))).toBe('image/jpeg')
    expect(await imageType(blob('RIFF0000WEBPVP8 ', ''))).toBe('image/webp')
    expect(await imageType(blob('<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/png'))).toBeNull()
    expect(await imageType(blob('GIF89a', 'image/gif'))).toBeNull()
  })
})
