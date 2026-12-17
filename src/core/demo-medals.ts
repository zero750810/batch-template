/**
 * 示範獎牌圖：真實使用時是設計師做好的圖（獎項名稱、「達成 8 次」都印在圖上）；
 * 這裡用程式畫出幾張同樣用法的圖，檔名＝獎項名稱。
 */
import { zipSync } from 'fflate'
import data from '../demo-data.json' with { type: 'json' }

export interface DemoMedalDef { name: string; lines: string[]; tag?: string; w: number; h: number }

export const demoMedalDefs = (): DemoMedalDef[] => [...data.awardPool, data.singleAward] as DemoMedalDef[]

function capsule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 單位縮放：畫在 w×h 的畫布上，透明背景 */
export function drawDemoMedal(def: DemoMedalDef): HTMLCanvasElement {
  const { w, h } = def
  const c = document.createElement('canvas')
  c.width = w * 2; c.height = h * 2
  const ctx = c.getContext('2d')!
  ctx.scale(2, 2)
  const r = Math.min(w, h) * 0.42
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#5d4029'); g.addColorStop(0.5, '#28180c'); g.addColorStop(1, '#120a05')
  capsule(ctx, 4, 4, w - 8, h - 8, r)
  ctx.fillStyle = g; ctx.fill()
  const sg = ctx.createLinearGradient(0, 0, w, h)
  sg.addColorStop(0, '#fff0a8'); sg.addColorStop(0.5, '#c98f2b'); sg.addColorStop(1, '#f2cf72')
  ctx.lineWidth = 6; ctx.strokeStyle = sg; ctx.stroke()
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(240,200,110,0.28)'
  capsule(ctx, 11, 11, w - 22, h - 22, r - 7); ctx.stroke()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const rows: { t: string; size: number; color: string }[] = []
  def.lines.forEach((t, i) => rows.push({ t, size: i === 0 ? 62 : 44, color: i === 0 ? '#f6e7a6' : '#ffe9b3' }))
  const total = def.lines.length + (def.tag ? 0.8 : 0)
  const step = (h * 0.74) / total
  let y = h * 0.13 + step / 2
  for (const row of rows) {
    let size = row.size
    ctx.font = `700 ${size}px "Noto Sans TC"`
    while (ctx.measureText(row.t).width > w * 0.78 && size > 12) { size -= 2; ctx.font = `700 ${size}px "Noto Sans TC"` }
    ctx.fillStyle = row.color
    ctx.fillText(row.t, w / 2, y)
    y += step
  }
  if (def.tag) {
    const tw = w * 0.5, th = 34
    ctx.fillStyle = '#6b5426'
    capsule(ctx, (w - tw) / 2, y - 6, tw, th, th / 4); ctx.fill()
    ctx.font = '700 22px "Noto Sans TC"'; ctx.fillStyle = '#fff3c9'
    ctx.fillText(def.tag, w / 2, y - 6 + th / 2 + 1)
  }
  return c
}

export async function makeDemoMedalFiles(): Promise<File[]> {
  const defs = demoMedalDefs()
  await Promise.all([
    document.fonts.load('700 62px "Noto Sans TC"', defs.map((d) => d.lines.join('') + (d.tag ?? '')).join('')),
  ])
  return Promise.all(defs.map((d) => new Promise<File>((res, rej) =>
    drawDemoMedal(d).toBlob((b) => (b ? res(new File([b], `${d.name}.png`, { type: 'image/png' })) : rej(new Error('無法產生圖片'))), 'image/png'))))
}

/** 打包成 zip 讓使用者下載，看檔名格式 */
export async function demoMedalZip(): Promise<Blob> {
  const files = await makeDemoMedalFiles()
  const entries: Record<string, Uint8Array> = {}
  for (const f of files) entries[f.name] = new Uint8Array(await f.arrayBuffer())
  return new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' })
}
