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

export function defaultSlots(): { name: SlotSpec } {
  const gold = { kind: 'solid', color: '#f6e7a6' } as const
  return {
    name: { cx: 0.5, cy: 0.5, w: 0.86, h: 0.5, plate: null, style: defaultTextStyle({ fontSize: 56, minFontSize: 20, fontWeight: 700, align: 'center', fill: gold }) },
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
        maxPerRow: 5, gap: 20, maxHeight: 0,
        medal: { width: 300, height: 210, ...defaultSlots() },
      }
      // 單顆最大高度：獎牌區高的一半，只有 1 顆時才不會變成巨大徽章
      l.maxHeight = Math.round(l.height * 0.5)
      return l
    }
  }
}
