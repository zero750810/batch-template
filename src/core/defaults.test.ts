import { describe, expect, it } from 'vitest'
import { newLayer } from './defaults'
import { layoutMedals } from './medals'

describe('新增獎牌組的預設值', () => {
  it('單顆最大高度約為獎牌區高的一半；只有 1 顆時不會變巨大徽章，9 顆仍排得下', () => {
    const l = newLayer('medal', 1440, 2160)
    if (l.type !== 'medal') throw new Error()
    expect(l.maxHeight).toBe(Math.round(l.height * 0.5))
    const base = { boxW: l.width, boxH: l.height, maxPerRow: l.maxPerRow, gap: l.gap, maxHeight: l.maxHeight }
    expect(layoutMedals({ ...base, ratios: [1] }).height).toBe(l.maxHeight)
    const nine = layoutMedals({ ...base, ratios: Array(9).fill(1) })
    expect(nine.rows).toEqual([5, 4])
    expect(nine.height).toBeLessThanOrEqual(l.maxHeight)
  })
})
