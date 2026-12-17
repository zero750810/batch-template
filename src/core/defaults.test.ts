import { describe, expect, it } from 'vitest'
import { newLayer } from './defaults'
import { layoutMedals } from './medals'

describe('新增獎牌組的預設值', () => {
  it('單顆最大寬度約為獎牌區寬的 30%，且不超過設計寬度的 1.4 倍；只有 1 顆時不會變巨大徽章', () => {
    const l = newLayer('medal', 1440, 2160)
    if (l.type !== 'medal') throw new Error()
    expect(l.maxSize).toBeLessThanOrEqual(l.medal.width * 1.4)
    expect(l.maxSize).toBeLessThanOrEqual(l.width * 0.3 + 1)
    const one = layoutMedals({ count: 1, boxW: l.width, boxH: l.height, maxPerRow: l.maxPerRow, gap: l.gap, maxSize: l.maxSize, aspect: l.medal.height / l.medal.width })
    expect(one.medalW).toBe(415) // 區寬 1440×0.96=1382.4，30% ≈ 415，小於 1.4×300=420；框高 432÷0.7 放得下
  })
})
