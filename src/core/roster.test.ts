import { describe, expect, it } from 'vitest'
import { buildPeople, detectColumn, parseSheets, readRosterFile, remapByRow, defaultAwardPick, pickedAwards } from './roster'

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

it('編號欄別名：工號、學號、員工編號；「編號」仍優先；獎項表也一樣', () => {
  for (const id of ['工號', '學號', '員工編號']) {
    const r = parseSheets([{ name: '名單', rows: [['姓名', id], ['甲', 'A7']] }, { name: '獎項', rows: [[id, '獎項'], ['A7', '金獎']] }])
    expect(r.idColumn, id).toBe(id)
    expect(buildPeople(r.rows, r.awardRows, r.idColumn, r.nameColumn).people[0].awards, id).toEqual([{ name: '金獎' }])
  }
  expect(parseSheets([{ name: '名單', rows: [['工號', '編號', '姓名']] }]).idColumn).toBe('編號')
  expect(parseSheets([{ name: '名單', rows: [['序號', '姓名']] }]).idColumn).toBeNull()
})

describe('獎項表的常見寫法', () => {
  const main = { name: '名單', rows: [['編號', '姓名'], ['1', '甲']] }
  const awards = (sheet: string, col: string) => parseSheets([main, { name: sheet, rows: [['編號', col], ['1', '金獎']] }])
  it('工作表名與欄名的別名都讀得到', () => {
    for (const s of ['獎項表', '得獎', '得獎名單', '獎牌', '奖项']) expect(awards(s, '獎項').awardRows, s).toHaveLength(1)
    for (const c of ['獎項名稱', '獎牌', '獎名', '奖项']) expect(awards('獎項', c).awardRows, c).toHaveLength(1)
  })
  it('名單本身叫「得獎名單」不會被當成獎項表', () => {
    const r = parseSheets([{ ...main, name: '得獎名單' }, { name: '說明', rows: [['請填寫']] }])
    expect(r.rows).toHaveLength(1)
    expect(r.unreadAwardSheet).toBeUndefined()
  })
  it('第一張工作表一定是名單：別名不套用在它身上（後面有空白表、沒有「姓名」欄也一樣）', () => {
    for (const name of ['得獎名單', '獎項表', '得獎', '獎牌']) {
      const r = parseSheets([{ name, rows: [['編號', '得獎人'], ['1', '甲']] }, { name: '工作表2', rows: [] }])
      expect([r.headers, r.rows.length, r.nameColumn], name).toEqual([['編號', '得獎人'], 1, '得獎人'])
    }
  })
  it('第一張就叫「獎項」：照舊當獎項表，名單取下一張', () => {
    const r = parseSheets([{ name: '獎項', rows: [['編號', '獎項'], ['1', '金獎']] }, main])
    expect([r.rows.length, r.headers, r.awardRows.length]).toEqual([1, ['編號', '姓名'], 1])
  })
  it('別的工作表有資料卻一個獎都沒讀到：記下工作表名', () => {
    expect(awards('獎項', '得什麼').unreadAwardSheet).toBe('獎項')
    expect(awards('工作表2', '項目').unreadAwardSheet).toBe('工作表2')
    expect(awards('獎項', '獎項').unreadAwardSheet).toBeUndefined()
  })
  it('空白工作表、只有標題列、一欄文字或「說明」頁不算', () => {
    for (const other of [{ name: '工作表2', rows: [] }, { name: '獎項', rows: [['編號', '獎項']] }, { name: '注意事項', rows: [['請先填寫'], ['照片要去背']] }, { name: '填寫說明', rows: [['欄位', '意思'], ['編號', '員工編號']] }]) {
      expect(parseSheets([main, other]).unreadAwardSheet, other.name).toBeUndefined()
    }
  })
})

it('CSV 的字照原樣讀，不會被當成日期或數字', async () => {
  const csv = '編號,姓名,梯次,分數\n001,甲,1-2,3/4\n002,乙,1.50,1E3\n'
  const r = await readRosterFile(new File([csv], '名單.csv'))
  expect(r.rows.map((x) => [x['編號'], x['梯次'], x['分數']])).toEqual([['001', '1-2', '3/4'], ['002', '1.50', '1E3']])
})

it('換編號欄：依列順序換成新編號，新舊編號交錯也不串到別人', () => {
  expect(remapByRow(['1', '2', '3'], ['2', '1', 'C'], { '1': 'a', '2': 'b' }, '2')).toEqual({ byId: { '2': 'a', '1': 'b' }, current: '1' })
  expect(remapByRow(['1'], ['A'], {}, '')).toEqual({ byId: {}, current: 'A' })
})

it('CSV 用 ="001" 保住前面的 0：讀成 001；其他等號開頭的字不動', async () => {
  const csv = '="編號",姓名,備註\n="001",甲,=1+1\n"=""002""",="乙","=""x""&""y"""\n'
  const r = await readRosterFile(new File([csv], '名單.csv'))
  expect(r.headers).toEqual(['編號', '姓名', '備註'])
  expect(r.rows.map((x) => [x['編號'], x['姓名'], x['備註']])).toEqual([['001', '甲', '=1+1'], ['002', '乙', '="x"&"y"']])
})

describe('手動指定獎項位置', () => {
  const sheets = [
    { name: '名單', rows: [['編號', '姓名', '得什麼'], ['001', '甲', '金獎'], ['', '', ''], ['', '乙', '銀獎']] },
    { name: '表揚', rows: [['代號', '得什麼'], ['001', '金獎'], ['001', '銀獎']] },
  ]
  it('另一張表：指定編號欄和獎項欄', () => {
    expect(defaultAwardPick(sheets, '表揚')).toEqual({ sheet: '表揚', column: null, idColumn: null })
    expect(pickedAwards(sheets, { sheet: '表揚', column: '得什麼', idColumn: null })).toEqual([])
    const rows = pickedAwards(sheets, { sheet: '表揚', column: '得什麼', idColumn: '代號' })
    const p = parseSheets(sheets)
    expect(buildPeople(p.rows, rows, p.idColumn, p.nameColumn).people[0].awards.map((a) => a.name)).toEqual(['金獎', '銀獎'])
  })
  it('寫在名單同一張表：照列算，編號空白的人也拿得到', () => {
    const p = parseSheets(sheets)
    const rows = pickedAwards(sheets, { sheet: '名單', column: '得什麼', idColumn: null })
    expect(buildPeople(p.rows, rows, p.idColumn, p.nameColumn).people.map((x) => x.awards.map((a) => a.name))).toEqual([['金獎'], ['銀獎']])
  })
})
