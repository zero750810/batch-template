import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parsePackage } from './package'

const manual = readFileSync(new URL('../../docs/給AI的說明書.md', import.meta.url), 'utf8')
const example = JSON.parse(manual.match(/```json\n([\s\S]*?)```/)![1])
const files = ['layers/background.png', 'layers/foreground.png']
const headers = ['編號', '姓名']

describe('parsePackage', () => {
  it('說明書裡的範例可以直接用，沒有問題', () => {
    const r = parsePackage(example, files, headers)
    expect(r.problems).toEqual([])
    expect(r.template.layers.map((l) => l.type)).toEqual(['image', 'photo', 'image', 'text', 'text', 'medal'])
    expect(Object.values(r.assetFiles)).toEqual(files)
    const [, , , name, date] = r.template.layers
    expect(name).toMatchObject({ bind: '姓名', style: { fontSize: 230, minFontSize: 90, fontWeight: 900, align: 'center', fill: { kind: 'gradient' } } })
    expect(date).toMatchObject({ bind: null, text: '2026.12.31', style: { minFontSize: 16 } })
  })
  it('缺圖、缺欄位、不認得的種類都列成白話問題，其他照樣能用', () => {
    const r = parsePackage({ ...example, layers: [...example.layers, { type: 'video', name: '影片' }] }, [files[0]], ['編號'])
    expect(r.problems).toHaveLength(3)
    expect(r.problems.join()).toMatch(/foreground\.png.*「姓名」欄.*影片/)
    expect(r.template.layers).toHaveLength(6)
  })
  it('不是整包、沒寫尺寸就擋下', () => {
    expect(() => parsePackage({ layers: [] }, [], [])).toThrow('不是批次套版的整包')
    expect(() => parsePackage({ format: 'batch-template-package', layers: [] }, [], [])).toThrow('寬和高')
  })
})
