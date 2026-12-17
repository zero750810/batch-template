import type { Layer, MedalLayer, PhotoLayer, SlotSpec, TextLayer, TextStyle } from './types'

export const uid = (p = 'l') => `${p}_${Math.random().toString(36).slice(2, 9)}`

export function defaultTextStyle(over: Partial<TextStyle> = {}): TextStyle {
  return {
    fontFamily: 'Noto Sans TC',
    fontWeight: 700,
    fontSize: 64,
    minFontSize: 24,
    fill: { kind: 'solid', color: '#ffffff' },
    stroke: null,
    shadow: null,
    align: 'left',
    valign: 'middle',
    letterSpacing: 0,
    lineHeight: 1.15,
    vertical: false,
    ...over,
  }
}

export function defaultSlots(): { top: SlotSpec; bottom: SlotSpec; tag: SlotSpec } {
  const gold = { kind: 'solid', color: '#f6e7a6' } as const
  return {
    top: { cx: 0.5, cy: 0.34, w: 0.86, h: 0.34, plate: null, style: defaultTextStyle({ fontSize: 84, minFontSize: 28, fontWeight: 700, align: 'center', fill: gold }) },
    bottom: { cx: 0.5, cy: 0.68, w: 0.86, h: 0.24, plate: null, style: defaultTextStyle({ fontSize: 46, minFontSize: 20, fontWeight: 700, align: 'center', fill: { kind: 'solid', color: '#ffe9b3' } }) },
    tag: { cx: 0.5, cy: 0.9, w: 0.46, h: 0.13, plate: '#6b5426', style: defaultTextStyle({ fontSize: 24, minFontSize: 14, fontWeight: 700, align: 'center', fill: { kind: 'solid', color: '#fff3c9' } }) },
  }
}

export function newLayer(type: Layer['type'], canvasW: number, canvasH: number): Layer {
  const base = { id: uid(), rotation: 0, visible: true, locked: false }
  switch (type) {
    case 'image':
      return { ...base, type, name: '圖片', assetId: null, x: 0, y: 0, width: canvasW, height: canvasH }
    case 'photo': {
      const l: PhotoLayer = { ...base, type, name: '人像照片', x: Math.round(canvasW * 0.125), y: Math.round(canvasH * 0.05), width: Math.round(canvasW * 0.75), height: Math.round(canvasH * 0.6) }
      return l
    }
    case 'text': {
      const l: TextLayer = {
        ...base, type, name: '文字', text: '請輸入文字', bind: null,
        x: canvasW * 0.1, y: canvasH * 0.7, width: canvasW * 0.5, height: canvasH * 0.06,
        style: defaultTextStyle({ fontSize: Math.round(canvasW * 0.04) }),
      }
      return l
    }
    case 'medal': {
      const l: MedalLayer = {
        ...base, type, name: '獎牌組', x: canvasW * 0.02, y: canvasH * 0.79, width: canvasW * 0.96, height: canvasH * 0.2,
        maxPerRow: 5, gap: 20, maxSize: 0,
        medal: { bgAssetId: null, width: 300, height: 210, ...defaultSlots() },
      }
      // 單顆最大寬度：獎牌區寬的約 30%，且不超過設計寬度的 1.4 倍，只有 1 顆時才不會變巨大徽章
      l.maxSize = Math.round(Math.min(l.width * 0.3, l.medal.width * 1.4))
      return l
    }
  }
}
