import { describe, expect, it } from 'vitest'
import { newLayer } from './defaults'
import { isTemplate } from './validate'

const layers = (['image', 'photo', 'text', 'medal'] as const).map((t) => newLayer(t, 400, 600))
const good = { width: 400, height: 600, layers, assets: [{ id: 'a', name: 'a', mime: 'image/png', data: 'data:,' }], fonts: [], medals: [{ id: 'a', file: 'x.png' }] }

describe('isTemplate', () => {
  it('網站自己做出來的版型合格，舊檔沒有 fonts、medals 也可以', () => {
    expect(isTemplate(JSON.parse(JSON.stringify(good)))).toBe(true)
    expect(isTemplate({ width: 400, height: 600, layers: [] })).toBe(true)
  })
  it.each([
    ['圖層是 null', { layers: [null] }],
    ['沒有寬', { width: undefined }],
    ['寬是文字', { width: '400' }],
    ['圖層代號重複', { layers: [layers[0], layers[0]] }],
    ['不認得的圖層', { layers: [{ ...layers[0], type: 'x' }] }],
    ['文字圖層沒有樣式', { layers: [{ ...layers[2], style: null }] }],
    ['獎牌圖層沒有內容', { layers: [{ ...layers[3], medal: {} }] }],
    ['位置不是數字', { layers: [{ ...layers[1], x: 'a' }] }],
    ['獎牌清單壞掉', { medals: [null] }],
    ['圖片清單不是清單', { assets: {} }],
  ])('%s → 不收', (_, patch) => {
    expect(isTemplate({ ...good, ...patch })).toBe(false)
  })
})
