import { describe, expect, it } from 'vitest'
import { fitFontSize } from './fit'

describe('文字縮放', () => {
  // 假設每個字寬 = 字級，框寬 300，6 個字 → 最大字級 50
  const fitsFor = (chars: number, boxW: number) => (s: number) => chars * s <= boxW
  it('放得下就維持原字級', () => {
    expect(fitFontSize(40, 20, fitsFor(6, 300))).toEqual({ size: 40, overflow: false })
  })
  it('放不下就縮到剛好放得下的最大字級', () => {
    expect(fitFontSize(100, 20, fitsFor(6, 300))).toEqual({ size: 50, overflow: false })
    expect(fitFontSize(100, 20, fitsFor(7, 300))).toEqual({ size: 42, overflow: false })
  })
  it('縮到下限仍放不下 → 回下限並標記超出', () => {
    expect(fitFontSize(100, 60, fitsFor(6, 300))).toEqual({ size: 60, overflow: true })
  })
  it('下限比起始字級大時，以起始字級為準', () => {
    expect(fitFontSize(30, 80, fitsFor(6, 300)).size).toBe(30)
  })
})
