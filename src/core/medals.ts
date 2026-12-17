export interface MedalLayoutInput {
  /** 每顆獎牌的 寬/高 比例（順序＝排列順序） */
  ratios: number[]
  boxW: number
  boxH: number
  /** 每列最多幾顆 */
  maxPerRow: number
  gap: number
  /** 單顆最大高度 */
  maxHeight: number
}

export interface MedalItem { x: number; y: number; w: number; h: number }
export interface MedalLayoutResult {
  /** 每列顆數，例如 9 顆、每列最多 5 → [5, 4] */
  rows: number[]
  /** 統一高度 */
  height: number
  /** 依輸入順序，相對獎牌區左上角 */
  items: MedalItem[]
}

/** 列數 = ceil(n/N)，各列顆數盡量平均（多的排前面） */
export function splitRows(count: number, maxPerRow: number): number[] {
  if (count <= 0) return []
  const n = Math.max(1, Math.floor(maxPerRow))
  const rows = Math.ceil(count / n)
  const base = Math.floor(count / rows)
  const extra = count % rows
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0))
}

/**
 * 獎牌排列：每顆照自己的長寬比、整組統一高度；列數平均分、每列置中、整組在框內垂直置中。
 * 高度取「放得下」的最大值（最寬的那一列、總高度都要放得下），且不超過最大高度。
 */
export function layoutMedals(input: MedalLayoutInput): MedalLayoutResult {
  const { ratios, boxW, boxH, gap, maxHeight } = input
  const rows = splitRows(ratios.length, input.maxPerRow)
  if (!rows.length) return { rows, height: 0, items: [] }
  const groups: number[][] = []
  let at = 0
  for (const n of rows) { groups.push(ratios.slice(at, at + n)); at += n }
  let h = Math.min(maxHeight, (boxH - (rows.length - 1) * gap) / rows.length)
  for (const g of groups) {
    const sum = g.reduce((a, b) => a + b, 0)
    h = Math.min(h, (boxW - (g.length - 1) * gap) / sum)
  }
  h = Math.max(1, h)
  const totalH = rows.length * h + (rows.length - 1) * gap
  const top = (boxH - totalH) / 2
  const items: MedalItem[] = []
  groups.forEach((g, r) => {
    const rowW = g.reduce((a, b) => a + b * h, 0) + (g.length - 1) * gap
    let x = (boxW - rowW) / 2
    for (const ratio of g) {
      items.push({ x, y: top + r * (h + gap), w: ratio * h, h })
      x += ratio * h + gap
    }
  })
  return { rows, height: h, items }
}
