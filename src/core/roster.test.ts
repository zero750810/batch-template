import { describe, expect, it } from 'vitest'
import { buildPeople, detectColumn, parseSheets } from './roster'

describe('名單解析', () => {
  const sheets = [
    { name: '名單', rows: [['編號', '姓名', '地區', '職稱'], ['001', '王小明', '台北', '經理'], ['', '', '', ''], ['002', '陳美麗', '高雄', '副總']] },
    { name: '獎項', rows: [['編號', '獎項'], ['001', '服務金龍獎'], ['001', '年度之星達成8次'], ['999', 'XY'], ['002', '']] },
  ]
  it('偵測編號欄、姓名欄（大小寫與別名）', () => {
    expect(detectColumn(['No', 'Name'], ['編號', 'id', 'no'])).toBe('No')
    expect(detectColumn(['ID', '名字'], ['姓名', '名字', 'name'])).toBe('名字')
    expect(detectColumn(['a'], ['編號'])).toBeNull()
  })
  it('第一張表是名單、跳過空列；「獎項」表一獎一列', () => {
    const r = parseSheets(sheets)
    expect(r.headers).toEqual(['編號', '姓名', '地區', '職稱'])
    expect(r.rows).toHaveLength(2)
    expect(r.idColumn).toBe('編號')
    expect(r.nameColumn).toBe('姓名')
    expect(r.awardRows).toHaveLength(3)
  })
  it('以編號把獎項對到人，對不到的列為孤兒', () => {
    const r = parseSheets(sheets)
    const { people, orphanAwards } = buildPeople(r.rows, r.awardRows, r.idColumn, r.nameColumn)
    expect(people[0].awards.map((a) => a.name)).toEqual(['服務金龍獎', '年度之星達成8次'])
    expect(people[1].awards).toEqual([])
    expect(orphanAwards.map((o) => o.id)).toEqual(['999'])
  })
  it('編號欄有空白列：用「第N列」，不會跟真實編號撞號，並標記空白', () => {
    const r = parseSheets([{ name: '名單', rows: [['編號', '姓名'], ['1', '甲'], ['', '乙'], ['2', '丙']] }])
    const { people } = buildPeople(r.rows, r.awardRows, r.idColumn, r.nameColumn)
    expect(people.map((p) => p.id)).toEqual(['1', '第2列', '2'])
    expect(people.map((p) => !!p.idBlank)).toEqual([false, true, false])
    expect(new Set(people.map((p) => p.id)).size).toBe(3)
  })
  it('沒有編號欄時用列號當編號；獎項表排在第一張也能辨認', () => {
    const r = parseSheets([sheets[1], { name: 'Sheet1', rows: [['Name'], ['甲'], ['乙']] }])
    expect(r.headers).toEqual(['Name'])
    const { people } = buildPeople(r.rows, r.awardRows, r.idColumn, r.nameColumn)
    expect(people.map((p) => [p.id, p.name])).toEqual([['1', '甲'], ['2', '乙']])
  })
})

it('編號重複：每列仍是各自的人，並標記重複；獎項算給第一位', () => {
  const r = parseSheets([{ name: '名單', rows: [['編號', '姓名'], ['001', '甲'], ['001', '乙'], ['002', '丙']] }, { name: '獎項', rows: [['編號', '獎項'], ['001', '金獎']] }])
  const { people } = buildPeople(r.rows, r.awardRows, r.idColumn, r.nameColumn)
  expect(people.map((p) => [p.id, !!p.idDup, p.awards.length])).toEqual([['001', true, 1], ['001(2)', true, 0], ['002', false, 0]])
})
