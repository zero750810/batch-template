import { describe, expect, it } from 'vitest'
import { hasOpaqueEdges } from './alpha'

function img(w: number, h: number, alpha: (x: number, y: number) => number) {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[(y * w + x) * 4 + 3] = alpha(x, y)
  return d
}

describe('透明背景判定', () => {
  it('四邊全不透明 → 沒去背', () => {
    expect(hasOpaqueEdges(img(8, 8, () => 255), 8, 8)).toBe(true)
  })
  it('四邊都是透明 → 有去背', () => {
    expect(hasOpaqueEdges(img(8, 8, (x, y) => (x > 0 && y > 0 && x < 7 && y < 7 ? 255 : 0)), 8, 8)).toBe(false)
  })
  it('只要有一邊的一個像素透明就算有去背（人像下緣不透明、其他透明的情況）', () => {
    expect(hasOpaqueEdges(img(8, 8, (x, y) => (y === 7 ? 255 : 0)), 8, 8)).toBe(false)
    expect(hasOpaqueEdges(img(8, 8, (x, y) => (x === 3 && y === 0 ? 0 : 255)), 8, 8)).toBe(false)
  })
  it('半透明邊緣不算不透明', () => {
    expect(hasOpaqueEdges(img(4, 4, () => 128), 4, 4)).toBe(false)
  })
})
