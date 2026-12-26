import * as XLSX from 'xlsx'
import type { Award, Person } from './types'

export interface Sheet { name: string; rows: string[][] }

export interface ParsedRoster {
  headers: string[]
  rows: Record<string, string>[]
  /** row＝獎項寫在名單同一張表時的第幾列（直接算給那個人，不靠編號） */
  awardRows: { id: string; award: Award; row?: number }[]
  /** 檔案裡的工作表原樣留著，讀不到獎項時讓人當場選 */
  sheets?: Sheet[]
  idColumn: string | null
  nameColumn: string | null
  /** 一個獎項都沒讀到，但這張工作表裡有資料 */
  unreadAwardSheet?: string
}

const ID_NAMES = ['編號', 'id', 'no', 'no.', '員編', '編碼', '工號', '學號', '員工編號']
const NAME_NAMES = ['姓名', '名字', 'name']
export const AWARD_SHEET = '獎項'
const AWARD_SHEET_ALIASES = ['獎項表', '得獎', '得獎名單', '獎牌', '奖项']
const AWARD_NAMES = [AWARD_SHEET, '獎項名稱', '獎牌', '獎名', '奖项']

export function detectColumn(headers: string[], candidates: string[]): string | null {
  const lc = candidates.map((c) => c.toLowerCase())
  for (const c of lc) {
    const h = headers.find((x) => x.trim().toLowerCase() === c)
    if (h !== undefined) return h
  }
  return null
}

const cell = (v: unknown) => (v === undefined || v === null ? '' : String(v)).trim()

function findAwardSheet(sheets: Sheet[]): Sheet | undefined {
  const named = (n: string) => sheets.find((s) => s.name.trim() === n)
  const exact = named(AWARD_SHEET)
  if (exact) return exact
  // 別名不套用在第一張表：第一張一定是名單（例如名單就叫「得獎名單」）
  return AWARD_SHEET_ALIASES.map(named).find((s) => s && s !== sheets[0])
}

/** 名單以外、看起來是表格且有資料的工作表。說明頁、空白表、只有一欄文字的不算 */
function unreadSheet(sheets: Sheet[], main: Sheet | undefined, awardSheet: Sheet | undefined): string | undefined {
  const filled = (r: string[] = []) => r.filter((c) => cell(c) !== '').length
  if (awardSheet?.rows.slice(1).some((r) => filled(r))) return awardSheet.name
  return sheets.find((s) => s !== main && s !== awardSheet && !/說明|説明|备注|備註|readme/i.test(s.name)
    && filled(s.rows[0]) >= 2 && s.rows.slice(1).some((r) => filled(r) >= 2))?.name
}

/** 純函式：把工作表的二維陣列整理成名單。第一張表＝名單，名為「獎項」（或常見別名）的表＝獎項。 */
export function parseSheets(sheets: Sheet[]): ParsedRoster {
  const awardSheet = findAwardSheet(sheets)
  const main = sheets.find((s) => s !== awardSheet) ?? sheets[0]
  const headers: string[] = []
  const rows: Record<string, string>[] = []
  if (main && main.rows.length) {
    main.rows[0].forEach((h, i) => {
      let name = cell(h) || `欄${i + 1}`
      while (headers.includes(name)) name += '_'
      headers.push(name)
    })
    for (const r of main.rows.slice(1)) {
      if (r.every((c) => cell(c) === '')) continue
      const obj: Record<string, string> = {}
      headers.forEach((h, i) => (obj[h] = cell(r[i])))
      rows.push(obj)
    }
  }
  const idColumn = detectColumn(headers, ID_NAMES)
  const nameColumn = detectColumn(headers, NAME_NAMES) ?? headers.find((h) => h !== idColumn) ?? null

  const awardRows: ParsedRoster['awardRows'] = []
  if (awardSheet && awardSheet.rows.length) {
    const ah = awardSheet.rows[0].map(cell)
    const idC = detectColumn(ah, ID_NAMES) ?? '編號'
    const awardColumn = detectColumn(ah, AWARD_NAMES)
    const iId = ah.indexOf(idC)
    const iName = awardColumn === null ? -1 : ah.indexOf(awardColumn)
    for (const r of awardSheet.rows.slice(1)) {
      if (r.every((c) => cell(c) === '')) continue
      const name = iName >= 0 ? cell(r[iName]) : ''
      if (name) awardRows.push({ id: iId >= 0 ? cell(r[iId]) : '', award: { name } })
    }
  }
  const unreadAwardSheet = awardRows.length ? undefined : unreadSheet(sheets, main, awardSheet)
  return { headers, rows, awardRows, sheets, idColumn, nameColumn, ...(unreadAwardSheet ? { unreadAwardSheet } : {}) }
}

/** 人手動指定的獎項位置 */
export interface AwardPick { sheet: string; column: string | null; idColumn: string | null }

/** 工作表的欄名（和名單同一套規則：空白叫「欄N」，重複的加底線） */
export function headersOf(sheet: Sheet | undefined): string[] {
  const headers: string[] = []
  sheet?.rows[0]?.forEach((h, i) => {
    let name = cell(h) || `欄${i + 1}`
    while (headers.includes(name)) name += '_'
    headers.push(name)
  })
  return headers
}

export const mainSheet = (sheets: Sheet[]): Sheet | undefined => {
  const award = findAwardSheet(sheets)
  return sheets.find((s) => s !== award) ?? sheets[0]
}

export const defaultAwardPick = (sheets: Sheet[], name: string): AwardPick => {
  const headers = headersOf(sheets.find((s) => s.name === name))
  return { sheet: name, column: detectColumn(headers, AWARD_NAMES), idColumn: detectColumn(headers, ID_NAMES) }
}

export function pickedAwards(sheets: Sheet[], pick: AwardPick): ParsedRoster['awardRows'] {
  const sheet = sheets.find((s) => s.name === pick.sheet)
  const headers = headersOf(sheet)
  const iName = pick.column === null ? -1 : headers.indexOf(pick.column)
  if (!sheet || iName < 0) return []
  const data = sheet.rows.slice(1).filter((r) => r.some((c) => cell(c) !== ''))
  if (sheet === mainSheet(sheets)) return data.flatMap((r, row) => (cell(r[iName]) ? [{ id: '', row, award: { name: cell(r[iName]) } }] : []))
  const iId = pick.idColumn === null ? -1 : headers.indexOf(pick.idColumn)
  if (iId < 0) return []
  return data.flatMap((r) => (cell(r[iName]) ? [{ id: cell(r[iId]), award: { name: cell(r[iName]) } }] : []))
}

export interface BuiltPeople { people: Person[]; orphanAwards: { id: string; award: Award }[] }

export function buildPeople(
  rows: Record<string, string>[],
  awardRows: ParsedRoster['awardRows'],
  idColumn: string | null,
  nameColumn: string | null,
): BuiltPeople {
  const givenOf = (r: Record<string, string>) => (idColumn ? (r[idColumn] ?? '').trim() : '')
  const count = new Map<string, number>()
  for (const r of rows) count.set(givenOf(r), (count.get(givenOf(r)) ?? 0) + 1)
  const used = new Set<string>()
  const people: Person[] = rows.map((r, i) => {
    const given = givenOf(r)
    // 有編號欄但這列空白：用「第N列」，不會跟真實編號（通常是數字或代號）撞號
    let id = given || (idColumn ? `第${i + 1}列` : String(i + 1))
    const base = id
    for (let n = 2; used.has(id) || (id !== given && count.has(id)); n++) id = `${base}(${n})`
    used.add(id)
    return { id, name: (nameColumn ? r[nameColumn] : '') || '', fields: r, awards: [], ...(idColumn && !given ? { idBlank: true } : {}), ...(given && count.get(given)! > 1 ? { idDup: true } : {}) }
  })
  const byId = new Map(people.map((p) => [p.id, p]))
  const orphanAwards: BuiltPeople['orphanAwards'] = []
  for (const a of awardRows) {
    const p = a.row === undefined ? byId.get(a.id) : people[a.row]
    if (p) p.awards.push(a.award)
    else orphanAwards.push(a)
  }
  return { people, orphanAwards }
}

/** 編號換了一套時，把用編號記的東西（單人微調、目前選的人）依列順序搬到新編號 */
export function remapByRow<T>(oldIds: string[], newIds: string[], byId: Record<string, T>, current: string): { byId: Record<string, T>; current: string } {
  return {
    byId: Object.fromEntries(oldIds.flatMap((id, i) => (id in byId ? [[newIds[i], byId[id]]] : []))),
    current: newIds[oldIds.indexOf(current)] ?? newIds[0] ?? '',
  }
}

function decodeCsv(buf: ArrayBuffer): string {
  let s = new TextDecoder('utf-8').decode(buf)
  if (s.includes('�')) s = new TextDecoder('big5').decode(buf)
  return s.replace(/^﻿/, '')
}

/** CSV 為了保住前面的 0 常寫成 ="001"（Excel 打開會顯示 001）；照原字讀進來後要剝掉外面那層 */
const unwrapText = (s: string) => {
  const m = /^="((?:[^"]|"")*)"$/.exec(s)
  return m ? m[1].replace(/""/g, '"') : s
}

export const MAX_PEOPLE = 5000
const MAX_CELLS = 2_000_000

/** message 直接給使用者看 */
export class RosterError extends Error {}

/**
 * 工作表「宣告」的範圍可能大得離譜（A1:XFD1048576，實際只有幾格），照著跑會卡死。
 * 所以只看真的有字的格子：用到哪幾列、哪幾欄，就只讀那些。
 */
function sheetValues(ws: XLSX.WorkSheet): string[][] {
  const rows = new Set<number>(), cols = new Set<number>()
  for (const key in ws) {
    if (key.startsWith('!')) continue
    const { v } = ws[key] as XLSX.CellObject
    if (v === undefined || String(v).trim() === '') continue
    const { r, c } = XLSX.utils.decode_cell(key)
    rows.add(r); cols.add(c)
  }
  if (rows.size * cols.size > MAX_CELLS) throw new RosterError('名單檔的內容太多，請刪掉用不到的列和欄再放一次')
  const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b)
  const cs = sorted(cols)
  return sorted(rows).map((r) => cs.map((c) => {
    const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined
    return cell?.v === undefined ? '' : XLSX.utils.format_cell(cell)
  }))
}

/** 瀏覽器端：讀 xlsx / csv 檔 */
export async function readRosterFile(file: File): Promise<ParsedRoster> {
  const buf = await file.arrayBuffer()
  const isCsv = /\.(csv|txt)$/i.test(file.name)
  const wb = isCsv ? XLSX.read(decodeCsv(buf), { type: 'string', raw: true }) : XLSX.read(buf, { type: 'array' })
  const sheets: Sheet[] = wb.SheetNames.map((name) => {
    const rows = sheetValues(wb.Sheets[name])
    return { name, rows: isCsv ? rows.map((r) => r.map((c) => unwrapText(String(c)))) : rows }
  })
  const roster = parseSheets(sheets)
  if (roster.rows.length > MAX_PEOPLE) throw new RosterError(`名單超過 ${MAX_PEOPLE} 人（這份有 ${roster.rows.length} 人），請分成幾份，一次放一份`)
  return roster
}
