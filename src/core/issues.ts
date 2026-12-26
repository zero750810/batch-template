import { ensureFonts, PHOTO_UPSCALE_LIMIT, renderPerson, type Assets } from './render'
import type { Award, Person, PersonOverrides, Template } from './types'
import { otherNameInFile, type PhotoMatch } from './photos'
import { matchMedals } from './medalmatch'

export type IssueKind = 'missingPhoto' | 'opaquePhoto' | 'lowRes' | 'textOverflow' | 'orphanAward' | 'multiPhoto' | 'unusedPhoto' | 'blankId' | 'dupId' | 'missingMedal' | 'unusedMedal' | 'wrongName' | 'noAwards'

export interface Issue {
  key: string
  kind: IssueKind
  /** 跳到哪個人 */
  personId?: string
  /** 跳到哪個圖層 */
  layerId?: string
  title: string
  detail: string
}

export const ISSUE_LABEL: Record<IssueKind, string> = {
  missingPhoto: '缺照片',
  opaquePhoto: '沒去背',
  lowRes: '照片太小',
  textOverflow: '文字太長',
  orphanAward: '獎項對不到人',
  multiPhoto: '照片對到多人',
  unusedPhoto: '照片對不到人',
  blankId: '編號空白',
  dupId: '編號重複',
  missingMedal: '找不到獎牌圖',
  unusedMedal: '獎牌圖沒有人用到',
  wrongName: '照片可能放錯人',
  noAwards: '沒有讀到獎項',
}

/** 提醒類不影響成品，畫面上和錯誤分開顯示 */
export const NOTICE_KINDS: IssueKind[] = ['unusedMedal']

export interface IssueInput {
  template: Template
  people: Person[]
  match: PhotoMatch
  photoMeta: (personId: string) => { name: string; opaque: boolean; width: number; height: number } | undefined
  orphanAwards: { id: string; award: Award }[]
  assets: Assets
  /** 名單裡有資料、卻一個獎都沒讀到的工作表名 */
  unreadAwardSheet?: string
  /** 按過「照片沒錯」的（見 okPhotoKey） */
  okPhotos?: string[]
  /** 照片每放一次換一個，同檔名換了內容要重新確認 */
  photoRev?: (file: string) => string | undefined
  /** 獎牌圖庫的檔名 */
  medalFiles: string[]
  overrides: Record<string, PersonOverrides>
  /** 讓出執行權，避免畫面卡住；回傳 false 表示這次檢查已過期，中止 */
  yieldNow?: () => Promise<boolean>
}

export const okPhotoKey = (personName: string, file: string, rev = '') => `${personName}\n${file}\n${rev}`

const nameOf = (p: Person) => `${p.id} ${p.name}`.trim()

/** 所有異常。文字與照片放大倍率直接用 renderPerson 的回報，不另寫一套算法。 */
export async function computeIssues(inp: IssueInput): Promise<Issue[] | null> {
  const out: Issue[] = []
  const { people, match } = inp
  for (const id of match.missing) {
    const p = people.find((x) => x.id === id)!
    out.push({ key: `missing:${id}`, kind: 'missingPhoto', personId: id, title: nameOf(p), detail: '找不到這個人的照片' })
  }
  for (const p of people) {
    if (p.idBlank) out.push({ key: `blankid:${p.id}`, kind: 'blankId', personId: p.id, title: `${p.id} ${p.name}`.trim(), detail: '這一列的編號是空白，獎項與照片（用編號對應時）會對不上，請補上編號' })
  }
  for (const p of people) {
    if (p.idDup) out.push({ key: `dupid:${p.id}`, kind: 'dupId', personId: p.id, title: nameOf(p), detail: '名單上有別人用同一個編號，獎項會全部算給第一位。不同人請給不同編號；同一個人只留一列，獎項寫在「獎項」表' })
  }
  for (const p of people) {
    const file = match.byPerson[p.id]
    const other = file && otherNameInFile(p, file, people)
    if (other && !inp.okPhotos?.includes(okPhotoKey(p.name, file!, inp.photoRev?.(file!)))) out.push({ key: `wrongName:${p.id}`, kind: 'wrongName', personId: p.id, title: nameOf(p), detail: `照片檔名寫的是「${other}」，請確認是不是這個人的照片` })
  }
  for (const m of match.multi) {
    const names = m.personIds.map((id) => people.find((x) => x.id === id)).filter(Boolean).map((p) => p!.name).join('、')
    out.push({ key: `multi:${m.file}`, kind: 'multiPhoto', personId: m.personIds[0], title: m.file, detail: `同一張照片對到 ${m.personIds.length} 個人：${names}` })
  }
  for (const f of match.unused) out.push({ key: `unused:${f}`, kind: 'unusedPhoto', title: f, detail: '這張照片沒有對到名單上的任何人（檔名要以「編號-」開頭，或等於姓名）' })
  for (const a of inp.orphanAwards) {
    out.push({ key: `orphan:${a.id}:${a.award.name}`, kind: 'orphanAward', title: `編號 ${a.id || '（空白）'}`, detail: `獎項「${a.award.name}」在名單裡找不到這個編號` })
  }
  // 版型沒有獎牌區就用不到獎項，不必提
  const hasMedalArea = inp.template.layers.some((l) => l.type === 'medal' && l.visible)
  if (people.length && hasMedalArea && inp.unreadAwardSheet) {
    out.push({ key: 'noAwards', kind: 'noAwards', title: `工作表「${inp.unreadAwardSheet}」`, detail: '這張工作表有資料，但沒有讀到任何獎項。請到「名單與照片」選獎項在哪一張表、哪一欄' })
  } else if (people.length && hasMedalArea && inp.medalFiles.length && people.every((p) => !p.awards.length)) {
    out.push({ key: 'noAwards', kind: 'noAwards', title: '全部的人都沒有獎', detail: '版型有獎牌區、獎牌圖庫也有圖，但名單上沒有任何人有獎。請到「名單與照片」選獎項在哪一張表、哪一欄' })
  }
  const mm = matchMedals(people, inp.medalFiles)
  for (const m of mm.missing) {
    out.push({ key: `missingMedal:${m.name}`, kind: 'missingMedal', personId: m.personId, title: `找不到獎牌圖：${m.name}`, detail: `${m.count} 個人用到這個獎項，獎牌圖庫裡沒有檔名是「${m.name}」的圖，目前畫的是備用的文字獎牌` })
  }
  for (const f of mm.unused) out.push({ key: `unusedMedal:${f}`, kind: 'unusedMedal', title: `圖庫裡有圖但沒有人用到：${f}`, detail: '名單的「獎項」表裡沒有人拿這個獎（檔名要和獎項名稱一樣）' })
  const seenOpaque = new Set<string>()
  await ensureFonts(inp.template, people)
  let n = 0
  for (const p of people) {
    if (inp.yieldNow && n++ % 8 === 0 && !(await inp.yieldNow())) return null
    const meta = inp.photoMeta(p.id)
    if (meta && meta.opaque && !seenOpaque.has(meta.name)) {
      seenOpaque.add(meta.name)
      out.push({ key: `opaque:${meta.name}`, kind: 'opaquePhoto', personId: p.id, title: `${nameOf(p)}（${meta.name}）`, detail: '照片四邊都不透明，看起來沒有去背，會擋住背景' })
    }
    const { group, report } = renderPerson(inp.template, p, inp.assets, inp.overrides[p.id])
    for (const s of report.photoScale) {
      if (s.ratio > PHOTO_UPSCALE_LIMIT) {
        out.push({ key: `lowres:${p.id}:${s.layerId}`, kind: 'lowRes', personId: p.id, layerId: s.layerId, title: nameOf(p), detail: `照片要放大 ${s.ratio.toFixed(1)} 倍才填滿，會變模糊（建議用更大的照片）` })
      }
    }
    for (const t of report.textOverflow) {
      out.push({ key: `overflow:${p.id}:${t.layerId}`, kind: 'textOverflow', personId: p.id, layerId: t.layerId, title: nameOf(p), detail: `「${t.layerName}」縮到最小字級還是放不下，請放寬文字框或調低最小字級` })
    }
    group.destroy()
  }
  return out
}
