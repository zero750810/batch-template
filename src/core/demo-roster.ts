import data from '../demo-data.json' with { type: 'json' }
import type { Sheet } from './roster'

export const DEMO_HEADERS: string[] = data.headers

/** 示範名單（同一份資料給畫面上的「載入示範」和 public/示範名單.xlsx 共用） */
export function demoSheets(count = data.people.length): Sheet[] {
  const rows: string[][] = [data.headers]
  const awards: string[][] = [['編號', '上行', '下行', '小標籤']]
  for (let i = 0; i < count; i++) {
    const [, name, region, dept, title, medals] = data.people[i % data.people.length] as [string, string, string, string, string, number]
    const id = String(i + 1).padStart(3, '0')
    rows.push([id, name, region, dept, title])
    if (medals === 1) {
      awards.push([id, ...data.singleAward])
    } else {
      for (const a of data.awardPool.slice(0, medals)) awards.push([id, ...a])
    }
  }
  return [{ name: '名單', rows }, { name: '獎項', rows: awards }]
}
