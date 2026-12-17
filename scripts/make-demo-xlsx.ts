// 產生 public/示範名單.xlsx：pnpm demo:xlsx
import * as fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { demoSheets } from '../src/core/demo-roster.ts'

XLSX.set_fs(fs)
const wb = XLSX.utils.book_new()
for (const s of demoSheets()) {
  const ws = XLSX.utils.aoa_to_sheet(s.rows)
  ws['!cols'] = s.rows[0].map((_, i) => ({ wch: i === 0 ? 8 : 16 }))
  XLSX.utils.book_append_sheet(wb, ws, s.name)
}
XLSX.writeFile(wb, fileURLToPath(new URL('../public/示範名單.xlsx', import.meta.url)))
console.log('已寫入 public/示範名單.xlsx')
