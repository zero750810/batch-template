import { describe, expect, it } from 'vitest'
import { mergeList, mergeMeta, type Meta } from './merge'

const layer = (id: string, x = 0, y = 0) => ({ id, type: 'image' as const, name: id, assetId: null, x, y, width: 1, height: 1, rotation: 0, visible: true, locked: false })
const meta = (o: Partial<Meta> = {}): Meta => ({
  v: 1, template: { width: 100, height: 100, layers: [layer('a'), layer('b')], assets: [], fonts: [], medals: [] },
  headers: ['編號', '姓名'], rawRows: [{ 編號: '001', 姓名: '甲' }, { 編號: '002', 姓名: '乙' }], awardRows: [], idColumn: '編號', nameColumn: '姓名',
  rosterName: 'a.xlsx', photoFiles: [], overrides: {}, currentPersonId: '001', ...o,
})
const photo = (name: string, rev = '1') => ({ name, rev, size: 1, width: 1, height: 1, opaque: false })
const edit = (m: Meta, fn: (m: Meta) => void) => { const c = structuredClone(m); fn(c); return c }

describe('兩個分頁的合併', () => {
  const base = meta()
  it('各改各的：都留著', () => {
    const mine = edit(base, (m) => { m.template.layers[0].x = 5; m.photoFiles.push(photo('1.png')); m.overrides['001'] = { a: { dx: 1, dy: 0, scale: 1 } } })
    const theirs = edit(base, (m) => { m.template.layers[0].y = 7; m.template.layers.push(layer('c')); m.photoFiles.push(photo('2.png')); m.overrides['002'] = { a: { dx: 2, dy: 0, scale: 1 } } })
    const r = mergeMeta(base, mine, theirs)
    expect(r.template.layers.map((l) => [l.id, l.x, l.y])).toEqual([['a', 5, 7], ['b', 0, 0], ['c', 0, 0]])
    expect(r.photoFiles.map((p) => p.name).sort()).toEqual(['1.png', '2.png'])
    expect(Object.keys(r.overrides).sort()).toEqual(['001', '002'])
  })
  it('這邊沒改：整個照庫裡的，不會拿舊的蓋回去', () => {
    const theirs = edit(base, (m) => { m.template.layers.pop(); m.rawRows = []; m.rosterRev = 'r2' })
    expect(mergeMeta(base, structuredClone(base), theirs)).toMatchObject({ rawRows: [], template: { layers: [{ id: 'a' }] } })
  })
  it('一邊刪圖層、另一邊改別的圖層：刪掉的不會回來', () => {
    const r = mergeMeta(base, edit(base, (m) => { m.template.layers[1].x = 9 }), edit(base, (m) => { m.template.layers.shift() }))
    expect(r.template.layers.map((l) => [l.id, l.x])).toEqual([['b', 9]])
  })
  it('一邊換整份名單、另一邊改舊名單的微調：名單整組算新的，不混在一起', () => {
    const mine = edit(base, (m) => { m.overrides['001'] = { a: { dx: 1, dy: 0, scale: 1 } } })
    const theirs = edit(base, (m) => { m.rosterRev = 'r2'; m.rawRows = [{ 編號: '001', 姓名: '丙' }] })
    const r = mergeMeta(base, mine, theirs)
    expect(r.rawRows).toEqual([{ 編號: '001', 姓名: '丙' }])
    expect(r.overrides).toEqual({})
  })
  it('兩邊替不同人換照片：兩列都留', () => {
    const r = mergeMeta(base, edit(base, (m) => { m.rawRows[0].照片檔名 = 'x.png' }), edit(base, (m) => { m.rawRows[1].照片檔名 = 'y.png' }))
    expect(r.rawRows.map((x) => x.照片檔名)).toEqual(['x.png', 'y.png'])
  })
  it('兩邊改到同一個值：後存的算', () => {
    expect(mergeMeta(base, edit(base, (m) => { m.template.width = 1 }), edit(base, (m) => { m.template.width = 2 })).template.width).toBe(1)
  })
  it('清單順序：誰動過順序照誰的，另一邊新增的也在', () => {
    const k = (x: string) => x
    expect(mergeList(['a', 'b', 'c'], ['a', 'b', 'c', 'd'], ['c', 'a', 'b'], k)).toEqual(['c', 'd', 'a', 'b'])
    expect(mergeList(['a', 'b'], ['b', 'a'], ['a', 'b', 'e'], k)).toEqual(['b', 'e', 'a'])
  })
})
