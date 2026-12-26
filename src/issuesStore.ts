import { computed, reactive, watch } from 'vue'
import { computeIssues, NOTICE_KINDS, type Issue } from './core/issues'
import { normalizeMedalName } from './core/medalmatch'
import { assets, medalMatch, orphanAwards, people, photoMatch, photoMeta, state } from './store'

export const issuesState = reactive({ list: [] as Issue[], computing: false, checked: false })

/** 問題數（提醒類不算，提醒不影響匯出） */
export const issueCount = computed(() => issuesState.list.filter((i) => !NOTICE_KINDS.includes(i.kind)).length)

/** 縮圖牆用：每個人要看的地方。影響好幾個人的問題，每個人都算 */
export const issuesByPerson = computed(() => {
  const m = new Map<string, Issue[]>()
  const add = (id: string, i: Issue) => m.set(id, [...(m.get(id) ?? []), i])
  for (const i of issuesState.list) {
    if (NOTICE_KINDS.includes(i.kind) || !i.personId) continue
    if (i.kind === 'missingMedal') {
      const name = medalMatch.value.missing.find((x) => i.key === `missingMedal:${x.name}`)?.name
      const key = name && normalizeMedalName(name)
      for (const p of people.value) if (p.id === i.personId || p.awards.some((a) => normalizeMedalName(a.name) === key)) add(p.id, i)
    } else if (i.kind === 'multiPhoto') {
      for (const id of photoMatch.value.multi.find((x) => i.key === `multi:${x.file}`)?.personIds ?? [i.personId]) add(id, i)
    } else add(i.personId, i)
  }
  return m
})
/** 不屬於某一個人的問題（照片或獎項對不到人） */
export const looseIssues = computed(() => issuesState.list.filter((i) => !NOTICE_KINDS.includes(i.kind) && !i.personId))

let token = 0
let timer: number | undefined

async function run() {
  const my = ++token
  issuesState.computing = true
  const res = await computeIssues({
    template: state.template,
    people: people.value,
    match: photoMatch.value,
    photoMeta: (id) => photoMeta(id),
    orphanAwards: orphanAwards.value,
    unreadAwardSheet: state.unreadAwardSheet,
    assets,
    medalFiles: state.template.medals.map((m) => m.file),
    okPhotos: state.okPhotos,
    photoRev: (file) => state.photoFiles.find((f) => f.name === file)?.rev,
    overrides: state.overrides,
    yieldNow: async () => {
      await new Promise((r) => setTimeout(r, 0))
      return my === token
    },
  })
  if (my !== token || !res) return
  issuesState.list = res
  issuesState.computing = false
  issuesState.checked = true
}

/** 換活動時把上一場的檢查結果丟掉 */
export function resetIssues() {
  token++
  issuesState.list = []
  issuesState.computing = false
  issuesState.checked = false
}

/** 資料有變就（稍等一下）重新檢查；整個程式只呼叫一次 */
export function startIssueWatcher() {
  watch(
    () => [state.template, state.rawRows, state.awardRows, state.photoFiles, state.overrides, state.imageVersion, state.idColumn, state.nameColumn, state.unreadAwardSheet, state.okPhotos, state.eventId],
    () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => void run(), 350)
    },
    { deep: true, immediate: true },
  )
}
