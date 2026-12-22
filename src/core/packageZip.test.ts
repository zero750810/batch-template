import { zipSync, strToU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { fixZipName, openPackage, packageRoot, readZipFiles } from './packageZip'

const latin1 = (b: number[] | Uint8Array) => String.fromCharCode(...b)

describe('zip 裡的中文檔名', () => {
  it('沒標編碼的 UTF-8（Mac 壓的）', () => expect(fixZipName(latin1(new TextEncoder().encode('medals/年度金獎.png')))).toBe('medals/年度金獎.png'))
  it('Big5（繁中 Windows 壓的），反斜線也認得', () => expect(fixZipName('medals\\' + latin1([0xaa, 0xf7, 0xbc, 0xfa]) + '.png')).toBe('medals/金獎.png'))
  it('本來就正確的不動', () => expect(fixZipName('photos/001.png')).toBe('photos/001.png'))
})

it('找得到外面多包一層的整包', () => {
  expect(packageRoot(['整包/layers/a.png', '整包/template.json'])).toBe('整包/')
  expect(packageRoot(['template.json'])).toBe('')
  expect(packageRoot(['a.png'])).toBeNull()
})

const template = JSON.stringify({ format: 'batch-template-package', version: 1, width: 100, height: 150, layers: [{ type: 'image', name: '背景', file: 'layers/bg.png' }, { type: 'text', name: '姓名', field: '姓名' }] })
const zip = async (o: Record<string, string>) => {
  const u = zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strToU8(v)])))
  return readZipFiles(new File([u as BlobPart], 'x.zip'))
}
const say = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message)

describe('整包', () => {
  it('讀出版型、名單、照片和獎牌', async () => {
    const p = await openPackage(await zip({ 'a/template.json': '\uFEFF' + template, 'a/list.csv': '編號,姓名\n001,王小明', 'a/layers/bg.png': 'x', 'a/photos/001.png': 'x', 'a/medals/金獎.png': 'x', '__MACOSX/a/._x': 'x' }))
    expect(p.problems).toEqual([])
    expect(p.roster.rows).toHaveLength(1)
    expect(p.photos.map((f) => f.name)).toEqual(['001.png'])
    expect(p.medals.map((f) => f.name)).toEqual(['金獎.png'])
    expect(Object.keys(p.assetBlobs)).toHaveLength(1)
  })
  it('用不了的都說得出原因', async () => {
    expect(await say(openPackage(await zip({ 'a.png': 'x' })))).toContain('沒有版型')
    expect(await say(openPackage(await zip({ 'template.json': '{壞' })))).toContain('讀不出來')
    expect(await say(openPackage(await zip({ 'template.json': template })))).toContain('沒有名單')
    expect(await say(openPackage(await zip({ 'template.json': template, 'list.csv': '編號,姓名' })))).toContain('空的')
    expect(await say(readZipFiles(new File(['不是 zip'], 'x.zip')))).toContain('打不開')
  })
})
