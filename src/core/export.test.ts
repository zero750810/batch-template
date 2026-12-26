import { describe, expect, it } from 'vitest'
import { safeFileName } from './export'
import type { Person } from './types'

const P = (id: string, name: string): Person => ({ id, name, fields: {}, awards: [] })
const bytes = (s: string) => new TextEncoder().encode(s).length

describe('匯出檔名', () => {
  it('整個檔名（含流水號與副檔名）不超過 200 bytes，不切壞字', () => {
    const used = new Set<string>()
    for (const ch of ['王', '𠮷', '👨‍👩‍👧‍👦']) {
      const p = P('001', ch.repeat(100))
      for (const name of [safeFileName(p, 'webp', used), safeFileName(p, 'webp', used)]) {
        expect(bytes(name), name).toBeLessThanOrEqual(200)
        expect(name.replaceAll(ch, ''), name).toMatch(/^001-(\(2\))?\.webp$/)
        expect(bytes(name) + bytes(ch), name).toBeGreaterThan(200) // 沒有多砍
      }
    }
  })
  it('短檔名照舊，重複的加流水號', () => {
    const used = new Set<string>()
    expect(safeFileName(P('1', '甲/乙'), 'png', used)).toBe('1-甲_乙.png')
    expect(safeFileName(P('1', '甲/乙'), 'png', used)).toBe('1-甲_乙(2).png')
  })
})
