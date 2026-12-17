export interface MedalLayoutInput {
  count: number
  boxW: number
  boxH: number
  /** 每列最多幾顆 */
  maxPerRow: number
  gap: number
  /** 單顆最大寬度 */
  maxSize: number
  /** 高 / 寬 */
  aspect: number
}

export interface MedalLayoutResult {
  /** 每列顆數，例如 9 顆、每列最多 5 → [5, 4] */
  rows: number[]
  medalW: number
  medalH: number
  /** 每顆左上角，相對獎牌區左上角 */
  positions: { x: number; y: number }[]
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
 * 獎牌排列：每列置中、整組在框內垂直置中，
 * 等比縮放到放得下且不超過最大尺寸；只有 1 顆時放大到最大尺寸（或框的極限）置中。
 */
export function layoutMedals(input: MedalLayoutInput): MedalLayoutResult {
  const { count, boxW, boxH, gap, maxSize, aspect } = input
  const rows = splitRows(count, input.maxPerRow)
  if (rows.length === 0) return { rows, medalW: 0, medalH: 0, positions: [] }
  const widest = Math.max(...rows)
  const byWidth = (boxW - (widest - 1) * gap) / widest
  const byHeight = (boxH - (rows.length - 1) * gap) / (rows.length * aspect)
  const medalW = Math.max(1, Math.min(byWidth, byHeight, maxSize))
  const medalH = medalW * aspect
  const totalH = rows.length * medalH + (rows.length - 1) * gap
  const top = (boxH - totalH) / 2
  const positions: { x: number; y: number }[] = []
  rows.forEach((n, r) => {
    const rowW = n * medalW + (n - 1) * gap
    const left = (boxW - rowW) / 2
    for (let i = 0; i < n; i++) {
      positions.push({ x: left + i * (medalW + gap), y: top + r * (medalH + gap) })
    }
  })
  return { rows, medalW, medalH, positions }
}
