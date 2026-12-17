import { describe, expect, it } from 'vitest'
import { layoutMedals, splitRows } from './medals'

const base = { boxW: 1390, boxH: 440, maxPerRow: 5, gap: 20, maxSize: 530, aspect: 0.7 }

describe('獎牌排列', () => {
  it('9 顆、每列最多 5 → 5＋4', () => {
    expect(splitRows(9, 5)).toEqual([5, 4])
    const r = layoutMedals({ ...base, count: 9 })
    expect(r.rows).toEqual([5, 4])
    expect(r.positions).toHaveLength(9)
  })
  it('各列顆數平均：7 顆 N=4 → 4＋3，10 顆 N=4 → 4＋3＋3', () => {
    expect(splitRows(7, 4)).toEqual([4, 3])
    expect(splitRows(10, 4)).toEqual([4, 3, 3])
    expect(splitRows(5, 5)).toEqual([5])
    expect(splitRows(6, 5)).toEqual([3, 3])
  })
  it('每列置中、整組垂直置中', () => {
    const r = layoutMedals({ ...base, count: 9 })
    const row1 = r.positions.slice(0, 5)
    const row2 = r.positions.slice(5)
    const mid = (row: { x: number }[]) => (row[0].x + row[row.length - 1].x + r.medalW) / 2
    expect(mid(row1)).toBeCloseTo(base.boxW / 2, 6)
    expect(mid(row2)).toBeCloseTo(base.boxW / 2, 6)
    const totalH = 2 * r.medalH + base.gap
    expect(row1[0].y).toBeCloseTo((base.boxH - totalH) / 2, 6)
    expect(row2[0].y).toBeCloseTo(row1[0].y + r.medalH + base.gap, 6)
  })
  it('放得下框、不超過最大尺寸', () => {
    for (const count of [1, 2, 3, 5, 6, 9, 14]) {
      const r = layoutMedals({ ...base, count })
      expect(r.medalW).toBeLessThanOrEqual(base.maxSize + 1e-9)
      for (const p of r.positions) {
        expect(p.x).toBeGreaterThanOrEqual(-1e-6)
        expect(p.y).toBeGreaterThanOrEqual(-1e-6)
        expect(p.x + r.medalW).toBeLessThanOrEqual(base.boxW + 1e-6)
        expect(p.y + r.medalH).toBeLessThanOrEqual(base.boxH + 1e-6)
      }
    }
  })
  it('1 顆時放大置中（受最大尺寸與框高限制）', () => {
    const r = layoutMedals({ ...base, count: 1 })
    expect(r.rows).toEqual([1])
    // 框高 440 / 比例 0.7 = 628，最大尺寸 530 → 取 530
    expect(r.medalW).toBeCloseTo(530, 6)
    expect(r.positions[0].x).toBeCloseTo((base.boxW - 530) / 2, 6)
    expect(r.positions[0].y).toBeCloseTo((base.boxH - 530 * 0.7) / 2, 6)
    const r9 = layoutMedals({ ...base, count: 9 })
    expect(r.medalW).toBeGreaterThan(r9.medalW)
  })
  it('極端尺寸：框很矮時以高度為限；框很小不會變成 0 或負數；0 顆回傳空', () => {
    const flat = layoutMedals({ ...base, boxH: 100, count: 3 })
    expect(flat.medalH).toBeCloseTo(100, 6)
    const tiny = layoutMedals({ ...base, boxW: 10, boxH: 10, count: 9 })
    expect(tiny.medalW).toBeGreaterThanOrEqual(1)
    expect(layoutMedals({ ...base, count: 0 }).positions).toEqual([])
    expect(splitRows(3, 0)).toEqual([1, 1, 1]) // 每列最多 < 1 當成 1
  })
})
