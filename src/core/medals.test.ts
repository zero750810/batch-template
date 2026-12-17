import { describe, expect, it } from 'vitest'
import { layoutMedals, splitRows } from './medals'

describe('splitRows', () => {
  it('平均分列，多的排前面', () => {
    expect(splitRows(9, 5)).toEqual([5, 4])
    expect(splitRows(10, 5)).toEqual([5, 5])
    expect(splitRows(11, 5)).toEqual([4, 4, 3])
    expect(splitRows(1, 5)).toEqual([1])
    expect(splitRows(0, 5)).toEqual([])
  })
})

const base = { boxW: 1000, boxH: 400, maxPerRow: 5, gap: 20, maxHeight: 300 }

describe('layoutMedals（每顆照自己的長寬比、整組統一高度）', () => {
  it('混合長寬比時全部同高、寬度各依比例', () => {
    const r = layoutMedals({ ...base, ratios: [1, 2, 0.5] })
    expect(new Set(r.items.map((i) => Math.round(i.h * 1000))).size).toBe(1)
    expect(r.items[1].w / r.items[1].h).toBeCloseTo(2)
    expect(r.items[2].w / r.items[2].h).toBeCloseTo(0.5)
  })
  it('不超過最大高度；只有 1 顆時置中', () => {
    const r = layoutMedals({ ...base, ratios: [1] })
    expect(r.height).toBe(300)
    expect(r.items[0].x).toBeCloseTo((1000 - 300) / 2)
    expect(r.items[0].y).toBeCloseTo((400 - 300) / 2)
  })
  it('9 顆分成 5+4，每列置中、整組垂直置中，且都在框內', () => {
    const r = layoutMedals({ ...base, ratios: Array(9).fill(1.4) })
    expect(r.rows).toEqual([5, 4])
    const row1 = r.items.slice(0, 5), row2 = r.items.slice(5)
    const mid = (xs: { x: number; w: number }[]) => (xs[0].x + xs[xs.length - 1].x + xs[xs.length - 1].w) / 2
    expect(mid(row1)).toBeCloseTo(500)
    expect(mid(row2)).toBeCloseTo(500)
    const top = r.items[0].y, bottom = r.items[8].y + r.items[8].h
    expect((top + (400 - bottom)) / 2).toBeCloseTo(top)
    for (const i of r.items) { expect(i.x).toBeGreaterThanOrEqual(-0.001); expect(i.x + i.w).toBeLessThanOrEqual(1000.001); expect(i.y + i.h).toBeLessThanOrEqual(400.001) }
  })
  it('最寬的那一列放不下時，整組一起縮小', () => {
    const r = layoutMedals({ ...base, boxW: 500, ratios: [3, 3, 3] })
    const rowW = r.items.reduce((a, i) => a + i.w, 0) + (r.items.length - 1) * 20
    expect(rowW).toBeLessThanOrEqual(500.001)
    expect(r.height).toBeLessThan(300)
  })
  it('兩列時高度受框高限制', () => {
    const r = layoutMedals({ ...base, boxH: 200, ratios: Array(6).fill(1) })
    expect(r.height * 2 + 20).toBeLessThanOrEqual(200.001)
  })
  it('沒有獎牌就沒有排列', () => {
    expect(layoutMedals({ ...base, ratios: [] }).items).toEqual([])
  })
})
