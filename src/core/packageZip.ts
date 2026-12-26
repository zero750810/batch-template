/** 讀 AI 準備的整包：zip 或解開後的資料夾都可以 → 版型、名單、照片、獎牌圖。 */
import { unzip } from 'fflate'
import { parsePackage } from './package'
import { readRosterFile, RosterError, type ParsedRoster } from './roster'
import type { Template } from './types'

/** 路徑 → 檔案 */
export type FileMap = Map<string, File>

/** 整包用不了：message 給使用者看，forAi 是可以直接貼回給 AI 的修正說明 */
export class PackageError extends Error {
  constructor(message: string, readonly forAi: string) { super(message) }
}

const IMAGE = /\.(png|webp|jpe?g)$/i
const mimeOf = (n: string) => (/\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.webp$/i.test(n) ? 'image/webp' : /\.png$/i.test(n) ? 'image/png' : '')
export const isImageName = (n: string) => IMAGE.test(n)
/** 看起來是圖（包含網站不收的種類） */
export const isPictureName = (n: string) => IMAGE.test(n) || /\.(svg|gif|bmp|tiff?|heic|heif|avif|ico|psd|ai)$/i.test(n)
export const refused = (names: string[]) => `${names.map((n) => `「${n}」`).join('')}沒有收：圖片只收 PNG、JPG、WebP`
export const isZip = (f: File) => /\.zip$/i.test(f.name) || f.type === 'application/zip'
const MAX_BYTES = 2 * 1024 ** 3 // 解開後的上限，再大瀏覽器會撐不住
const baseName = (p: string) => p.split('/').pop()!

/**
 * zip 裡沒有標明編碼的檔名，fflate 會一個位元組當一個字讀出來（中文變亂碼）。
 * Mac 壓的其實是 UTF-8、繁中 Windows 壓的是 Big5，依序試回來。
 */
export function fixZipName(name: string): string {
  let out = name
  if (/[\u0080-\u00ff]/.test(name) && !/[^\u0000-\u00ff]/.test(name)) {
    const bytes = Uint8Array.from(name, (c) => c.charCodeAt(0))
    for (const enc of ['utf-8', 'big5']) {
      try { out = new TextDecoder(enc, { fatal: true }).decode(bytes); break } catch { /* 換下一種 */ }
    }
  }
  return out.replace(/\\/g, '/').normalize('NFC')
}

export function readZipFiles(file: File): Promise<FileMap> {
  const broken = () => new PackageError('這個 zip 打不開，可能沒有下載完整。請再下載一次。', '你給我的 zip 打不開，請重新打包一次。')
  return file.arrayBuffer().then((buf) => new Promise((res, rej) => {
    let total = 0
    const filter = (f: { name: string; originalSize: number }) => {
      if (f.name.endsWith('/') || /(^|\/)(__MACOSX\/|\.)/.test(f.name)) return false
      return (total += f.originalSize) <= MAX_BYTES // 超過就不解了，下面會說明
    }
    unzip(new Uint8Array(buf), { filter }, (err, data) => {
      if (total > MAX_BYTES) return rej(new PackageError('這包太大了，瀏覽器放不下。', '網站說這包解開後超過 2 GB。請把照片和圖層縮到版型用得到的大小，再打包一次。'))
      if (err) return rej(broken())
      const out: FileMap = new Map()
      for (const [raw, bytes] of Object.entries(data)) {
        const name = fixZipName(raw)
        out.set(name, new File([bytes as BlobPart], baseName(name), { type: mimeOf(name) }))
      }
      res(out)
    })
  }), () => { throw broken() })
}

/** 找出版型檔所在的那一層（整包外面多包一層資料夾也可以） */
export function packageRoot(names: Iterable<string>): string | null {
  const hits = [...names].filter((n) => baseName(n) === 'template.json').sort((a, b) => a.split('/').length - b.split('/').length)
  return hits.length ? hits[0].slice(0, -'template.json'.length) : null
}

export interface OpenedPackage {
  template: Template
  assetBlobs: Record<string, Blob>
  roster: ParsedRoster
  rosterName: string
  photos: File[]
  medals: File[]
  problems: string[]
}

export async function openPackage(all: FileMap): Promise<OpenedPackage> {
  const root = packageRoot(all.keys())
  if (root === null) throw new PackageError('這不是批次套版的整包，裡面沒有版型。', '網站說這包裡找不到 template.json。請照說明書「第 4 步：打包」重新打包，template.json 要放在最外層。')
  const files: FileMap = new Map([...all].filter(([n]) => n.startsWith(root)).map(([n, f]) => [n.slice(root.length), f]))
  let json: unknown
  try { json = JSON.parse((await files.get('template.json')!.text()).replace(/^\uFEFF/, '')) }
  catch { throw new PackageError('整包裡的版型壞了，讀不出來。', '網站讀不出 template.json，它不是正確的 JSON。請修好格式再打包一次。') }

  const top = [...files.keys()].filter((n) => !n.includes('/'))
  const list = top.find((n) => n.toLowerCase() === 'list.xlsx') ?? top.find((n) => /\.(xlsx|xls|csv)$/i.test(n))
  if (!list) throw new PackageError('整包裡沒有名單。', '網站說這包裡沒有 list.xlsx。請照說明書「第 3 步」補上名單再打包一次。')
  let roster: ParsedRoster
  try { roster = await readRosterFile(files.get(list)!) }
  catch (e) {
    if (e instanceof RosterError) throw new PackageError(`${e.message}。`, `網站說：${e.message}。請照說明書「第 3 步」整理名單再打包一次。`)
    throw new PackageError('整包裡的名單打不開。', '網站讀不出 list.xlsx。請重新產生名單再打包一次。')
  }
  if (!roster.rows.length) throw new PackageError('整包裡的名單是空的。', '網站說 list.xlsx 的第一張工作表沒有人。請照說明書「第 3 步」補上名單再打包一次。')

  let parsed: ReturnType<typeof parsePackage>
  try { parsed = parsePackage(json, [...files.keys()], roster.headers) }
  catch (e) { throw new PackageError(`${(e as Error).message}。`, `網站說：${(e as Error).message}。請照說明書「第 4 步：打包」檢查 template.json。`) }

  const skipped = [...files.keys()].filter((n) => /^(photos|medals)\//.test(n) && isPictureName(n) && !isImageName(n)).map(baseName)
  if (skipped.length) parsed.problems.push(refused(skipped))
  const under = (dir: string) => [...files].filter(([n]) => n.startsWith(dir) && isImageName(n)).map(([, f]) => f)
  const photos = under('photos/'), medals = under('medals/')
  const same = (list: File[], what: string) => [...new Set(list.map((f) => f.name).filter((n, i, a) => a.indexOf(n) !== i))].map((n) => `${what}「${n}」有好幾張同名，只會用其中一張`)
  return {
    template: parsed.template,
    assetBlobs: Object.fromEntries(Object.entries(parsed.assetFiles).map(([id, n]) => [id, files.get(n)!])),
    roster, rosterName: list, photos, medals, problems: [...parsed.problems, ...same(photos, '照片'), ...same(medals, '獎牌圖')],
  }
}

/** 拖進來的東西（可能是檔案或整個資料夾）。要在 drop 事件當下呼叫，之後瀏覽器就拿不到了。 */
export function readDropped(dt: DataTransfer): Promise<FileMap> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e)
  const plain = [...dt.files]
  const out: FileMap = new Map()
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.name.startsWith('.')) return
    if (e.isFile) {
      const f = await new Promise<File>((res, rej) => (e as FileSystemFileEntry).file(res, rej))
      out.set(e.fullPath.replace(/^\//, '').normalize('NFC'), f)
      return
    }
    const reader = (e as FileSystemDirectoryEntry).createReader()
    for (;;) { // 一次最多回傳 100 個，要讀到空為止
      const some = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
      if (!some.length) break
      for (const x of some) await walk(x)
    }
  }
  return (async () => {
    if (!entries.length) for (const f of plain) out.set(f.name, f)
    for (const e of entries) await walk(e)
    return out
  })()
}
