/**
 * 整個專案只有這一份渲染邏輯：編輯器預覽、異常檢查、批次匯出都呼叫 renderPerson。
 * 版型計算（獎牌排列、文字縮放、照片擺放、單人覆寫）都是 medals.ts / fit.ts / box.ts 的純函式。
 */
import Konva from 'konva'
import { effectiveBox, type Box } from './box'
import { fitFontSize } from './fit'
import { layoutMedals } from './medals'
import type { Award, Layer, MedalLayer, MedalSpec, Paint, Person, PersonOverrides, PhotoLayer, SlotSpec, Template, TextLayer, TextStyle } from './types'

export interface ImageInfo { source: CanvasImageSource; width: number; height: number }

export interface Assets {
  image(assetId: string): ImageInfo | undefined
  photo(personId: string): ImageInfo | undefined
  /** 獎牌圖庫：依獎項名稱找圖（比對規則見 medalmatch.ts） */
  medal(awardName: string): ImageInfo | undefined
}

export interface RenderOptions {
  /** 編輯器用：加上可點選的底框與「缺照片」提示；匯出時不要加 */
  interactive?: boolean
}

export interface RenderReport {
  /** 文字縮到下限仍放不下 */
  textOverflow: { layerId: string; layerName: string }[]
  /** 照片被放大的倍數（> 1 表示放大） */
  photoScale: { layerId: string; layerName: string; ratio: number }[]
  missingPhoto: boolean
}

export interface RenderResult { group: Konva.Group; report: RenderReport }

export const PHOTO_UPSCALE_LIMIT = 1.5

const fontStack = (family: string) => `"${family}", "Noto Sans TC", sans-serif`

/** 文字圖層實際要畫的字（綁欄位就取該人的欄位） */
export function resolveText(layer: TextLayer, person: Person): string {
  if (layer.bind) return person.fields[layer.bind] ?? ''
  return layer.text
}

function applyPaint(t: Konva.Text, paint: Paint, rect: { x: number; y: number; w: number; h: number }) {
  if (paint.kind === 'solid') {
    t.fill(paint.color)
    return
  }
  const rad = (paint.angle * Math.PI) / 180
  const dx = Math.cos(rad), dy = Math.sin(rad)
  const half = (Math.abs(rect.w * dx) + Math.abs(rect.h * dy)) / 2
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2
  t.fillPriority('linear-gradient')
  t.fillLinearGradientStartPoint({ x: cx - dx * half, y: cy - dy * half })
  t.fillLinearGradientEndPoint({ x: cx + dx * half, y: cy + dy * half })
  t.fillLinearGradientColorStops([0, paint.from, 1, paint.to])
}

/** 在 w×h 的框內畫文字，放不下就縮小字級到下限。 */
export function buildText(content: string, st: TextStyle, w: number, h: number): { node: Konva.Text; overflow: boolean; textWidth: number } {
  const text = st.vertical ? [...content.replace(/\s+/g, '')].join('\n') : content
  const t = new Konva.Text({
    text,
    width: w,
    fontFamily: fontStack(st.fontFamily),
    fontStyle: String(st.fontWeight),
    fontSize: st.fontSize,
    letterSpacing: st.letterSpacing,
    lineHeight: st.lineHeight,
    align: st.align,
    wrap: st.vertical ? 'none' : 'char',
    listening: false,
  })
  const { size, overflow } = fitFontSize(st.fontSize, st.minFontSize, (s) => {
    t.fontSize(s)
    return t.height() <= h + 0.5 && t.getTextWidth() <= w + 0.5
  })
  t.fontSize(size)
  const th = t.height()
  const tw = Math.min(w, t.getTextWidth())
  t.height(h)
  t.verticalAlign(st.valign)
  const x0 = st.align === 'left' ? 0 : st.align === 'center' ? (w - tw) / 2 : w - tw
  const y0 = st.valign === 'top' ? 0 : st.valign === 'middle' ? (h - th) / 2 : h - th
  applyPaint(t, st.fill, { x: x0, y: y0, w: tw, h: th })
  if (st.stroke && st.stroke.width > 0) {
    t.stroke(st.stroke.color)
    t.strokeWidth(st.stroke.width)
    t.fillAfterStrokeEnabled(true)
    t.lineJoin('round')
  }
  if (st.shadow) {
    t.shadowColor(st.shadow.color)
    t.shadowBlur(st.shadow.blur)
    t.shadowOffset({ x: st.shadow.offsetX, y: st.shadow.offsetY })
    t.shadowOpacity(1)
    t.shadowForStrokeEnabled(false)
  }
  return { node: t, overflow, textWidth: tw }
}

function groupFor(layer: Layer, box: Box, opts: RenderOptions): Konva.Group {
  const g = new Konva.Group({ id: layer.id, name: 'layer', x: box.x, y: box.y, width: box.width, height: box.height, rotation: layer.rotation })
  g.setAttr('layerType', layer.type)
  if (opts.interactive) {
    g.add(new Konva.Rect({ name: 'hit', width: box.width, height: box.height, fill: 'rgba(0,0,0,0.001)' }))
  }
  return g
}

function drawMedalBuiltin(w: number, h: number): Konva.Group {
  const g = new Konva.Group()
  const r = Math.min(w, h) * 0.42
  const inset = 4
  g.add(new Konva.Rect({
    x: inset, y: inset, width: w - inset * 2, height: h - inset * 2, cornerRadius: r,
    fillLinearGradientStartPoint: { x: 0, y: 0 }, fillLinearGradientEndPoint: { x: 0, y: h },
    fillLinearGradientColorStops: [0, '#5d4029', 0.5, '#28180c', 1, '#120a05'],
    strokeLinearGradientStartPoint: { x: 0, y: 0 }, strokeLinearGradientEndPoint: { x: w, y: h },
    strokeLinearGradientColorStops: [0, '#fff0a8', 0.5, '#c98f2b', 1, '#f2cf72'],
    strokeWidth: 6,
    listening: false,
  }))
  g.add(new Konva.Rect({
    x: inset + 7, y: inset + 7, width: w - inset * 2 - 14, height: h - inset * 2 - 14, cornerRadius: r - 7,
    stroke: 'rgba(240,200,110,0.28)', strokeWidth: 1.5, listening: false,
  }))
  return g
}

function drawSlot(slot: SlotSpec, content: string, W: number, H: number, name: string, report: RenderReport, layerId: string): Konva.Group | null {
  if (!content.trim()) return null
  const sw = slot.w * W, sh = slot.h * H
  const g = new Konva.Group({ x: slot.cx * W - sw / 2, y: slot.cy * H - sh / 2 })
  const { node, overflow, textWidth } = buildText(content, slot.style, sw, sh)
  if (overflow) report.textOverflow.push({ layerId, layerName: name })
  if (slot.plate) {
    const ph = Math.min(sh, node.fontSize() * 1.5)
    const pw = Math.min(sw, textWidth + node.fontSize() * 1.6)
    g.add(new Konva.Rect({ x: (sw - pw) / 2, y: (sh - ph) / 2, width: pw, height: ph, cornerRadius: ph / 4, fill: slot.plate, opacity: 0.92, listening: false }))
  }
  g.add(node)
  return g
}

/** 找不到獎牌圖時的備用獎牌：內建膠囊底＋獎項名稱（單行、自動縮小） */
function drawMedalFallback(spec: MedalSpec, award: Award, report: RenderReport, layer: MedalLayer): Konva.Group {
  const { width: W, height: H } = spec
  const g = new Konva.Group({ width: W, height: H })
  g.add(drawMedalBuiltin(W, H))
  const s = drawSlot(spec.name, award.name, W, H, `${layer.name}的文字`, report, layer.id)
  if (s) g.add(s)
  return g
}

function renderImage(layer: Layer & { type: 'image' }, assets: Assets, opts: RenderOptions): Konva.Group {
  const g = groupFor(layer, layer, opts)
  const info = layer.assetId ? assets.image(layer.assetId) : undefined
  if (info) g.add(new Konva.Image({ image: info.source, width: layer.width, height: layer.height, listening: false }))
  else if (opts.interactive) g.add(placeholder(layer.width, layer.height, '尚未選擇圖片'))
  return g
}

function placeholder(w: number, h: number, label: string): Konva.Group {
  const g = new Konva.Group({ listening: false })
  g.add(new Konva.Rect({ width: w, height: h, stroke: '#e7c36a', strokeWidth: 3, dash: [14, 10], fill: 'rgba(231,195,106,0.10)' }))
  g.add(new Konva.Text({ width: w, height: h, text: label, align: 'center', verticalAlign: 'middle', fontFamily: fontStack('Noto Sans TC'), fontStyle: '700', fontSize: Math.max(18, Math.min(w, h) * 0.09), fill: '#f6e7a6' }))
  return g
}

function renderPhoto(layer: PhotoLayer, person: Person, assets: Assets, ov: PersonOverrides | undefined, opts: RenderOptions, report: RenderReport): Konva.Group {
  const box = effectiveBox(layer, ov?.[layer.id], 'bottom-center')
  const g = groupFor(layer, box, opts)
  const info = assets.photo(person.id)
  if (!info) {
    report.missingPhoto = true
    if (opts.interactive) g.add(placeholder(box.width, box.height, `缺照片：${person.name}`))
    return g
  }
  // 照片在框內等比縮放、貼齊底部置中
  const s = Math.min(box.width / info.width, box.height / info.height)
  const w = info.width * s, h = info.height * s
  g.add(new Konva.Image({ image: info.source, x: (box.width - w) / 2, y: box.height - h, width: w, height: h, listening: false }))
  report.photoScale.push({ layerId: layer.id, layerName: layer.name, ratio: w / info.width })
  return g
}

function renderText(layer: TextLayer, person: Person, opts: RenderOptions, report: RenderReport): Konva.Group {
  const g = groupFor(layer, layer, opts)
  const content = resolveText(layer, person)
  if (!content.trim()) return g
  const { node, overflow } = buildText(content, layer.style, layer.width, layer.height)
  if (overflow) report.textOverflow.push({ layerId: layer.id, layerName: layer.name })
  g.add(node)
  return g
}

function renderMedals(layer: MedalLayer, person: Person, assets: Assets, ov: PersonOverrides | undefined, opts: RenderOptions, report: RenderReport): Konva.Group {
  const box = effectiveBox(layer, ov?.[layer.id], 'center')
  const g = groupFor(layer, box, opts)
  const n = person.awards.length
  if (n === 0) {
    if (opts.interactive) g.add(placeholder(box.width, box.height, '這個人沒有獎牌'))
    return g
  }
  const spec = layer.medal
  const infos = person.awards.map((a) => assets.medal(a.name))
  const fallbackRatio = spec.width / spec.height
  const lay = layoutMedals({
    ratios: infos.map((i) => (i ? i.width / i.height : fallbackRatio)),
    boxW: box.width, boxH: box.height, maxPerRow: layer.maxPerRow, gap: layer.gap, maxHeight: layer.maxHeight,
  })
  person.awards.forEach((award, i) => {
    const it = lay.items[i]
    const info = infos[i]
    if (info) {
      g.add(new Konva.Image({ image: info.source, x: it.x, y: it.y, width: it.w, height: it.h, listening: false }))
    } else {
      const m = drawMedalFallback(spec, award, report, layer)
      const k = it.h / spec.height
      m.position({ x: it.x, y: it.y })
      m.scale({ x: k, y: k })
      g.add(m)
    }
  })
  return g
}

export function renderPerson(template: Template, person: Person, assets: Assets, overrides?: PersonOverrides, opts: RenderOptions = {}): RenderResult {
  const group = new Konva.Group({ name: 'root', width: template.width, height: template.height })
  const report: RenderReport = { textOverflow: [], photoScale: [], missingPhoto: false }
  for (const layer of template.layers) {
    if (!layer.visible) continue
    let node: Konva.Group
    switch (layer.type) {
      case 'image': node = renderImage(layer, assets, opts); break
      case 'photo': node = renderPhoto(layer, person, assets, overrides, opts, report); break
      case 'text': node = renderText(layer, person, opts, report); break
      case 'medal': node = renderMedals(layer, person, assets, overrides, opts, report); break
    }
    group.add(node)
  }
  return { group, report }
}

/** 這份模板用到的所有（字型、字重）與要畫的字，用來在渲染前載入字型。 */
export function collectFontNeeds(template: Template, people: Person[]): Map<string, Set<string>> {
  const need = new Map<string, Set<string>>()
  const add = (st: TextStyle, text: string) => {
    const key = `${st.fontWeight} 40px "${st.fontFamily}"`
    const set = need.get(key) ?? new Set<string>()
    for (const ch of text) set.add(ch)
    need.set(key, set)
  }
  for (const l of template.layers) {
    if (l.type === 'text') {
      if (l.bind) for (const p of people) add(l.style, p.fields[l.bind] ?? '')
      else add(l.style, l.text)
      add(l.style, '缺照片：')
    } else if (l.type === 'medal') {
      for (const p of people) for (const a of p.awards) {
        add(l.medal.name.style, a.name)
      }
    }
  }
  return need
}

export async function ensureFonts(template: Template, people: Person[]): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const need = collectFontNeeds(template, people)
  await Promise.all([...need.entries()].map(([font, chars]) => document.fonts.load(font, [...chars].join('') || ' ').catch(() => [])))
}
