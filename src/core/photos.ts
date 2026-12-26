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

/** 「照片檔名」那一格是不是指這個檔（檔名不含副檔名時）。先比整格文字，比不到才把圖片副檔名去掉再比 */
const cellNames = (named: string) => [named, named.replace(/\.(png|jpe?g|webp)$/i, '')].map((s) => s.toLowerCase())

/** 檔名「編號-…」「編號_…」是誰的。編號 1 和 1-2 都符合時，歸比較長的那個 */
function ownerById(people: Person[], file: string): Person | undefined {
  const s = stem(file)
  let best: Person | undefined
  for (const p of people) {
    const id = p.id.trim()
    if (id && (s.startsWith(`${id}-`) || s.startsWith(`${id}_`)) && id.length > (best?.id.trim().length ?? 0)) best = p
  }
  return best
}

/**
 * 照片檔名（去掉「編號-」「編號_」後）切開的某一段，剛好是名單上另一個人的姓名，而且沒有本人姓名 → 回傳那個姓名。
 * 「正面」「Ming」這類註記不是任何人的姓名，不會回傳。
 */
export function otherNameInFile(person: Person, file: string, people: Person[]): string | null {
  const nfc = (s: string) => s.normalize('NFC').trim()
  const id = person.id.trim()
  let s = nfc(stem(file))
  if (id && (s.startsWith(`${id}-`) || s.startsWith(`${id}_`))) s = s.slice(id.length + 1).trim()
  const coarse = s.split(/[-_()（）\[\]【】,，、;；+&~～.．]+/).map((x) => x.trim()).filter(Boolean)
  // 英文姓名裡有空白，所以整段和用空白再切開的都要比
  const parts = [...new Set([s, ...coarse, ...coarse.flatMap((x) => x.split(/\s+/))])]
  const own = nfc(person.name)
  const others = new Set(people.map((p) => nfc(p.name)).filter((n) => n && n !== own))
  // 檔名裡有本人姓名（合照、註記）就不警告；「王小明」不算提到「王小」
  if (own && parts.some((x) => x.includes(own) && !others.has(x))) return null
  return parts.find((x) => others.has(x)) ?? null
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
  const byId = new Map<Person, string>()
  for (const f of sorted) {
    const p = ownerById(people, f)
    if (p && !byId.has(p)) byId.set(p, f)
  }

  for (const p of people) {
    const named = (p.fields[PHOTO_COLUMN] ?? '').trim()
    let hit: string | undefined
    if (named) {
      hit = files.find((f) => f === named) ?? lower.get(named.toLowerCase()) ?? cellNames(named).map((n) => lowerStem.get(n)).find(Boolean)
    } else {
      hit = byId.get(p)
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

/**
 * 新放進來的照片，檔名是「編號-…」或姓名，但那個人已經有別的照片（名單指定的，或原本對到的）→ 以新照片為準。
 * 原本那張也在這一批裡，就不動。before＝放進來之前每個人對到的照片。
 */
export function photosToReplace(people: Person[], added: string[], before: Record<string, string> = {}): { personId: string; file: string }[] {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const out: { personId: string; file: string }[] = []
  for (const p of people) {
    const named = (p.fields[PHOTO_COLUMN] ?? '').trim()
    const now = before[p.id]
    // 有照片：同檔名就是直接蓋掉，不用改指。還沒照片：名單指定的來了就照名單
    if (now ? added.some((f) => same(f, now)) : !named || added.some((f) => cellNames(named).includes(stem(f).toLowerCase()))) continue
    const name = p.name.trim()
    const sameName = people.filter((x) => x.name.trim() === name).length > 1
    const file = (now ? added.find((f) => same(stem(f), stem(now))) : undefined) ?? added.find((f) => ownerById(people, f) === p)
      ?? (name && !sameName ? added.find((f) => stem(f) === name) : undefined)
    if (file) out.push({ personId: p.id, file })
  }
  return out
}
