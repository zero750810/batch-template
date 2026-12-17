import Konva from 'konva'
import { Zip, ZipPassThrough } from 'fflate'
import { ensureFonts, renderPerson, type Assets } from './render'
import type { Person, PersonOverrides, Template } from './types'

export type ExportFormat = 'webp' | 'jpg' | 'png'
export const MIME: Record<ExportFormat, string> = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' }

export function supportsWebp(): boolean {
  const c = document.createElement('canvas')
  c.width = c.height = 1
  return c.toDataURL('image/webp').startsWith('data:image/webp')
}

/** 檔名「編號-姓名.副檔名」，非法字元換成底線，重複的加流水號 */
export function safeFileName(p: Person, ext: string, used: Set<string>): string {
  const base = `${p.id}-${p.name}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+/, '_') || 'untitled'
  let name = `${base}.${ext}`
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base}(${i}).${ext}`
  used.add(name.toLowerCase())
  return name
}

export interface ExportOptions {
  format: ExportFormat
  /** 0.1 ~ 1（WebP / JPG） */
  quality: number
  template: Template
  people: Person[]
  assets: Assets
  overrides: Record<string, PersonOverrides>
  onProgress?: (done: number, total: number, name: string) => void
  isCancelled?: () => boolean
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0))

/** 批次匯出：每人呼叫 renderPerson，原尺寸輸出，串流寫進 zip。取消時回傳 null。 */
export async function exportZip(o: ExportOptions): Promise<Blob | null> {
  const { template, people } = o
  await ensureFonts(template, people)
  const stage = new Konva.Stage({ container: document.createElement('div'), width: template.width, height: template.height })
  const layer = new Konva.Layer({ listening: false })
  stage.add(layer)
  layer.getCanvas().setPixelRatio(1) // 輸出一律是模板原尺寸，不跟著螢幕倍率放大
  ;(layer.getContext()._context as CanvasRenderingContext2D).imageSmoothingQuality = 'high'
  const canvas = layer.getNativeCanvasElement()

  const chunks: BlobPart[] = []
  let zipErr: Error | null = null
  const zip = new Zip((err, chunk) => { if (err) zipErr = err; else chunks.push(chunk) })
  const used = new Set<string>()
  try {
    for (let i = 0; i < people.length; i++) {
      if (o.isCancelled?.()) return null
      const p = people[i]
      const name = safeFileName(p, o.format, used)
      o.onProgress?.(i, people.length, name)
      await tick()
      const { group } = renderPerson(template, p, o.assets, o.overrides[p.id])
      layer.destroyChildren()
      if (o.format === 'jpg') layer.add(new Konva.Rect({ width: template.width, height: template.height, fill: '#ffffff' }))
      layer.add(group)
      layer.draw()
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('無法輸出圖片'))), MIME[o.format], o.quality))
      const file = new ZipPassThrough(name)
      zip.add(file)
      file.push(new Uint8Array(await blob.arrayBuffer()), true)
      if (zipErr) throw zipErr
    }
    zip.end()
    o.onProgress?.(people.length, people.length, '')
    return new Blob(chunks, { type: 'application/zip' })
  } finally {
    stage.destroy()
  }
}
