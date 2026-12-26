import { describe, expect, it, vi } from 'vitest'
import { newLayer } from './defaults'
import { computeIssues } from './issues'
import type { Person, Template } from './types'

// 這裡只看問題清單的條件，不需要真的畫圖
vi.mock('./render', () => ({
  PHOTO_UPSCALE_LIMIT: 1.5,
  ensureFonts: async () => {},
  renderPerson: () => ({ group: { destroy() {} }, report: { textOverflow: [], photoScale: [] } }),
}))

const person: Person = { id: '1', name: '甲', fields: {}, awards: [] }
const kinds = async (layers: Template['layers']) => (await computeIssues({
  template: { width: 400, height: 600, layers, assets: [], fonts: [], medals: [] },
  people: [person], match: { byPerson: {}, missing: [], multi: [], unused: [] }, photoMeta: () => undefined,
  orphanAwards: [], assets: { image: () => undefined, photo: () => undefined, medal: () => undefined },
  medalFiles: [], overrides: {}, unreadAwardSheet: '部門代碼',
}))!.map((i) => i.kind)

describe('沒有讀到任何獎', () => {
  it('版型有獎牌區才列', async () => {
    expect(await kinds([newLayer('medal', 400, 600)])).toContain('noAwards')
    expect(await kinds([newLayer('text', 400, 600)])).not.toContain('noAwards')
    expect(await kinds([{ ...newLayer('medal', 400, 600), visible: false }])).not.toContain('noAwards')
  })
})
