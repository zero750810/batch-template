import { describe, expect, it } from 'vitest'
import { baseFromEffective, boxToOverride, effectiveBox } from './box'

const base = { x: 100, y: 200, width: 400, height: 600 }
describe('單人覆寫換算', () => {
  it('沒有覆寫時原樣', () => {
    expect(effectiveBox(base, undefined, 'center')).toEqual(base)
  })
  it('照片以底部中央為錨點縮放：底邊中點不動', () => {
    const b = effectiveBox(base, { dx: 0, dy: 0, scale: 1.5 }, 'bottom-center')
    expect(b.x + b.width / 2).toBeCloseTo(300)
    expect(b.y + b.height).toBeCloseTo(800)
    expect(b.width).toBeCloseTo(600)
  })
  it('獎牌區以中心縮放：中心不動', () => {
    const b = effectiveBox(base, { dx: 0, dy: 0, scale: 0.5 }, 'center')
    expect(b.x + b.width / 2).toBeCloseTo(300)
    expect(b.y + b.height / 2).toBeCloseTo(500)
  })
  it('拖出來的框可換算回覆寫，再套用會得到同一個框', () => {
    for (const anchor of ['center', 'bottom-center'] as const) {
      const ov = { dx: 30, dy: -12, scale: 1.2 }
      const next = effectiveBox(base, ov, anchor)
      const back = boxToOverride(base, next, anchor)
      expect(back.dx).toBeCloseTo(ov.dx)
      expect(back.dy).toBeCloseTo(ov.dy)
      expect(back.scale).toBeCloseTo(ov.scale)
    }
  })
  it('有覆寫時在畫布上改框，反推回模板的框後再套覆寫會得到同一個框', () => {
    for (const anchor of ['center', 'bottom-center'] as const) {
      const ov = { dx: 25, dy: 40, scale: 0.8 }
      const wanted = { x: 120, y: 90, width: 333, height: 444 }
      const baseNow = baseFromEffective(wanted, ov, anchor)
      const again = effectiveBox(baseNow, ov, anchor)
      expect(again.x).toBeCloseTo(wanted.x)
      expect(again.y).toBeCloseTo(wanted.y)
      expect(again.width).toBeCloseTo(wanted.width)
      expect(again.height).toBeCloseTo(wanted.height)
    }
  })
})
