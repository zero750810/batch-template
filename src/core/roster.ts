import * as XLSX from 'xlsx'
import type { Award, Person } from './types'

export interface Sheet { name: string; rows: string[][] }

export interface ParsedRoster {
  headers: string[]
  rows: Record<string, string>[]
  awardRows: { id: string; award: Award }[]
  idColumn: string | null
  nameColumn: string | null
}

const ID_NAMES = ['編號', 'id', 'no', 'no.', '員編', '編碼']
const NAME_NAMES = ['姓名', '名字', 'name']
export const AWARD_SHEET = '獎項'

export function detectColumn(headers: string[], candidates: string[]): string | null {
  const lc = candidates.map((c) => c.toLowerCase())
  for (const c of lc) {
    const h = headers.find((x) => x.trim().toLowerCase() === c)
    if (h !== undefined) return h
  }
  return null
}

const cell = (v: unknown) => (v === undefined || v === null ? '' : String(v)).trim()

/** 純函式：把工作表的二維陣列整理成名單。第一張表＝名單，名為「獎項」的表＝獎項。 */
export function parseSheets(sheets: Sheet[]): ParsedRoster {
  const awardSheet = sheets.find((s) => s.name.trim() === AWARD_SHEET)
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
    const col = (n: string) => ah.indexOf(n)
    const iId = ah.indexOf(idC)
    const iName = col('獎項')
    for (const r of awardSheet.rows.slice(1)) {
      if (r.every((c) => cell(c) === '')) continue
      const name = iName >= 0 ? cell(r[iName]) : ''
      if (name) awardRows.push({ id: iId >= 0 ? cell(r[iId]) : '', award: { name } })
    }
  }
  return { headers, rows, awardRows, idColumn, nameColumn }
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
    const p = byId.get(a.id)
    if (p) p.awards.push(a.award)
    else orphanAwards.push(a)
  }
  return { people, orphanAwards }
}

function decodeCsv(buf: ArrayBuffer): string {
  let s = new TextDecoder('utf-8').decode(buf)
  if (s.includes('�')) s = new TextDecoder('big5').decode(buf)
  return s.replace(/^﻿/, '')
}

/** 瀏覽器端：讀 xlsx / csv 檔 */
export async function readRosterFile(file: File): Promise<ParsedRoster> {
  const buf = await file.arrayBuffer()
  const isCsv = /\.(csv|txt)$/i.test(file.name)
  const wb = isCsv ? XLSX.read(decodeCsv(buf), { type: 'string' }) : XLSX.read(buf, { type: 'array' })
  const sheets: Sheet[] = wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: false, defval: '' }) as string[][],
  }))
  return parseSheets(sheets)
}
