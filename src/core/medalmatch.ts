import type { Person } from './types'

/** 比對用的名稱：去頭尾空白（含全形空白），全形空白視為半形空白，其餘須完全相同 */
export function normalizeMedalName(s: string): string {
  return s.replace(/\u3000/g, ' ').trim()
}

export function stemOf(file: string): string {
  const i = file.lastIndexOf('.')
  return i > 0 ? file.slice(0, i) : file
}

export interface MedalMatch {
  /** 正規化後的獎項名稱 → 圖庫檔名 */
  byName: Map<string, string>
  /** 找不到圖的獎項（每種一筆），附第一個用到它的人與用到的人數 */
  missing: { name: string; personId: string; count: number }[]
  /** 圖庫有圖但沒有人用到 */
  unused: string[]
}

export function matchMedals(people: Person[], files: string[]): MedalMatch {
  const sorted = [...files].sort((a, b) => a.localeCompare(b, 'zh-Hant'))
  const byName = new Map<string, string>()
  for (const f of sorted) {
    const k = normalizeMedalName(stemOf(f))
    if (!byName.has(k)) byName.set(k, f)
  }
  const need = new Map<string, { name: string; personId: string; count: number }>()
  const usedKeys = new Set<string>()
  for (const p of people) {
    const seenHere = new Set<string>()
    for (const a of p.awards) {
      const k = normalizeMedalName(a.name)
      if (!k) continue
      usedKeys.add(k)
      if (byName.has(k) || seenHere.has(k)) continue
      seenHere.add(k)
      const cur = need.get(k)
      if (cur) cur.count++
      else need.set(k, { name: k, personId: p.id, count: 1 })
    }
  }
  const unused = sorted.filter((f) => !usedKeys.has(normalizeMedalName(stemOf(f))))
  return { byName, missing: [...need.values()], unused }
}
