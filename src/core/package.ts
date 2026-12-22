/**
 * AI 準備的整包（格式寫在 docs/給AI的說明書.md）→ 現有的版型結構。
 * 純函式：只做檢查與轉換，不碰畫面和儲存。看得懂的盡量補預設值，真的用不了的才列成問題。
 */
import { defaultSlots, defaultTextStyle } from './defaults'
import type { Layer, Paint, Template, TextLayer } from './types'

export const PACKAGE_FORMAT = 'batch-template-package'

export interface PackageResult {
  template: Template
  /** 素材 id → zip 裡的路徑 */
  assetFiles: Record<string, string>
  /** 白話的問題清單；有任何一條代表成品會少東西 */
  problems: string[]
}

const FONTS: Record<string, string> = { 黑體: 'Noto Sans TC', 宋體: 'Noto Serif TC', 明體: 'Noto Serif TC' }
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)

function toPaint(v: unknown): Paint {
  if (Array.isArray(v) && v.length >= 2 && isHex(v[0]) && isHex(v[1])) return { kind: 'gradient', from: v[0], to: v[1], angle: 90 }
  const one = Array.isArray(v) ? v[0] : v
  return { kind: 'solid', color: isHex(one) ? one : '#ffffff' }
}

function toWeight(v: unknown): 400 | 700 | 900 {
  const n = num(v, 700)
  return n < 550 ? 400 : n < 800 ? 700 : 900
}

export function parsePackage(json: unknown, files: string[], headers: string[]): PackageResult {
  if (!isObj(json) || json.format !== PACKAGE_FORMAT || !Array.isArray(json.layers)) throw new Error('這個檔案不是批次套版的整包')
  const W = num(json.width, 0), H = num(json.height, 0)
  if (W < 1 || H < 1) throw new Error('整包裡沒有寫圖片的寬和高')
  const have = new Set(files)
  const problems: string[] = []
  const assetFiles: Record<string, string> = {}
  const template: Template = { width: W, height: H, layers: [], assets: [], fonts: [], medals: [] }

  json.layers.forEach((raw: unknown, i: number) => {
    if (!isObj(raw)) return
    const name = str(raw.name) || `第 ${i + 1} 層`
    const base = {
      id: `p${i + 1}`, name,
      x: num(raw.x, 0), y: num(raw.y, 0), width: num(raw.width, W), height: num(raw.height, H),
      rotation: num(raw.rotation, 0), visible: true, locked: false,
    }
    let layer: Layer
    if (raw.type === 'image') {
      const file = str(raw.file).replace(/\\/g, '/').replace(/^\.?\//, '').normalize('NFC')
      if (!have.has(file)) {
        problems.push(`「${name}」要用的圖不在整包裡：${file || '（沒有寫檔名）'}`)
        layer = { ...base, type: 'image', assetId: null }
      } else {
        const id = `a${i + 1}`
        assetFiles[id] = file
        template.assets.push({ id, name, mime: MIME[file.split('.').pop()!.toLowerCase()] ?? 'image/png' })
        layer = { ...base, type: 'image', assetId: id, locked: base.width >= W && base.height >= H }
      }
    } else if (raw.type === 'photo') {
      if (template.layers.some((l) => l.type === 'photo')) problems.push('人像框有兩個以上，每個人只會有一張照片')
      layer = { ...base, type: 'photo' }
    } else if (raw.type === 'text') {
      const field = str(raw.field)
      if (field && !headers.includes(field)) problems.push(`「${name}」要用名單的「${field}」欄，但名單沒有這一欄`)
      const size = num(raw.size, 64)
      const stroke = isObj(raw.stroke) ? { color: isHex(raw.stroke.color) ? raw.stroke.color : '#000000', width: num(raw.stroke.width, 4) } : null
      const align = raw.align === 'center' || raw.align === 'right' ? raw.align : 'left'
      const l: TextLayer = {
        ...base, type: 'text', text: field ? '' : str(raw.text), bind: field || null,
        style: defaultTextStyle({
          fontFamily: FONTS[str(raw.font)] ?? 'Noto Sans TC', fontWeight: toWeight(raw.weight),
          fontSize: size, minFontSize: Math.min(size, num(raw.minSize, Math.round(size * 0.4))),
          fill: toPaint(raw.color), stroke, align, letterSpacing: num(raw.letterSpacing, 0), vertical: raw.vertical === true,
          shadow: raw.shadow ? { color: 'rgba(0,0,0,0.5)', blur: Math.round(size * 0.08), offsetX: 0, offsetY: Math.round(size * 0.03) } : null,
        }),
      }
      layer = l
    } else if (raw.type === 'medals') {
      layer = {
        ...base, type: 'medal', maxPerRow: Math.max(1, Math.round(num(raw.maxPerRow, 5))), gap: num(raw.gap, 20),
        maxHeight: num(raw.maxHeight, base.height), medal: { width: 300, height: 210, ...defaultSlots() },
      }
    } else {
      problems.push(`「${name}」是網站不認得的種類，已略過`)
      return
    }
    template.layers.push(layer)
  })
  return { template, assetFiles, problems }
}
