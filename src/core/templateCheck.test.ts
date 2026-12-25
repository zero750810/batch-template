import { describe, expect, it } from 'vitest'
import { newLayer } from './defaults'
import { isUsableTemplate } from './templateCheck'

const base = () => ({ width: 800, height: 1200, layers: (['image', 'photo', 'text', 'medal'] as const).map((t) => newLayer(t, 800, 1200)), assets: [{ id: 'a', data: 'data:image/png;base64,AAAA' }], fonts: [], medals: [] })

describe('isUsableTemplate', () => {
  it('網站自己存的模板收得下', () => {
    expect(isUsableTemplate(JSON.parse(JSON.stringify(base())))).toBe(true)
    expect(isUsableTemplate({ width: 800, height: 1200, layers: [] })).toBe(true)
  })
  it.each([
    ['沒有寬高', { layers: [] }],
    ['寬是 0', { ...base(), width: 0 }],
    ['圖層不是清單', { ...base(), layers: 'abc' }],
    ['圖層是空值', { ...base(), layers: [null] }],
    ['文字沒有樣式', { ...base(), layers: [{ id: 'a', type: 'text', x: 0, y: 0, width: 1, height: 1 }] }],
    ['不認得的圖層', { ...base(), layers: [{ id: 'a', type: 'zzz', x: 0, y: 0, width: 1, height: 1 }] }],
    ['向量圖', { ...base(), assets: [{ id: 'a', data: 'data:image/svg+xml;base64,AAAA' }] }],
    ['圖片是網址', { ...base(), assets: [{ id: 'a', data: 'http://example.com/a.png' }] }],
  ])('%s：不收', (_, t) => expect(isUsableTemplate(t)).toBe(false))
})
