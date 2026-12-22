import { describe, expect, it } from 'vitest'
import { matchPhotos, photosToReplace } from './photos'
import type { Person } from './types'

const P = (id: string, name: string, extra: Record<string, string> = {}): Person => ({ id, name, fields: { 編號: id, 姓名: name, ...extra }, awards: [] })

describe('照片對應', () => {
  it('規則 2：檔名以「編號-」或「編號_」開頭', () => {
    const r = matchPhotos([P('001', '王小明'), P('002', '陳美麗')], ['001-王小明.png', '002_whatever.webp'])
    expect(r.byPerson).toEqual({ '001': '001-王小明.png', '002': '002_whatever.webp' })
    expect(r.missing).toEqual([])
    expect(r.unused).toEqual([])
  })
  it('規則 2 不會把編號 1 對到 10-xxx', () => {
    const r = matchPhotos([P('1', '甲')], ['10-乙.png'])
    expect(r.byPerson).toEqual({})
    expect(r.missing).toEqual(['1'])
    expect(r.unused).toEqual(['10-乙.png'])
  })
  it('規則 3：檔名等於姓名', () => {
    const r = matchPhotos([P('7', '林小華')], ['林小華.jpg'])
    expect(r.byPerson['7']).toBe('林小華.jpg')
  })
  it('規則 1 優先：名單有「照片檔名」欄就用它，可省略副檔名、不分大小寫', () => {
    const people = [P('1', '甲', { 照片檔名: 'ABC.JPG' }), P('2', '乙', { 照片檔名: 'zzz' })]
    const r = matchPhotos(people, ['abc.jpg', 'zzz.png', '1-甲.png'])
    expect(r.byPerson).toEqual({ '1': 'abc.jpg', '2': 'zzz.png' })
    expect(r.unused).toEqual(['1-甲.png'])
  })
  it('名單指定的檔案不存在 → 缺照片（不退回其他規則）', () => {
    const r = matchPhotos([P('1', '甲', { 照片檔名: 'nope.png' })], ['1-甲.png'])
    expect(r.missing).toEqual(['1'])
  })
  it('照片檔名欄是空的 → 退回規則 2、3', () => {
    const r = matchPhotos([P('1', '甲', { 照片檔名: '' })], ['1-甲.png'])
    expect(r.byPerson['1']).toBe('1-甲.png')
  })
  it('一張照片對到多人 → 列入異常', () => {
    // 1-乙.png 符合甲的規則 2（編號 1），同時等於乙的姓名… 這裡讓檔名＝「乙」並且以 2- 開頭不可能，改用規則 1 與規則 3 撞同一檔
    const people = [P('1', '甲', { 照片檔名: '共用.png' }), P('2', '共用')]
    const r = matchPhotos(people, ['共用.png'])
    expect(r.multi).toEqual([{ file: '共用.png', personIds: ['1', '2'] }])
  })
  it('找不到對象的照片列入 unused，沒照片的人列入 missing', () => {
    const r = matchPhotos([P('1', '甲'), P('2', '乙')], ['1-甲.png', '路人.png'])
    expect(r.missing).toEqual(['2'])
    expect(r.unused).toEqual(['路人.png'])
  })
})

describe('換照片：新照片用姓名當檔名，名單卻指定了別的檔名', () => {
  const people = [P('001', '王小明', { 照片檔名: '001.png' }), P('002', '陳美麗', { 照片檔名: '002.png' }), P('003', '林志豪')]
  it('以新照片為準；名單沒指定的照原本規則', () => {
    expect(photosToReplace(people, ['王小明.jpg', '002-新.png', '林志豪.png'])).toEqual([{ personId: '001', file: '王小明.jpg' }, { personId: '002', file: '002-新.png' }])
  })
  it('名單指定的那張也一起放進來就照名單；同名同姓不猜', () => {
    expect(photosToReplace(people, ['001.png', '王小明.jpg'])).toEqual([])
    expect(photosToReplace([...people, P('009', '王小明')], ['王小明.jpg'])).toEqual([])
  })
  it('原本用姓名對到的，換成另一種副檔名也會換', () => {
    const one = [P('001', '王小明')]
    expect(photosToReplace(one, ['王小明.png'], { '001': '王小明.jpg' })).toEqual([{ personId: '001', file: '王小明.png' }])
    expect(photosToReplace(one, ['王小明.png'])).toEqual([]) // 原本沒照片，照原本規則對
  })
})

it('編號互為開頭（1 和 1-2）時，照片歸編號較長的那個', () => {
  const people = [P('1', '甲'), P('1-2', '乙')]
  expect(matchPhotos(people, ['1-2-乙.png']).byPerson).toEqual({ '1-2': '1-2-乙.png' })
  expect(matchPhotos(people, ['1-2-乙.png', '1-甲.png']).byPerson).toEqual({ '1': '1-甲.png', '1-2': '1-2-乙.png' })
  expect(photosToReplace([P('1', '甲', { 照片檔名: 'a.png' }), P('1-2', '乙', { 照片檔名: 'b.png' })], ['1-2-乙.png'])).toEqual([{ personId: '1-2', file: '1-2-乙.png' }])
})

it('只差大小寫的兩個檔，名單寫哪個就用哪個', () => {
  expect(matchPhotos([P('1', '甲', { 照片檔名: 'A.png' })], ['A.PNG', 'A.png']).byPerson).toEqual({ '1': 'A.png' })
  expect(matchPhotos([P('1', '甲', { 照片檔名: 'A.PNG' })], ['A.PNG', 'A.png']).byPerson).toEqual({ '1': 'A.PNG' })
})
