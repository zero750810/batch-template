import { describe, expect, it } from 'vitest'
import { matchMedals, normalizeMedalName } from './medalmatch'
import type { Person } from './types'

const person = (id: string, ...names: string[]): Person => ({ id, name: id, fields: {}, awards: names.map((name) => ({ name })) })

describe('獎牌圖對應（檔名去副檔名＝獎項名稱）', () => {
  it('前後空白、全形空白與半形空白視為相同', () => {
    expect(normalizeMedalName('  COT 百萬　')).toBe('COT 百萬')
    const m = matchMedals([person('1', 'COT 百萬', ' 圓桌')], ['COT　百萬.png', '圓桌 .webp'])
    expect(m.missing).toEqual([])
    expect(m.unused).toEqual([])
  })
  it('其他字元必須完全相同（大小寫、標點不同就是找不到）', () => {
    const m = matchMedals([person('1', 'cot百萬')], ['COT百萬.png'])
    expect(m.missing.map((x) => x.name)).toEqual(['cot百萬'])
    expect(m.unused).toEqual(['COT百萬.png'])
  })
  it('找不到的獎項每種只報一次，附第一個人與人數', () => {
    const m = matchMedals([person('1', '甲'), person('2', '甲', '乙'), person('3', '乙', '乙')], [])
    expect(m.missing).toEqual([{ name: '甲', personId: '1', count: 2 }, { name: '乙', personId: '2', count: 2 }])
  })
  it('圖庫有圖但沒人用到', () => {
    const m = matchMedals([person('1', '甲')], ['甲.png', '丙.png'])
    expect(m.unused).toEqual(['丙.png'])
  })
  it('檔名裡有多個點時只去掉最後的副檔名', () => {
    const m = matchMedals([person('1', '達成 8.5 次')], ['達成 8.5 次.png'])
    expect(m.missing).toEqual([])
  })
})
