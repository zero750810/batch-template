import type { Person } from './types'

export const PHOTO_COLUMN = '照片檔名'

export interface PhotoMatch {
  /** 人 → 檔名 */
  byPerson: Record<string, string>
  /** 沒有對到照片的人（含名單指定的檔案不存在） */
  missing: string[]
  /** 同一張照片被對到多個人 */
  multi: { file: string; personIds: string[] }[]
  /** 沒有對到任何人的照片 */
  unused: string[]
}

function stem(file: string): string {
  const i = file.lastIndexOf('.')
  return (i > 0 ? file.slice(0, i) : file).trim()
}

/**
 * 對應優先序：
 *  1. 名單有「照片檔名」欄且該格有填 → 用它（可省略副檔名）
 *  2. 檔名（去副檔名）開頭為「編號-」或「編號_」
 *  3. 檔名（去副檔名）等於姓名
 */
export function matchPhotos(people: Person[], files: string[]): PhotoMatch {
  const sorted = [...files].sort((a, b) => a.localeCompare(b, 'zh-Hant'))
  const lower = new Map<string, string>()
  const lowerStem = new Map<string, string>()
  for (const f of sorted) {
    lower.set(f.toLowerCase(), f)
    if (!lowerStem.has(stem(f).toLowerCase())) lowerStem.set(stem(f).toLowerCase(), f)
  }
  const byPerson: Record<string, string> = {}
  const missing: string[] = []

  for (const p of people) {
    const named = (p.fields[PHOTO_COLUMN] ?? '').trim()
    let hit: string | undefined
    if (named) {
      hit = lower.get(named.toLowerCase()) ?? lowerStem.get(stem(named).toLowerCase())
    } else {
      const id = p.id.trim()
      if (id) hit = sorted.find((f) => stem(f).startsWith(`${id}-`) || stem(f).startsWith(`${id}_`))
      if (!hit && p.name.trim()) hit = sorted.find((f) => stem(f) === p.name.trim())
    }
    if (hit) byPerson[p.id] = hit
    else missing.push(p.id)
  }

  const users = new Map<string, string[]>()
  for (const [pid, f] of Object.entries(byPerson)) users.set(f, [...(users.get(f) ?? []), pid])
  const multi = [...users.entries()].filter(([, ids]) => ids.length > 1).map(([file, personIds]) => ({ file, personIds }))
  const unused = sorted.filter((f) => !users.has(f))
  return { byPerson, missing, multi, unused }
}
