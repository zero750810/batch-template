/**
 * 兩個分頁開同一場活動時的合併。base＝這個分頁上次看到的存檔，mine＝這個分頁現在的內容，theirs＝庫裡現在的內容。
 * 只有一邊改過的照改過的那邊；兩邊改到同一個值，後存的（mine）算。
 */
import type { ParsedRoster, Sheet, AwardPick } from './roster'
import type { PersonOverrides, Template } from './types'

export interface PhotoFileMeta { name: string; size: number; width: number; height: number; opaque: boolean; rev?: string }

export interface Meta {
  v: 1
  template: Template
  headers: string[]
  rawRows: Record<string, string>[]
  awardRows: ParsedRoster['awardRows']
  idColumn: string | null
  nameColumn: string | null
  rosterName: string
  /** 每放一次名單換一個 */
  rosterRev?: string
  sheets?: Sheet[]
  awardPick?: AwardPick | null
  unreadAwardSheet?: string
  photoFiles: PhotoFileMeta[]
  /** 按過「照片沒錯」的 */
  okPhotos?: string[]
  overrides: Record<string, PersonOverrides>
  currentPersonId: string
  view?: 'edit' | 'wall'
  packageProblems?: string[]
}

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  const keys = new Set([...Object.keys(x), ...Object.keys(y)])
  for (const k of keys) if (!same(x[k], y[k])) return false
  return true
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** 物件逐欄合併；陣列和單一值整個算 */
export function merge3<T>(base: T, mine: T, theirs: T): T {
  if (same(mine, base)) return theirs
  if (same(theirs, base) || !isObject(base) || !isObject(mine) || !isObject(theirs)) return mine
  const out: Record<string, unknown> = {}
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const v = merge3((base as Record<string, unknown>)[k], (mine as Record<string, unknown>)[k], (theirs as Record<string, unknown>)[k])
    if (v !== undefined) out[k] = v
  }
  return out as T
}

/** 有名字的清單（圖層、照片、圖片）逐項合併：任一邊刪掉就刪、任一邊新增就有；順序以有動過順序的那邊為準 */
export function mergeList<T>(base: T[], mine: T[], theirs: T[], keyOf: (x: T) => string): T[] {
  if (same(mine, base)) return theirs
  if (same(theirs, base)) return mine
  const map = (l: T[]) => new Map(l.map((x) => [keyOf(x), x]))
  const b = map(base), m = map(mine), t = map(theirs)
  const out = new Map<string, T>()
  for (const k of new Set([...m.keys(), ...t.keys()])) {
    const bv = b.get(k), mv = m.get(k), tv = t.get(k)
    if (mv !== undefined && tv !== undefined) out.set(k, bv === undefined ? mv : merge3(bv, mv, tv))
    // 只剩一邊有：原本沒有＝新增的；原本有＝另一邊刪掉了，除非這邊剛改過它
    else if (bv === undefined || !same(mv ?? tv, bv)) out.set(k, (mv ?? tv)!)
  }
  const order = (l: T[]) => l.map(keyOf).filter((k) => b.has(k) && out.has(k))
  const moved = !same(order(mine), order(base).filter((k) => m.has(k)))
  const [first, second] = moved ? [mine, theirs] : [theirs, mine]
  const keys = first.map(keyOf).filter((k) => out.has(k))
  second.forEach((x, i) => {
    const k = keyOf(x)
    if (!out.has(k) || keys.includes(k)) return
    const prev = second.slice(0, i).map(keyOf).reverse().find((p) => keys.includes(p))
    keys.splice(prev === undefined ? 0 : keys.indexOf(prev) + 1, 0, k)
  })
  return keys.map((k) => out.get(k)!)
}

const ROSTER = ['headers', 'rawRows', 'awardRows', 'idColumn', 'nameColumn', 'rosterName', 'rosterRev', 'sheets', 'awardPick', 'unreadAwardSheet'] as const

export function mergeMeta(base: Meta, mine: Meta, theirs: Meta): Meta {
  const out = { ...mine } as Meta
  const put = <K extends keyof Meta>(k: K, v: Meta[K]) => { if (v === undefined) delete out[k]; else out[k] = v }
  const whole = <K extends keyof Meta>(k: K) => put(k, same(mine[k], base[k]) ? theirs[k] : mine[k])

  const bt = base.template, mt = mine.template, tt = theirs.template
  out.template = {
    width: merge3(bt.width, mt.width, tt.width),
    height: merge3(bt.height, mt.height, tt.height),
    layers: mergeList(bt.layers, mt.layers, tt.layers, (x) => x.id),
    assets: mergeList(bt.assets, mt.assets, tt.assets, (x) => x.id),
    fonts: mergeList(bt.fonts, mt.fonts, tt.fonts, (x) => x.family),
    medals: mergeList(bt.medals, mt.medals, tt.medals, (x) => x.file),
  }

  // 有一邊換了整份名單，名單和跟著它的東西整組算，不把兩份名單混在一起
  const newMine = mine.rosterRev !== base.rosterRev, newTheirs = theirs.rosterRev !== base.rosterRev
  if (newMine || newTheirs) {
    const from = newMine ? mine : theirs
    for (const k of ROSTER) put(k, from[k] as never)
    out.overrides = from.overrides
  } else {
    for (const k of ROSTER) whole(k)
    if (base.rawRows.length === mine.rawRows.length && base.rawRows.length === theirs.rawRows.length) {
      out.rawRows = base.rawRows.map((r, i) => merge3(r, mine.rawRows[i], theirs.rawRows[i]))
    }
    out.overrides = merge3(base.overrides, mine.overrides, theirs.overrides)
  }

  out.photoFiles = mergeList(base.photoFiles, mine.photoFiles, theirs.photoFiles, (x) => x.name)
  put('okPhotos', mergeList(base.okPhotos ?? [], mine.okPhotos ?? [], theirs.okPhotos ?? [], (x) => x))
  whole('packageProblems')
  whole('currentPersonId')
  whole('view')
  return out
}
